import path from "node:path";
import type { JsonValue, MermaidPairManifest } from "./mermaid-pair-manifest";
import { physicalFileIdentity } from "./raster-comparison-file";
import {
  rasterCaptureContext,
  sameRasterFileIdentity,
  type RasterBindingRow,
  type RasterFileIdentity,
} from "./raster-production-binding";

function record(value: JsonValue | undefined): { [key: string]: JsonValue } {
  if (value === undefined || value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Historical official capture metadata is incomplete");
  }
  return value;
}

export function verifyHistoricalCaptureMetadata(
  pair: MermaidPairManifest,
  row: RasterBindingRow,
): void {
  const config = record(pair.config);
  const provenance = record(pair.provenance.document);
  const stages = record(provenance.stages);
  const raw = record(stages.rawMermaid);
  if (
    row.stageSvgSha256 !== pair.renderedSvgSha256 ||
    row.rawSvgSha256 !== raw.sha256 ||
    row.canonicalSourceSha256 !== config.canonicalSourceSha256 ||
    row.png.width !== pair.png.width ||
    row.png.height !== pair.png.height
  ) {
    throw new Error(`Historical official capture metadata differs: ${row.slug}`);
  }
  rasterCaptureContext(pair.config, row.capture);
}

export function pinHistoricalPairFiles(
  directory: string,
  row: RasterBindingRow,
  pins: Map<string, RasterFileIdentity>,
): void {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(row.slug) || row.slug === "." || row.slug === "..") {
    throw new Error("Unsafe historical official fixture slug");
  }
  const files = [
    [`${row.slug}.svg`, row.sourceSvgSha256],
    [`${row.slug}.rendered.svg`, row.renderedSvgSha256],
    [`${row.slug}.png`, row.pngSha256],
  ];
  for (const [name, digest] of files) {
    if (name === undefined || digest === undefined) throw new Error("Invalid historical file pin");
    const filePath = path.join(directory, name);
    const identity = physicalFileIdentity(filePath);
    const previous = pins.get(filePath);
    if (
      identity.sha256 !== digest ||
      (previous !== undefined && !sameRasterFileIdentity(previous, identity))
    ) {
      throw new Error(`Historical official image differs: ${row.slug}`);
    }
    pins.set(filePath, identity);
  }
}
