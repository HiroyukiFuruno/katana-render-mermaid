import type { JsonValue } from "./mermaid-pair-manifest";

export type RasterRole = "official" | "candidate";
export type RasterIdentityInteger = number | string;
export type RasterFileIdentity = {
  path: string;
  canonical: string;
  sha256: string;
  size: number;
  dev: RasterIdentityInteger;
  ino: RasterIdentityInteger;
  mode: number;
};
export type RasterEndpoint = {
  name: string;
  kind: "producer" | "browser" | "playwright" | "lock" | "runtime" | "font" | "config";
  version: string;
  before: RasterFileIdentity;
  end: RasterFileIdentity;
};
export type RasterCaptureState = {
  domSha256Before: string;
  domSha256After: string;
  svg: {
    policy: "browser-domparser-html-svg-outerhtml-v1";
    inputSha256: string;
    expectedDomSha256: string;
    assignedDomSha256: string;
    beforeDomSha256: string;
    endDomSha256: string;
  };
  bounds: { x: number; y: number; width: number; height: number };
  viewport: { width: number; height: number };
  deviceScaleFactor: number;
  theme: string;
  resized: boolean;
  fontsReady: true;
  imagesDecoded: true;
};
export interface RasterBindingRow {
  slug: string;
  sourceSvgSha256: string;
  renderedSvgSha256: string;
  loadedSvgSha256: string;
  rawSvgSha256: string;
  stageSvgSha256: string;
  canonicalSourceSha256: string;
  provenanceSha256: string;
  pngSha256: string;
  publishedPngSha256: string;
  png: { width: number; height: number };
  configSha256: string;
  capture: RasterCaptureState;
}
export interface RasterProductionReceipt {
  schema: "katana-mermaid-raster-production-v1";
  diagnosticOnly: true;
  accepted: false;
  producerSucceeded: true;
  role: RasterRole;
  attempt: string;
  nonce: string;
  inventory: string[];
  endpoints: RasterEndpoint[];
  rows: RasterBindingRow[];
}
export interface TrustedRasterInput {
  receiptSha256: string;
  role: RasterRole;
  attempt: string;
  nonce: string;
  inventory: string[];
}
export interface RasterPairObservation {
  slug: string;
  role: RasterRole;
  sourceSvg: Buffer;
  renderedSvg: Buffer;
  png: Buffer;
  publishedPng: Buffer;
  pngDimensions: { width: number; height: number };
  config: JsonValue;
  manifest: Pick<
    RasterBindingRow,
    "sourceSvgSha256" | "renderedSvgSha256" | "pngSha256" | "configSha256"
  >;
  rawSvgSha256: string;
  stageSvgSha256: string;
  canonicalSourceSha256: string;
  provenanceSha256: string;
  loadedSvgSha256: string;
  capture: RasterCaptureState;
}
