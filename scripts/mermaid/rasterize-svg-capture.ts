import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Fixture } from "./diagram_update_fixtures";
import { fileSha256, type JsonValue, publishMermaidPair, sha256 } from "./mermaid-pair-manifest";
import type { BrowserHandle, FontReadyDocument, PageHandle } from "./official-renderer-types";
import {
  assignStrictSvg,
  closeCaptureObservation,
  observeCaptureSnapshot,
  prepareStrictSvgCapture,
  resizeSvgCapture,
} from "./raster-capture-observation";
import type { RasterProductionSession } from "./raster-production-session";
import { SvgSourceFonts } from "./rasterize_svg_fonts";
import type { CliParsedOptions } from "./rasterize-svg-cli";
import { waitForStrictSvgExternalImages } from "./strict-svg-external-images";

interface CaptureOptions {
  options: CliParsedOptions;
  browser: BrowserHandle;
  fixture: Fixture | undefined;
  fileName: string;
  sourceSvg: string;
  svg: string;
  outputDir: string;
  baseHtml: string;
  runtimeAssetPaths: string[];
  pairConfig: (
    fixture: Fixture | undefined,
    svg: string,
    viewport: { width: number; height: number } | null,
  ) => JsonValue;
  requireRasterSession: () => RasterProductionSession;
}

export async function rasterizeSvgCapture(input: CaptureOptions): Promise<void> {
  const { browser, fileName } = input;
  const page = await browser.newPage({
    viewport: { width: 1520, height: 845 },
    deviceScaleFactor: 1,
  });
  try {
    await page.setContent(input.baseHtml, { waitUntil: "load" });
    await capturePage(input, page);
    console.log(`rasterized ${fileName}`);
  } finally {
    await page.close();
  }
}

async function capturePage(input: CaptureOptions, page: PageHandle): Promise<void> {
  const { options, fixture, fileName, sourceSvg, svg } = input;
  const strict = options.referenceMode === "strictVendorOriginal";
  const preparedViewport = strict ? await prepareStrictSvgCapture(page, svg) : null;
  if (!strict) await installSourceFonts(page, sourceSvg);
  const loadedSvg = strict ? await assignStrictSvg(page, svg) : null;
  if (loadedSvg === null) {
    await page.evaluate((value) => {
      const diagramElement = document.getElementById("diagram");
      if (diagramElement === null) throw new Error("Missing diagram container");
      diagramElement.innerHTML = value;
    }, svg);
  }
  await resizeSvgCapture(page, strict, "strictViewBox");
  await waitForStrictSvgExternalImages(page);
  await page.evaluate(() => (document as FontReadyDocument).fonts.ready);
  const attemptDir = fs.mkdtempSync(
    path.join(input.outputDir, `.capture-${path.basename(fileName, ".svg")}-${randomUUID()}-`),
  );
  const pngPath = path.join(attemptDir, `${path.basename(fileName, ".svg")}.png`);
  let published = false;
  try {
    const before = strict ? await observeCaptureSnapshot(page) : null;
    const screenshot = await page
      .locator("#capture")
      .screenshot({ path: pngPath, omitBackground: false });
    const after = strict ? await observeCaptureSnapshot(page) : null;
    const sourceSvgBytes = Buffer.from(sourceSvg, "utf8");
    const usedSvg = Buffer.from(svg, "utf8");
    const runtimeAssets = input.runtimeAssetPaths.map((assetPath) => ({
      path: path.relative(process.cwd(), assetPath),
      sha256: fileSha256(assetPath),
    }));
    const config = input.pairConfig(fixture, svg, preparedViewport);
    const provenanceDocument = { config, runtimeAssets };
    const serializedProvenance = Buffer.from(JSON.stringify(provenanceDocument));
    const manifest = publishMermaidPair({
      directory: input.outputDir,
      attemptDirectory: attemptDir,
      slug: path.basename(fileName, ".svg"),
      role: "candidate",
      sourceSvg: sourceSvgBytes,
      renderedSvg: usedSvg,
      png: screenshot,
      provenance: {
        path: "embedded:rasterize-svg-dir",
        sha256: sha256(serializedProvenance),
        document: provenanceDocument,
      },
      config,
      runtimeAssets,
    });
    if (strict) {
      if (
        before === null ||
        after === null ||
        loadedSvg === null ||
        fixture?.canonicalSource === undefined
      )
        throw new Error("Actual candidate capture/source observation missing");
      input.requireRasterSession().recordPublishedPair({
        manifest,
        sourceSvg: sourceSvgBytes,
        renderedSvg: usedSvg,
        screenshot,
        attemptPng: fs.readFileSync(pngPath),
        publishedPng: fs.readFileSync(path.join(input.outputDir, `${fixture.slug}.png`)),
        capture: closeCaptureObservation(sourceSvgBytes, loadedSvg, before, after),
        rawSvgSha256: sha256(sourceSvgBytes),
        canonicalSourceSha256: sha256(Buffer.from(fixture.canonicalSource)),
      });
    }
    published = true;
  } catch (error) {
    const detail = error instanceof Error ? error.message : "unclassified rasterization failure";
    throw new Error(`Rasterization failed; attempt retained at ${attemptDir}: ${detail}`);
  } finally {
    if (published) fs.rmSync(attemptDir, { recursive: true, force: true });
  }
}

function installSourceFonts(page: PageHandle, svg: string): Promise<void> {
  return page.evaluate(async (urls) => {
    await Promise.all(
      urls.map(
        (url) =>
          new Promise<void>((resolve) => {
            const link = document.createElement("link");
            link.rel = "stylesheet";
            link.href = url;
            link.addEventListener("load", () => resolve(), { once: true });
            link.addEventListener("error", () => resolve(), { once: true });
            document.head.appendChild(link);
          }),
      ),
    );
  }, SvgSourceFonts.urls(svg));
}
