import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect } from "playwright/test";
import { DiagramTheme } from "./diagram_theme";
import { fileSha256 } from "./mermaid-pair-manifest";
import { type PaintProjectedReferenceInput, rasterizePaintProjectedReferenceBatch } from "./neutral-svg-browser-rasterizer";
import { type FontReadyDocument, type PageHandle } from "./official-renderer-types";
import { assignStrictSvg, prepareStrictSvgCapture, resizeSvgCapture } from "./raster-capture-observation";
import { rasterCaptureHtml } from "./rasterize-svg-browser";
import { waitForStrictSvgExternalImages } from "./strict-svg-external-images";
import { test } from "./reference-geometry-browser-controls";
import { paintProjectionSvg, renderProjectionPng } from "./reference-geometry-browser-projection-fixture";

export function registerFontIsolation(): void {
  test("paint projection isolates candidate font context from official rasterization", async ({
    browser,
  }) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "krr-paint-font-isolation-")),
      candidatePage = await browser.newPage({
        viewport: { width: 1520, height: 845 },
        deviceScaleFactor: 1,
      });
    try {
      const input = await createFontIsolationInput(root, candidatePage, browser),
        projected = await rasterizePaintProjectedReferenceBatch(
          [input],
          input.outputDirectory,
          "dark",
        ),
        record = projected.records[0];
      if (record === undefined) throw new Error("Font isolation raster was not produced");
      const projectedSvg = fs.readFileSync(record.projectedReferenceSvgPath, "utf8");
      expect(input.candidateSvg).toContain('font-family="Courier New, monospace"');
      expect(projectedSvg).toContain('font-family="Arial, sans-serif"');
      expect(projectedSvg).not.toContain("Courier New, monospace");
      expect(record.officialCaptureViewport).toEqual({
        width: record.width,
        height: record.height,
        deviceScaleFactor: 1,
      });
      expect(record.candidateCaptureViewport.deviceScaleFactor).toBe(1);
      expect(record.officialPaintVisibilitySha256).toBe(record.paintVisibilitySha256);
      expect(record.projectedReferencePngSha256).toBe(input.officialPngSha256);
      expect(fs.readFileSync(record.projectedReferencePngPath)).toEqual(
        fs.readFileSync(input.officialPngPath),
      );
    } finally {
      await candidatePage.close();
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
}

interface FontIsolationInput extends PaintProjectedReferenceInput {
  outputDirectory: string;
}

async function createFontIsolationInput(
  root: string,
  candidatePage: PageHandle,
  browser: import("playwright").Browser,
): Promise<FontIsolationInput> {
  const slug = "paint-font-isolation",
    officialSvg = paintProjectionSvg("#444444", "#222222").replace(
      "DELETE LABEL TEXT",
      "OFFICIAL FONT TEXT",
    ),
    candidateSvg = paintProjectionSvg("#444444", "#222222")
      .replace("Arial, sans-serif", "Courier New, monospace")
      .replace("DELETE LABEL TEXT", "CANDIDATE FONT TEXT"),
    officialSvgPath = path.join(root, "official.svg"),
    candidateSvgPath = path.join(root, "candidate.svg"),
    officialPngPath = path.join(root, "official.png"),
    candidatePngPath = path.join(root, "candidate.png"),
    outputDirectory = path.join(root, "projected");
  fs.writeFileSync(officialSvgPath, officialSvg, { flag: "wx" });
  fs.writeFileSync(candidateSvgPath, candidateSvg, { flag: "wx" });
  await renderProjectionPng(candidatePage, candidateSvg, candidatePngPath, null);
  await renderFreshOfficialPng(browser, officialSvg, officialPngPath);
  return {
    slug,
    officialSvgPath,
    officialSvg,
    officialSvgSha256: fileSha256(officialSvgPath),
    officialPngPath,
    officialPngSha256: fileSha256(officialPngPath),
    candidateSvgPath,
    candidateSvg,
    candidateSvgSha256: fileSha256(candidateSvgPath),
    candidatePngPath,
    candidatePngSha256: fileSha256(candidatePngPath),
    outputSvgPath: path.join(outputDirectory, `${slug}-reference.svg`),
    outputPngPath: path.join(outputDirectory, `${slug}-reference.png`),
    outputDirectory,
  };
}

async function renderFreshOfficialPng(
  browser: import("playwright").Browser,
  officialSvg: string,
  outputPath: string,
) {
  const page = await browser.newPage({
    viewport: { width: 1520, height: 845 },
    deviceScaleFactor: 1,
  });
  try {
    await page.setContent(rasterCaptureHtml(DiagramTheme.parse("dark")), { waitUntil: "load" });
    await prepareStrictSvgCapture(page, officialSvg);
    await assignStrictSvg(page, officialSvg);
    await resizeSvgCapture(page, true, "strictViewBox");
    await waitForStrictSvgExternalImages(page);
    await page.evaluate(() => (document as FontReadyDocument).fonts.ready);
    await page.locator("#capture").screenshot({ path: outputPath, omitBackground: false });
  } finally {
    await page.close();
  }
}
