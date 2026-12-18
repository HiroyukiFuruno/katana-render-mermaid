import { expect, test } from "bun:test";
import { verifyHistoricalCaptureMetadata } from "./historical-official-preflight";
import type { MermaidPairManifest } from "./mermaid-pair-manifest";
import { rasterCaptureFixture } from "./raster_binding_test_fixtures";
import type { RasterBindingRow } from "./raster-production-binding";

test("historical preflight rejects inconsistent capture metadata", () => {
  const pair = {
    renderedSvgSha256: "rendered",
    png: { width: 1, height: 1 },
    config: {
      referenceMode: "strictVendorOriginal",
      captureResize: "raw-svg-viewbox-viewport-before-assignment-v1",
      sourceFontUrls: [],
      externalImageWaitPolicy: "svg-image-load-decode-positive-dimensions-and-frame-v2",
      viewport: { width: 1, height: 1, deviceScaleFactor: 1 },
      theme: "dark",
      canonicalSourceSha256: "canonical",
    },
    provenance: { document: { stages: { rawMermaid: { sha256: "raw" } } } },
  } as unknown as MermaidPairManifest;
  const row = {
    slug: "unit",
    stageSvgSha256: "rendered",
    rawSvgSha256: "raw",
    canonicalSourceSha256: "canonical",
    png: { width: 1, height: 1 },
    capture: rasterCaptureFixture(Buffer.from("svg"), "dom"),
  } as unknown as RasterBindingRow;
  expect(() => verifyHistoricalCaptureMetadata(pair, row)).not.toThrow();
  expect(() => verifyHistoricalCaptureMetadata(pair, { ...row, rawSvgSha256: "other" })).toThrow(
    "capture metadata differs",
  );
  expect(() => verifyHistoricalCaptureMetadata(pair, { ...row, png: { width: 2, height: 1 } })).toThrow(
    "capture metadata differs",
  );
  expect(() =>
    verifyHistoricalCaptureMetadata(pair, {
      ...row,
      capture: { ...row.capture, theme: "light" },
    }),
  ).toThrow("capture context differs");
});
