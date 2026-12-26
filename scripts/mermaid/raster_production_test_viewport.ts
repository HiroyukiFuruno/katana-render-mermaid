import { expect, test } from "bun:test";
import { rasterCaptureContext } from "./raster-production-binding";
import { SVG } from "./raster_production_test_support";
import { rasterCaptureFixture } from "./raster_binding_test_fixtures";

test("prepared viewport policy binds actual viewport to raw capture bounds", () => {
  const capture = rasterCaptureFixture(SVG, "capture DOM");
  capture.viewport = { width: 1724, height: 1863 };
  capture.bounds = { x: 0, y: 0, width: 1724, height: 1863 };
  const config = {
    viewport: { width: 1724, height: 1863, deviceScaleFactor: 1 },
    initialViewport: { width: 1520, height: 845, deviceScaleFactor: 1 },
    theme: "dark",
    referenceMode: "strictVendorOriginal",
    captureResize: "raw-svg-viewbox-viewport-before-assignment-v1",
    sourceFontUrls: [],
    externalImageWaitPolicy: "svg-image-load-decode-positive-dimensions-and-frame-v2",
  };
  expect(rasterCaptureContext(config, capture).viewport).toEqual(capture.viewport);
  expect(() =>
    rasterCaptureContext(config, { ...capture, viewport: { width: 1520, height: 845 } }),
  ).toThrow("Actual raster capture context differs");
  expect(() =>
    rasterCaptureContext(config, {
      ...capture,
      bounds: { ...capture.bounds, width: 1520 },
    }),
  ).toThrow("Prepared viewport differs");
  expect(() => rasterCaptureContext({ ...config, captureResize: "unknown" }, capture)).toThrow(
    "Unsupported strict raster capture policy",
  );
});
