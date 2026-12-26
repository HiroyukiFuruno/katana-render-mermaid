import { rasterCaptureFixture } from "./raster_binding_test_fixtures";
import type { RasterEndpoint, RasterPairObservation, RasterProductionReceipt, RasterRole, TrustedRasterInput } from "./raster-production-binding";
import { createRasterProductionReceipt, rasterSha256 } from "./raster-production-binding";

export const hash = (value: string): string => rasterSha256(Buffer.from(value));
export const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>');
export const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aGk0AAAAASUVORK5CYII=",
  "base64",
);
export const WHITE_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADUlEQVQIHWP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC",
  "base64",
);

export function sample(role: RasterRole = "official") {
  const config = {
    viewport: { width: 1, height: 1, deviceScaleFactor: 1 },
    theme: "dark",
    referenceMode: "strictVendorOriginal",
    captureResize: "capture-box-only-raw-svg-v1",
    sourceFontUrls: [],
    externalImageWaitPolicy: "svg-image-load-decode-positive-dimensions-and-frame-v2",
  };
  const capture = rasterCaptureFixture(SVG, "capture DOM");
  const endpoints: RasterEndpoint[] = (
    ["producer", "browser", "playwright", "lock", "runtime", "font", "config"] as const
  ).map((kind, index) => {
    const identity = {
      path: `/pinned/${kind}`,
      canonical: `/pinned/${kind}`,
      sha256: hash(kind),
      size: 10,
      dev: 1,
      ino: index + 1,
      mode: 33188,
    };
    return {
      name: kind,
      kind,
      version: "synthetic-test-v1",
      before: identity,
      end: { ...identity },
    };
  });
  const manifest = {
    sourceSvgSha256: rasterSha256(SVG),
    renderedSvgSha256: rasterSha256(SVG),
    pngSha256: rasterSha256(PNG),
    configSha256: hash(JSON.stringify(config)),
  };
  const pair: RasterPairObservation = {
    slug: "class-ja-03",
    role,
    sourceSvg: SVG,
    renderedSvg: SVG,
    png: PNG,
    publishedPng: PNG,
    pngDimensions: { width: 1, height: 1 },
    config,
    manifest,
    rawSvgSha256: hash("raw SVG"),
    stageSvgSha256: hash("stage SVG"),
    canonicalSourceSha256: hash("canonical Mermaid"),
    provenanceSha256: hash("strict provenance"),
    loadedSvgSha256: rasterSha256(SVG),
    capture,
  };
  const receipt: RasterProductionReceipt = {
    schema: "katana-mermaid-raster-production-v1",
    diagnosticOnly: true,
    accepted: false,
    producerSucceeded: true,
    role,
    attempt: "/fresh/attempt-1",
    nonce: "external-nonce-1",
    inventory: [pair.slug],
    endpoints,
    rows: [
      {
        slug: pair.slug,
        ...manifest,
        loadedSvgSha256: pair.loadedSvgSha256,
        rawSvgSha256: pair.rawSvgSha256,
        stageSvgSha256: pair.stageSvgSha256,
        canonicalSourceSha256: pair.canonicalSourceSha256,
        provenanceSha256: pair.provenanceSha256,
        publishedPngSha256: manifest.pngSha256,
        png: pair.pngDimensions,
        capture,
      },
    ],
  };
  const bytes = createRasterProductionReceipt(receipt);
  const trusted: TrustedRasterInput = {
    receiptSha256: rasterSha256(bytes),
    role,
    attempt: receipt.attempt,
    nonce: receipt.nonce,
    inventory: receipt.inventory,
  };
  return { receipt, bytes, trusted, pair, endpoints };
}
