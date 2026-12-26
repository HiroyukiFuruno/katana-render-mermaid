import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect } from "playwright/test";
import { DiagramTheme } from "./diagram_theme";
import { type FontReadyDocument, type PageHandle } from "./official-renderer-types";
import { assignStrictSvg, resizeSvgCapture } from "./raster-capture-observation";
import { rasterCaptureHtml } from "./rasterize-svg-browser";
import { MagickOps } from "./reference_image_ops";
import { test } from "./reference-geometry-browser-controls";

export function registerAaCases(): void {
  test("Chrome AA color-only changes preserve edge support while geometry shifts do not", async ({
    browser,
  }) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "krr-chrome-aa-color-control-"));
    const page = await browser.newPage({
      viewport: { width: 160, height: 80 },
      deviceScaleFactor: 1,
    });
    try {
      await runAaColorControl(root, page);
    } finally {
      await page.close();
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
}

async function runAaColorControl(root: string, page: PageHandle) {
  const images = await captureAaColorControl(root, page),
    comparisonRoot = path.join(root, "comparison"),
    magick = new MagickOps(comparisonRoot, null, "dark");
  magick.prepare();
  const colorOnly = magick.compareRgbChannelEdgeSupportImages(
      images.official,
      images.recolored,
      comparisonRoot,
      "chrome-aa-color-only",
    ),
    geometryShift = magick.compareRgbChannelEdgeSupportImages(
      images.official,
      images.shifted,
      comparisonRoot,
      "chrome-aa-geometry-shift",
    );
  expect(colorOnly.score).toBeGreaterThanOrEqual(99);
  expect(
    magick.comparePaintProjectedImages(
      images.official,
      images.recolored,
      comparisonRoot,
      "chrome-aa-color-rgb",
    ).score,
  ).toBeLessThan(99);
  expect(geometryShift.score).toBeLessThan(99);
}

async function captureAaColorControl(root: string, page: PageHandle) {
  const images = {
    official: path.join(root, "official.png"),
    recolored: path.join(root, "recolored.png"),
    shifted: path.join(root, "shifted.png"),
  };
  await renderAaColorControl(page, aaColorControlSvg("#29415f", "#f2f4f8", 0), images.official);
  await renderAaColorControl(page, aaColorControlSvg("#8d3b5a", "#ffe29a", 0), images.recolored);
  await renderAaColorControl(page, aaColorControlSvg("#8d3b5a", "#ffe29a", 1), images.shifted);
  return images;
}

export async function renderAaColorControl(page: PageHandle, svg: string, output: string) {
  await page.setContent(rasterCaptureHtml(DiagramTheme.parse("dark")), { waitUntil: "load" });
  await assignStrictSvg(page, svg);
  await resizeSvgCapture(page, true, "strictViewBox");
  await page.evaluate(() => (document as FontReadyDocument).fonts.ready);
  await page.locator("#capture").screenshot({ path: output, omitBackground: false });
}

function aaColorControlSvg(panel: string, text: string, shift: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="80" viewBox="0 0 160 80"><defs><filter id="shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="2" dy="2" stdDeviation="1.5" flood-color="${text}" flood-opacity="0.45"/></filter></defs><rect width="160" height="80" fill="#111827"/><g transform="translate(${shift},0)" filter="url(#shadow)"><rect x="12" y="12" width="112" height="42" rx="6" fill="${panel}" stroke="${text}" stroke-width="2"/><line x1="18" y1="62" x2="118" y2="62" stroke="${text}" stroke-width="3"/><text x="20" y="38" fill="${text}" font-family="Arial, sans-serif" font-size="16">日本語 AA</text></g></svg>`;
}
