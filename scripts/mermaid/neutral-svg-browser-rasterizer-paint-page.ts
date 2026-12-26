import { writeNewFile } from "./neutral-svg-browser-rasterizer-utils";
import { DiagramTheme, type DiagramThemeName } from "./diagram_theme";
import type { BrowserHandle, FontReadyDocument } from "./official-renderer-types";
import { assignStrictSvg, prepareStrictSvgCapture, resizeSvgCapture } from "./raster-capture-observation";
import { rasterCaptureHtml } from "./rasterize-svg-dir";
import { waitForStrictSvgExternalImages } from "./strict-svg-external-images";
import type { CandidatePaintCapture, PaintProjectedReferenceInput, PaintProjectedReferenceRecord } from "./neutral-svg-browser-rasterizer-contracts";
import { applyComputedPaint, captureComputedPaint } from "./neutral-svg-browser-rasterizer-paint-operation-api";
import { assertPaintProjectedSourcePins, makePaintProjectedRecord } from "./neutral-svg-browser-rasterizer-paint-validation";

export async function renderPaintProjectedOne(
  input: PaintProjectedReferenceInput,
  browser: BrowserHandle,
  themeName: DiagramThemeName,
): Promise<PaintProjectedReferenceRecord> {
  assertPaintProjectedSourcePins(input);
  const candidateCapture = await captureCandidatePaintOnPage(input, browser, themeName);
  return await projectCandidatePaintOnOfficialPage(input, browser, themeName, candidateCapture);
}

export async function captureCandidatePaintOnPage(
  input: PaintProjectedReferenceInput,
  browser: BrowserHandle,
  themeName: DiagramThemeName,
): Promise<CandidatePaintCapture> {
  const page = await browser.newPage({
    viewport: { width: 1520, height: 845 },
    deviceScaleFactor: 1,
  });
  try {
    await page.setContent(rasterCaptureHtml(DiagramTheme.parse(themeName)), { waitUntil: "load" });
    const viewport = await prepareStrictSvgCapture(page, input.candidateSvg);
    await assignStrictSvg(page, input.candidateSvg);
    await resizeSvgCapture(page, true, "strictViewBox");
    await waitForStrictSvgExternalImages(page);
    await page.evaluate(() => (document as FontReadyDocument).fonts.ready);
    return {
      paint: await captureComputedPaint(page),
      viewport: { ...viewport, deviceScaleFactor: 1 },
    };
  } finally {
    await page.close();
  }
}

export async function projectCandidatePaintOnOfficialPage(
  input: PaintProjectedReferenceInput,
  browser: BrowserHandle,
  themeName: DiagramThemeName,
  candidateCapture: CandidatePaintCapture,
): Promise<PaintProjectedReferenceRecord> {
  const page = await browser.newPage({
    viewport: { width: 1520, height: 845 },
    deviceScaleFactor: 1,
  });
  try {
    await page.setContent(rasterCaptureHtml(DiagramTheme.parse(themeName)), { waitUntil: "load" });
    const viewport = await prepareStrictSvgCapture(page, input.officialSvg);
    await assignStrictSvg(page, input.officialSvg);
    await resizeSvgCapture(page, true, "strictViewBox");
    await waitForStrictSvgExternalImages(page);
    await page.evaluate(() => (document as FontReadyDocument).fonts.ready);
    const officialPaintVisibility = (await captureComputedPaint(page)).visibility,
      projection = await applyComputedPaint(page, candidateCapture.paint);
    writeNewFile(input.outputSvgPath, projection.svg);
    const png = await page.locator("#capture").screenshot({
      path: input.outputPngPath,
      omitBackground: false,
    });
    return makePaintProjectedRecord(
      input,
      projection,
      officialPaintVisibility,
      png,
      candidateCapture.viewport,
      { ...viewport, deviceScaleFactor: 1 },
    );
  } finally {
    await page.close();
  }
}
