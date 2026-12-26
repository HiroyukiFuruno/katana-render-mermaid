import { isDeepStrictEqual } from "node:util";
import type { JsonValue } from "./mermaid-pair-manifest";
import { capture } from "./raster-production-row";
import { parseRasterProductionReceipt } from "./raster-production-receipt";
import type {
  RasterCaptureState, RasterEndpoint, RasterPairObservation, RasterProductionReceipt, TrustedRasterInput,
} from "./raster-production-types";
import {
  absolute, digest, dimensions, equal, inventory, number, rasterSha256, role, sameRasterFileIdentity, text,
} from "./raster-production-values";

export type * from "./raster-production-types";
export { createRasterProductionReceipt, parseRasterProductionReceipt } from "./raster-production-receipt";
export { parseRasterFileIdentity, rasterSha256, sameRasterFileIdentity } from "./raster-production-values";

export function verifyRasterProductionBinding(
  receiptBytes: Buffer,
  trusted: TrustedRasterInput,
  pairs: RasterPairObservation[],
  observedEndpoints: RasterEndpoint[],
): RasterProductionReceipt {
  if (rasterSha256(receiptBytes) !== digest(trusted.receiptSha256))
    throw new Error("Trusted raster receipt SHA mismatch");
  const receipt = parseRasterProductionReceipt(receiptBytes);
  equal(
    [receipt.role, receipt.attempt, receipt.nonce],
    [role(trusted.role), absolute(trusted.attempt), text(trusted.nonce, "trusted nonce")],
    "Raster role/attempt/nonce mismatch",
  );
  equal(
    receipt.inventory,
    inventory(trusted.inventory),
    "Trusted exact fixture inventory mismatch",
  );
  equal(
    pairs.map((pair) => pair.slug),
    receipt.inventory,
    "Observed exact fixture inventory mismatch",
  );
  if (
    observedEndpoints.length !== receipt.endpoints.length ||
    observedEndpoints.some((endpoint, index) => {
      const expected = receipt.endpoints[index];
      return (
        expected === undefined ||
        endpoint.name !== expected.name ||
        endpoint.kind !== expected.kind ||
        endpoint.version !== expected.version ||
        !sameRasterFileIdentity(endpoint.before, expected.before) ||
        !sameRasterFileIdentity(endpoint.end, expected.end)
      );
    })
  ) {
    throw new Error("Observed producer/tool endpoints mismatch");
  }
  for (const [index, row] of receipt.rows.entries()) {
    const pair = pairs[index];
    if (pair === undefined || pair.role !== receipt.role)
      throw new Error("Observed raster role mismatch");
    const source = rasterSha256(pair.sourceSvg),
      rendered = rasterSha256(pair.renderedSvg),
      png = rasterSha256(pair.png);
    equal(
      [source, rendered, pair.loadedSvgSha256],
      [row.sourceSvgSha256, row.renderedSvgSha256, row.loadedSvgSha256],
      "SVG differs from trusted raster input",
    );
    equal(
      [png, rasterSha256(pair.publishedPng)],
      [row.pngSha256, row.publishedPngSha256],
      "PNG differs from trusted raster output",
    );
    equal(
      pair.manifest,
      {
        sourceSvgSha256: source,
        renderedSvgSha256: rendered,
        pngSha256: png,
        configSha256: row.configSha256,
      },
      "Pair manifest differs from trusted raster binding",
    );
    equal(
      rasterSha256(Buffer.from(JSON.stringify(pair.config))),
      row.configSha256,
      "Capture config differs from trusted raster input",
    );
    equal(pair.pngDimensions, row.png, "PNG dimensions differ from trusted raster output");
    equal(
      [pair.rawSvgSha256, pair.stageSvgSha256, pair.canonicalSourceSha256, pair.provenanceSha256],
      [row.rawSvgSha256, row.stageSvgSha256, row.canonicalSourceSha256, row.provenanceSha256],
      "Source/stage/provenance differs from trusted raster input",
    );
    equal(capture(pair.capture), row.capture, "Capture state differs from trusted raster receipt");
    rasterCaptureContext(pair.config, pair.capture);
  }
  return receipt;
}

// 宣言configと実測captureを結合し、role間比較では描画内容に依存するbounds/DOMを除く。
export function rasterCaptureContext(config: JsonValue, actual: RasterCaptureState) {
  if (config === null || typeof config !== "object" || Array.isArray(config)) {
    throw new Error("Strict raster capture config required");
  }
  const viewport = config.viewport;
  if (viewport === null || typeof viewport !== "object" || Array.isArray(viewport)) {
    throw new Error("Strict raster capture viewport required");
  }
  const expectedViewport = dimensions({ width: viewport.width, height: viewport.height });
  const expectedScale = number(viewport.deviceScaleFactor, Number.MIN_VALUE);
  if (
    config.referenceMode !== "strictVendorOriginal" ||
    !["capture-box-only-raw-svg-v1", "raw-svg-viewbox-viewport-before-assignment-v1"].includes(
      String(config.captureResize),
    ) ||
    !isDeepStrictEqual(config.sourceFontUrls, []) ||
    config.externalImageWaitPolicy !== "svg-image-load-decode-positive-dimensions-and-frame-v2"
  ) {
    throw new Error("Unsupported strict raster capture policy");
  }
  equal(
    [actual.theme, actual.viewport, actual.deviceScaleFactor, actual.resized],
    [text(config.theme, "capture theme"), expectedViewport, expectedScale, false],
    "Actual raster capture context differs from manifest config",
  );
  if (config.captureResize === "raw-svg-viewbox-viewport-before-assignment-v1") {
    equal(
      actual.viewport,
      { width: actual.bounds.width, height: actual.bounds.height },
      "Prepared viewport differs from raw SVG capture bounds",
    );
  }
  if (actual.fontsReady !== true || actual.imagesDecoded !== true) {
    throw new Error("Actual raster capture readiness differs from strict policy");
  }
  return {
    theme: actual.theme,
    viewport: actual.viewport,
    deviceScaleFactor: actual.deviceScaleFactor,
    resized: actual.resized,
    fontsReady: actual.fontsReady,
    imagesDecoded: actual.imagesDecoded,
    svgSerializationPolicy: actual.svg.policy,
    captureResize: config.captureResize,
    sourceFontUrls: config.sourceFontUrls,
    externalImageWaitPolicy: config.externalImageWaitPolicy,
  };
}
