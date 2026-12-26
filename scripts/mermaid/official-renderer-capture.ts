import fs from "node:fs";
import path from "node:path";
import { parseJsonValue, publishMermaidPair, sha256 } from "./mermaid-pair-manifest";
import { MermaidRuntimeScripts } from "./official-renderer-i18n";
import { closeCaptureObservation, observeCaptureSnapshot, resizeSvgCapture, type LoadedSvgObservation } from "./raster-capture-observation";
import type { FontReadyDocument, MermaidI18nWindow, PageHandle } from "./official-renderer-types";
import type { RenderFixture } from "./official-renderer-contracts";
import { OfficialRendererLifecycle } from "./official-renderer-lifecycle";
import { installSvgTransformBoundsBridge, officialRuntimeAssets } from "./official-renderer-assets";
import { waitForStrictSvgExternalImages } from "./strict-svg-external-images";

export class OfficialRendererCapture {
  constructor(private readonly lifecycle: OfficialRendererLifecycle) {}
  public async installRuntime(page: PageHandle) {
    await installSvgTransformBoundsBridge(page);
    for (const scriptPath of MermaidRuntimeScripts.paths()) {
      await page.addScriptTag({ path: scriptPath });
    }
    await page.evaluate(() => {
      (window as MermaidI18nWindow).__katanaOfficialReference = true;
    });
  }

  public installStorage(page: PageHandle): Promise<void> {
    return page.evaluate(() => {
      const storage = () => {
        const values = new Map<string, string>();
        return {
          get length() {
            return values.size;
          },
          clear() {
            values.clear();
          },
          getItem(key: string) {
            return values.get(String(key)) ?? null;
          },
          key(index: number) {
            return Array.from(values.keys()).at(index) ?? null;
          },
          removeItem(key: string) {
            values.delete(String(key));
          },
          setItem(key: string, value: string) {
            values.set(String(key), String(value));
          },
        };
      };
      Object.defineProperty(window, "localStorage", { value: storage(), configurable: true });
      Object.defineProperty(window, "sessionStorage", { value: storage(), configurable: true });
    });
  }

  public async capture(
    page: PageHandle,
    fixture: RenderFixture,
    svg: string,
    preserveSvgBytes: boolean,
    provenancePath: string,
    strict: boolean,
    loadedSvg: LoadedSvgObservation | null,
  ) {
    const attemptDir = fs.mkdtempSync(
      path.join(this.lifecycle.options.outputDir, `.capture-${fixture.slug}-`),
    );
    const pngPath = path.join(attemptDir, `${fixture.slug}.png`);
    let published = false;
    try {
      await this.resizeCapture(page, strict);
      if (strict) await this.waitForSvgImages(page);
      await page.evaluate(() => (document as FontReadyDocument).fonts.ready);
      const before = strict ? await observeCaptureSnapshot(page) : null;
      const screenshot = await page.locator("#capture").screenshot({
        path: pngPath,
        omitBackground: false,
      });
      const after = strict ? await observeCaptureSnapshot(page) : null;
      const sourceSvg = Buffer.from(preserveSvgBytes ? svg : svg.replace(/[ \t]+$/gm, ""), "utf8");
      const renderedSvg = Buffer.from(svg, "utf8");
      const provenanceDocument = parseJsonValue(
        fs.readFileSync(provenancePath, "utf8"),
        "official renderer provenance",
      );
      const manifest = publishMermaidPair({
        directory: this.lifecycle.options.outputDir,
        attemptDirectory: attemptDir,
        slug: fixture.slug,
        role: "official",
        sourceSvg,
        renderedSvg,
        png: screenshot,
        provenance: {
          path: "embedded:official-renderer-provenance",
          sha256: sha256(Buffer.from(JSON.stringify(provenanceDocument))),
          document: provenanceDocument,
        },
        config: this.captureConfig(fixture, preserveSvgBytes, strict, before?.viewport),
        runtimeAssets: officialRuntimeAssets(provenanceDocument),
      });
      if (strict) {
        if (before === null || after === null || loadedSvg === null)
          throw new Error("Actual official capture observation missing");
        this.lifecycle.requireRasterSession().recordPublishedPair({
          manifest,
          sourceSvg,
          renderedSvg,
          screenshot,
          attemptPng: fs.readFileSync(pngPath),
          publishedPng: fs.readFileSync(path.join(this.lifecycle.options.outputDir, `${fixture.slug}.png`)),
          capture: closeCaptureObservation(sourceSvg, loadedSvg, before, after),
          rawSvgSha256: sha256(sourceSvg),
          canonicalSourceSha256: sha256(Buffer.from(fixture.canonicalSource ?? "")),
        });
      }
      published = true;
    } catch (error) {
      const detail = error instanceof Error ? error.message : "unclassified capture failure";
      throw new Error(`Official capture failed; attempt retained at ${attemptDir}: ${detail}`);
    } finally {
      if (published) fs.rmSync(attemptDir, { recursive: true, force: true });
    }
  }

  private captureConfig(
    fixture: RenderFixture,
    preserveSvgBytes: boolean,
    strict: boolean,
    actualViewport: { width: number; height: number } | undefined,
  ) {
    if (strict && actualViewport === undefined) {
      throw new Error("Official viewport observation missing");
    }
    return {
      theme: this.lifecycle.theme.name,
      viewport: { ...(actualViewport ?? { width: 1520, height: 845 }), deviceScaleFactor: 1 },
      ...(strict ? { initialViewport: { width: 1520, height: 845, deviceScaleFactor: 1 } } : {}),
      captureResize: strict
        ? "raw-svg-viewbox-viewport-before-assignment-v1"
        : "svg-viewbox-or-dimensions-ceil-plus-24px-padding-v1",
      sourceFontUrls: strict ? [] : null,
      preserveSvgBytes,
      externalImageWaitPolicy: strict
        ? "svg-image-load-decode-positive-dimensions-and-frame-v2"
        : null,
      referenceMode: this.lifecycle.options.referenceMode,
      referenceScope: this.lifecycle.options.referenceScope,
      originalFenceLanguage: fixture.fenceLanguage ?? null,
      originalFenceSourceSha256: sha256(
        Buffer.from(fixture.originalFenceSource ?? fixture.source, "utf8"),
      ),
      canonicalSourceSha256: sha256(Buffer.from(fixture.canonicalSource ?? fixture.source, "utf8")),
      sourceAdapterPolicy:
        fixture.fenceLanguage === "zenuml" ? "zenuml-prefix-v1" : "mermaid-fence-lines-v1",
      sourceMarkdownSha256:
        fixture.markdown === undefined ? null : sha256(Buffer.from(fixture.markdown, "utf8")),
    };
  }
  private resizeCapture(page: PageHandle, strict: boolean): Promise<void> {
    return resizeSvgCapture(page, strict, "officialFallback");
  }

  private waitForSvgImages(page: PageHandle): Promise<void> {
    return waitForStrictSvgExternalImages(page);
  }
}
