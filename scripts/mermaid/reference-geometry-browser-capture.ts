import { createHash } from "node:crypto";
import fs from "node:fs";
import { expect } from "playwright/test";
import { DiagramTheme } from "./diagram_theme";
import { assertLoadedSvgObservation, assignStrictSvg, prepareStrictSvgCapture, resizeSvgCapture } from "./raster-capture-observation";
import { rasterCaptureHtml } from "./rasterize-svg-browser";
import { rawHtmlSvgViewBoxSize } from "./svg-viewbox-size";
import { test } from "./reference-geometry-browser-controls";

export function registerCaptureCases(): void {
  test("strict capture prepares raw dimensions before layout across initial viewports", async ({
    browser,
  }) => {
    const svg = fs.readFileSync(
      "tests/fixtures/mermaid/en/official-dark/08-02-c4-context-full.svg",
      "utf8",
    );
    const results = [];
    for (const viewport of [
      { width: 600, height: 300 },
      { width: 3200, height: 3200 },
    ]) {
      const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
      try {
        await page.setContent(rasterCaptureHtml(DiagramTheme.parse("dark")), { waitUntil: "load" });
        const preparedViewport = await prepareStrictSvgCapture(page, svg);
        expect(preparedViewport).toEqual({ width: 1724, height: 1863 });
        expect(page.viewportSize()).toEqual(preparedViewport);
        const initial = await page.evaluate(() => {
          const capture = document.getElementById("capture") as HTMLElement;
          const diagram = document.getElementById("diagram") as HTMLElement;
          return [
            capture.style.width,
            capture.style.height,
            diagram.style.width,
            diagram.style.height,
          ];
        });
        expect(initial).toEqual(["1724px", "1863px", "1700px", "1839px"]);
        await assignStrictSvg(page, svg);
        const initialText = await page.evaluate(async () => {
          await document.fonts.ready;
          const leaf = document.querySelector<SVGGraphicsElement>(
            "#diagram svg .c4-name text tspan.text-inner-tspan",
          );
          if (leaf === null) throw new Error("C4 text leaf is missing");
          leaf.getBBox();
          return leaf.textContent?.trim() ?? "";
        });
        expect(initialText.length).toBeGreaterThan(0);
        const cdp = await page.context().newCDPSession(page);
        await cdp.send("DOM.enable");
        await cdp.send("CSS.enable");
        const domDocument = await cdp.send("DOM.getDocument");
        const node = await cdp.send("DOM.querySelector", {
          nodeId: domDocument.root.nodeId,
          selector: "#diagram svg .c4-name text tspan.text-inner-tspan",
        });
        expect(node.nodeId).not.toBe(0);
        const first = await cdp.send("CSS.getPlatformFontsForNode", { nodeId: node.nodeId });
        await resizeSvgCapture(page, true, "strictViewBox");
        await page.evaluate(() => document.fonts.ready);
        const final = await cdp.send("CSS.getPlatformFontsForNode", { nodeId: node.nodeId });
        expect(final.fonts).toEqual(first.fonts);
        expect(final.fonts.length).toBeGreaterThan(0);
        const png = await page.locator("#capture").screenshot();
        results.push({ fonts: final.fonts, sha256: createHash("sha256").update(png).digest("hex") });
        await cdp.detach();
      } finally {
        await page.close();
      }
    }
    expect(results[0]).toEqual(results[1]);
  });

  test("strict capture rejects invalid viewBox before changing the capture", async ({ browser }) => {
    const page = await browser.newPage({
      viewport: { width: 600, height: 300 },
      deviceScaleFactor: 1,
    });
    try {
      await page.setContent(rasterCaptureHtml(DiagramTheme.parse("dark")), { waitUntil: "load" });
      const before = await page.evaluate(() => document.body.innerHTML);
      await expect(
        prepareStrictSvgCapture(page, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 0 5"/>'),
      ).rejects.toThrow("SVG viewBox is invalid");
      expect(await page.evaluate(() => document.body.innerHTML)).toBe(before);
    } finally {
      await page.close();
    }
  });

  test("Chrome innerHTML parses unbound xlink before strict SVG capture sizing", async ({
    browser,
  }) => {
    const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 93.25 44.5"><defs><rect id="kanban-column" width="40" height="30"/></defs><a xlink:href="#kanban-column"><use xlink:href="#kanban-column"/></a></svg>`;
    const sourceBytes = Buffer.from(source, "utf8");
    const sourceSha = createHash("sha256").update(sourceBytes).digest("hex");
    const page = await browser.newPage({
      viewport: { width: 320, height: 180 },
      deviceScaleFactor: 1,
    });
    try {
      const parserSize = rawHtmlSvgViewBoxSize(source);
      if (parserSize === undefined) throw new Error("Chrome regression SVG has no viewBox size");
      expect(source).not.toContain("xmlns:xlink");
      expect(parserSize).toEqual({ width: 93.25, height: 44.5 });
      await page.setContent(rasterCaptureHtml(DiagramTheme.parse("dark")), { waitUntil: "load" });

      const preparedViewport = await prepareStrictSvgCapture(page, source);
      const expectedViewport = {
        width: Math.ceil(parserSize.width) + 24,
        height: Math.ceil(parserSize.height) + 24,
      };
      expect(preparedViewport).toEqual(expectedViewport);
      expect(page.viewportSize()).toEqual(expectedViewport);

      const loaded = await assignStrictSvg(page, source);
      assertLoadedSvgObservation(sourceBytes, loaded);
      expect(loaded.inputSha256).toBe(sourceSha);
      expect(loaded.expectedSvgSerialization).toBe(loaded.assignedSvgSerialization);
      expect(
        await page.evaluate(() => {
          const anchor = document.querySelector("#diagram svg a");
          return anchor?.getAttributeNS("http://www.w3.org/1999/xlink", "href");
        }),
      ).toBe("#kanban-column");
    } finally {
      await page.close();
    }
  });
}
