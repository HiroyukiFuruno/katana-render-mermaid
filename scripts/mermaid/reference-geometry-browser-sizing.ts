import fs from "node:fs";
import { expect } from "playwright/test";
import { DiagramTheme } from "./diagram_theme";
import { PlaywrightLoader } from "./official-renderer";
import { assignStrictSvg, prepareStrictSvgCapture, resizeSvgCapture } from "./raster-capture-observation";
import { rasterCaptureHtml } from "./rasterize-svg-browser";
import { test } from "./reference-geometry-browser-controls";
import { naturalViewBoxSizingCases, expectNaturalViewBoxSizing, expectOfficialFallbackWithoutViewBox } from "./reference-geometry-browser-dimensions";

export function registerSizingCases(): void {
  test("strict raster sizing preserves SVG markup and resolves percentage width from the viewBox", async () => {
    const playwright = await new PlaywrightLoader().load(),
      browser = await playwright.chromium.launch({ headless: true }),
      page = await browser.newPage({
        viewport: { width: 1520, height: 845 },
        deviceScaleFactor: 1,
      });
    try {
      for (const fixture of naturalViewBoxSizingCases) {
        for (const mode of ["strictViewBox", "officialFallback"] as const) {
          await expectNaturalViewBoxSizing(page, fixture, mode);
        }
      }
      await expectOfficialFallbackWithoutViewBox(page);
    } finally {
      await page.close();
      await browser.close();
    }
  });

  test("SVG circle and ellipse bounds use browser float32 geometry", async ({ browser }) => {
    const page = await browser.newPage();
    try {
      await page.setContent('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
      await page.addScriptTag({
        content: fs.readFileSync(
          new URL(import.meta.resolve("katana-diagram-bridge-scripts/dom/dom_layout.js")),
          "utf8",
        ),
      });
      const observations = await page.evaluate(() => {
        const host = window as unknown as {
          katanaRoundShapeBox: (element: SVGElement) => {
            x: number;
            y: number;
            width: number;
            height: number;
          };
        };
        const svg = document.querySelector("svg");
        if (svg === null) throw new Error("SVG root missing");
        const cases: Array<{ tag: string; attrs: Record<string, string> }> = [
          { tag: "circle", attrs: { cx: "0", cy: "-37.326281054687506", r: "49.68" } },
          { tag: "circle", attrs: { cx: "3.2", cy: "-1.7", r: "12.25" } },
          { tag: "ellipse", attrs: { cx: "-4.3", cy: "7.4", rx: "9.35", ry: "5.15" } },
          { tag: "circle", attrs: { cx: "0", cy: "0", r: "0" } },
          { tag: "ellipse", attrs: { cx: "0", cy: "0", rx: "0", ry: "0" } },
        ];
        return cases.map(({ tag, attrs }) => {
          const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
          for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, value);
          svg.appendChild(element);
          const browserBox = (element as SVGGraphicsElement).getBBox();
          const runtimeBox = host.katanaRoundShapeBox(element);
          return {
            browser: [browserBox.x, browserBox.y, browserBox.width, browserBox.height],
            runtime: [runtimeBox.x, runtimeBox.y, runtimeBox.width, runtimeBox.height],
          };
        });
      });
      for (const observation of observations)
        expect(observation.runtime).toEqual(observation.browser);
    } finally {
      await page.close();
    }
  });

  test("official strict sizing keeps comma-separated raw viewBox dimensions after assignment", async ({
    browser,
  }) => {
    const page = await browser.newPage({
      viewport: { width: 600, height: 300 },
      deviceScaleFactor: 1,
    });
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="700" height="600" viewBox="0, 0, 100.5, 50.25"><rect width="100" height="50"/></svg>';
    try {
      await page.setContent(rasterCaptureHtml(DiagramTheme.parse("dark")), { waitUntil: "load" });
      const viewport = await prepareStrictSvgCapture(page, svg);
      expect(viewport).toEqual({ width: 125, height: 75 });
      const loaded = await assignStrictSvg(page, svg);
      await resizeSvgCapture(page, true, "officialFallback");
      const actual = await page.evaluate(() => {
        const capture = document.getElementById("capture") as HTMLElement;
        const diagram = document.getElementById("diagram") as HTMLElement;
        const root = document.querySelector("#diagram svg") as SVGSVGElement;
        return {
          width: capture.style.width,
          height: capture.style.height,
          diagramWidth: diagram.style.width,
          diagramHeight: diagram.style.height,
          svg: root.outerHTML,
        };
      });
      expect(page.viewportSize()).toEqual(viewport);
      expect(actual).toEqual({
        width: "125px",
        height: "75px",
        diagramWidth: "100.5px",
        diagramHeight: "50.25px",
        svg: loaded.expectedSvgSerialization,
      });
    } finally {
      await page.close();
    }
  });
}
