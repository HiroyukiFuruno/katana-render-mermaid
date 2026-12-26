import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { type Page } from "playwright";
import { expect } from "playwright/test";
import { captureMarkerFixture } from "./svg-marker-browser-capture";
import { requireSvgEngineFixtureRoot } from "./svg-engine-fixture-root";
import { test } from "./reference-geometry-browser-controls";

const markerBoundaryCases = [
  {
    path: "marker/the-marker-property-in-CSS.svg",
    points: [
      [141, 37],
      [216, 277],
      [21, 127],
      [261, 127],
      [66, 277],
      [143, 35],
      [143, 38],
    ],
    control: "scripts/mermaid/marker-direct-triangles.control.svg",
  },
  { path: "context/in-marker.svg", points: [[150, 15]], expected: [0, 0, 255, 255] },
  { path: "context/in-nested-use-and-marker.svg", points: [[150, 15]], expected: [0, 0, 255, 255] },
  {
    path: "context/on-shape-with-zero-size-bbox.svg",
    points: [[150, 277]],
    expected: [0, 64, 0, 128],
  },
] as const;

async function markerPixelSamples(
  page: Page,
  bytes: Buffer,
  points: readonly (readonly [number, number])[],
) {
  return page.evaluate(
    async ({ source, points }) => {
      const bytes = Uint8Array.from(atob(source), (character) => character.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: "image/svg+xml" }));
      try {
        const image = new Image();
        image.src = url;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = 300;
        canvas.height = 300;
        const context = canvas.getContext("2d");
        if (context === null) throw new Error("Canvas 2D context unavailable");
        context.drawImage(image, 0, 0, 300, 300);
        return points.map(([x, y]) => {
          const raw = Array.from(context.getImageData(x, y, 1, 1).data);
          const alpha = raw[3];
          if (alpha === undefined) throw new Error("RGBA alpha unavailable");
          const premultiplied = raw.map((channel, index) =>
            index === 3 ? channel : Math.round((channel * alpha) / 255),
          );
          return { x, y, raw, premultiplied };
        });
      } finally {
        URL.revokeObjectURL(url);
      }
    },
    { source: bytes.toString("base64"), points },
  );
}

export function registerMarkerCases(): void {
  test("marker DOM capture loads original image and font resources", async ({ browser }) => {
    const root = path.join(requireSvgEngineFixtureRoot(), "upstream/resvg/tests");
    const page = await browser.newPage({
      viewport: { width: 300, height: 300 },
      deviceScaleFactor: 1,
    });
    try {
      for (const name of ["with-an-image-child", "with-a-text-child"]) {
        const input = `tests/painting/marker/${name}.svg`;
        const inputSha256 = createHash("sha256")
          .update(fs.readFileSync(path.join(root, input)))
          .digest("hex");
        const result = await captureMarkerFixture(page, root, {
          input,
          inputSha256,
          upstreamPngSha256: "0".repeat(64),
        });
        expect(result.png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
        expect(result.fontLoaded).toBe(true);
        if (name === "with-an-image-child")
          expect(result.resources.some((resource) => resource.path === "resources/image.svg")).toBe(
            true,
          );
      }
    } finally {
      await page.close();
    }
  });

  for (const fixture of markerBoundaryCases) {
    test(`Chrome observes original SVG marker boundary: ${fixture.path}`, async ({
      browser,
    }, testInfo) => {
      const sourcePath = path.resolve(
        path.join(requireSvgEngineFixtureRoot(), "upstream/resvg/tests/tests/painting"),
        fixture.path,
      );
      const bytes = fs.readFileSync(sourcePath);
      const sourceSha256 = createHash("sha256").update(bytes).digest("hex");
      const page = await browser.newPage({
        viewport: { width: 300, height: 300 },
        deviceScaleFactor: 1,
      });
      try {
        const samples = await markerPixelSamples(page, bytes, fixture.points);
        const controlBytes = "control" in fixture ? fs.readFileSync(fixture.control) : undefined;
        const control = controlBytes && {
          sourceSha256: createHash("sha256").update(controlBytes).digest("hex"),
          samples: await markerPixelSamples(page, controlBytes, fixture.points),
        };
        await testInfo.attach("marker-boundary-observation", {
          body: Buffer.from(
            JSON.stringify(
              {
                sourcePath,
                sourceSha256,
                chromeVersion: browser.version(),
                width: 300,
                height: 300,
                samples,
                control,
              },
              null,
              2,
            ),
          ),
          contentType: "application/json",
        });
        if ("expected" in fixture) {
          for (const sample of samples) {
            expect(sample.premultiplied, `${fixture.path} (${sample.x}, ${sample.y})`).toEqual(
              fixture.expected,
            );
          }
        } else {
          if (!control) throw new Error("Missing direct-triangle control");
          expect(samples.map(({ premultiplied }) => premultiplied)).toEqual(
            control.samples.map(({ premultiplied }) => premultiplied),
          );
          expect(samples.find(({ x, y }) => x === 143 && y === 35)?.premultiplied).toEqual([
            0, 0, 191, 191,
          ]);
          expect(samples.find(({ x, y }) => x === 143 && y === 38)?.premultiplied).toEqual([
            0, 0, 0, 0,
          ]);
        }
      } finally {
        await page.close();
      }
    });
  }
}
