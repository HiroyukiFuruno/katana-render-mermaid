import type { JsonInput, JsonFields } from "./raster-json-input";
import type { RasterBindingRow, RasterCaptureState } from "./raster-production-types";
import { digest, dimensions, equal, number, record, text } from "./raster-production-values";

export function capture(value: JsonInput | JsonFields<RasterCaptureState>): RasterCaptureState {
  const row = record(
    value,
    [
      "domSha256Before",
      "domSha256After",
      "svg",
      "bounds",
      "viewport",
      "deviceScaleFactor",
      "theme",
      "resized",
      "fontsReady",
      "imagesDecoded",
    ],
    "capture state",
  );
  const svg = record(
    row.svg,
    [
      "policy",
      "inputSha256",
      "expectedDomSha256",
      "assignedDomSha256",
      "beforeDomSha256",
      "endDomSha256",
    ],
    "SVG DOM binding",
  );
  if (svg.policy !== "browser-domparser-html-svg-outerhtml-v1")
    throw new Error("Unsupported SVG DOM serialization policy");
  const dom = digest(svg.expectedDomSha256);
  equal(
    [digest(svg.assignedDomSha256), digest(svg.beforeDomSha256), digest(svg.endDomSha256)],
    [dom, dom, dom],
    "Expected/assigned/captured SVG DOM differs",
  );
  const bounds = record(row.bounds, ["x", "y", "width", "height"], "bounds");
  if (typeof row.resized !== "boolean" || row.fontsReady !== true || row.imagesDecoded !== true) {
    throw new Error("Capture fonts/images/state not ready");
  }
  const result: RasterCaptureState = {
    domSha256Before: digest(row.domSha256Before),
    domSha256After: digest(row.domSha256After),
    svg: {
      policy: "browser-domparser-html-svg-outerhtml-v1",
      inputSha256: digest(svg.inputSha256),
      expectedDomSha256: dom,
      assignedDomSha256: dom,
      beforeDomSha256: dom,
      endDomSha256: dom,
    },
    bounds: {
      x: number(bounds.x, -Number.MAX_SAFE_INTEGER),
      y: number(bounds.y, -Number.MAX_SAFE_INTEGER),
      width: number(bounds.width, Number.MIN_VALUE),
      height: number(bounds.height, Number.MIN_VALUE),
    },
    viewport: dimensions(row.viewport),
    deviceScaleFactor: number(row.deviceScaleFactor, Number.MIN_VALUE),
    theme: text(row.theme, "theme"),
    resized: row.resized,
    fontsReady: true,
    imagesDecoded: true,
  };
  if (result.domSha256Before !== result.domSha256After)
    throw new Error("Capture DOM endpoint drift");
  return result;
}
export function parseRow(value: JsonInput): RasterBindingRow {
  const row = record(
    value,
    [
      "slug",
      "sourceSvgSha256",
      "renderedSvgSha256",
      "loadedSvgSha256",
      "rawSvgSha256",
      "stageSvgSha256",
      "canonicalSourceSha256",
      "provenanceSha256",
      "pngSha256",
      "publishedPngSha256",
      "png",
      "configSha256",
      "capture",
    ],
    "raster row",
  );
  const result: RasterBindingRow = {
    slug: text(row.slug, "slug"),
    sourceSvgSha256: digest(row.sourceSvgSha256),
    renderedSvgSha256: digest(row.renderedSvgSha256),
    loadedSvgSha256: digest(row.loadedSvgSha256),
    rawSvgSha256: digest(row.rawSvgSha256),
    stageSvgSha256: digest(row.stageSvgSha256),
    canonicalSourceSha256: digest(row.canonicalSourceSha256),
    provenanceSha256: digest(row.provenanceSha256),
    pngSha256: digest(row.pngSha256),
    publishedPngSha256: digest(row.publishedPngSha256),
    png: dimensions(row.png),
    configSha256: digest(row.configSha256),
    capture: capture(row.capture),
  };
  if (
    result.sourceSvgSha256 !== result.renderedSvgSha256 ||
    result.sourceSvgSha256 !== result.loadedSvgSha256
  ) {
    throw new Error("Strict source/rendered/loaded SVG differs");
  }
  if (result.capture.svg.inputSha256 !== result.sourceSvgSha256)
    throw new Error("Capture SVG input differs from source bytes");
  if (result.pngSha256 !== result.publishedPngSha256)
    throw new Error("Published PNG differs from screenshot bytes");
  return result;
}
