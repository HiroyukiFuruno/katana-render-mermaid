import type { MermaidPairManifest } from "./mermaid-pair-manifest";
import { rasterCaptureContext, rasterSha256, type RasterBindingRow, type RasterCaptureState } from "./raster-production-binding";

export function assertScreenshotPublishedBytes(
  screenshot: Buffer,
  attemptPng: Buffer,
  publishedPng: Buffer,
) {
  if (
    !Buffer.isBuffer(screenshot) ||
    !screenshot.equals(attemptPng) ||
    !screenshot.equals(publishedPng)
  ) {
    throw new Error("Screenshot Buffer, attempt PNG and published PNG differ");
  }
}

export interface RasterPublication {
  manifest: MermaidPairManifest;
  sourceSvg: Buffer;
  renderedSvg: Buffer;
  screenshot: Buffer;
  attemptPng: Buffer;
  publishedPng: Buffer;
  capture: RasterCaptureState;
  rawSvgSha256: string;
  canonicalSourceSha256: string;
}

export function publicationRow(input: RasterPublication): RasterBindingRow {
  const { manifest } = input;
  assertScreenshotPublishedBytes(input.screenshot, input.attemptPng, input.publishedPng);
  rasterCaptureContext(manifest.config, input.capture);
  const source = rasterSha256(input.sourceSvg),
    rendered = rasterSha256(input.renderedSvg),
    loaded = input.capture.svg.inputSha256;
  if (
    source !== rendered ||
    source !== loaded ||
    source !== manifest.sourceSvgSha256 ||
    rendered !== manifest.renderedSvgSha256 ||
    rasterSha256(input.screenshot) !== manifest.pngSha256
  )
    throw new Error("Actual raster SVG/PNG differs from published pair");
  return {
    slug: manifest.slug,
    sourceSvgSha256: source,
    renderedSvgSha256: rendered,
    loadedSvgSha256: loaded,
    rawSvgSha256: input.rawSvgSha256,
    stageSvgSha256: rendered,
    canonicalSourceSha256: input.canonicalSourceSha256,
    provenanceSha256: manifest.provenance.sha256,
    pngSha256: manifest.pngSha256,
    publishedPngSha256: rasterSha256(input.publishedPng),
    png: manifest.png,
    configSha256: manifest.configSha256,
    capture: input.capture,
  };
}
