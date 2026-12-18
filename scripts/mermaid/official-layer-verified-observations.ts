import path from "node:path";
import { sha256 } from "./mermaid-pair-manifest";
import { parsePairManifest } from "./mermaid-pair-json";
import { historicalOfficialIdentity, verifyHistoricalOfficialManifest } from "./historical-official-reuse";
import { recordValue, stringValue } from "./reference_pair_repository_values";
import {
  parseRasterProductionReceipt, rasterCaptureContext,
  type RasterBindingRow, type RasterPairObservation,
} from "./raster-production-binding";
import { verifyRasterComparisonRole } from "./raster-comparison-verification";
import type { RoleBinding } from "./raster-comparison-roles";

export interface PinnedOfficialLayer {
  directory: string;
  binding: RoleBinding;
}

export interface OfficialLayerReads {
  readObservedFile(filePath: string): Buffer;
}

// Full original producer observation, including any replaced baseline rows. The
// original receipt inventory is verified, never edited to match the current selection.
export function verifyOriginalOfficialRasterLayer(context: OfficialLayerReads, layer: PinnedOfficialLayer) {
  const { binding } = layer;
  const receipt = parseRasterProductionReceipt(binding.receiptBytes);
  const manifestPins = new Map(binding.manifests.map(({ slug, sha256 }) => [slug, sha256]));
  const rows = receipt.rows.map((row) => observeOfficialLayerRow(
    context, layer.directory, row, manifestPins.get(row.slug),
  ));
  const contexts = new Map<string, ReturnType<typeof rasterCaptureContext>>();
  verifyRasterComparisonRole("official", rows, () => binding, contexts);
  return {
    observations: new Map(rows.map((row) => [row.slug, row])),
    contexts,
    rows: new Map(receipt.rows.map((row) => [row.slug, row])),
  };
}

function observeOfficialLayerRow(
  context: OfficialLayerReads,
  directory: string,
  row: RasterBindingRow,
  manifestPin: string | undefined,
): RasterPairObservation {
  const slug = row.slug;
  // receipt parser checks exact inventory; keep path containment explicit here.
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(slug)) throw new Error("Invalid official layer slug");
  const bytes = (suffix: string) => context.readObservedFile(path.join(directory, slug + suffix));
  const manifestBytes = bytes(".pair.json");
  if (manifestPin === undefined || sha256(manifestBytes) !== manifestPin) {
    throw new Error(`Official layer manifest differs from pin: ${slug}`);
  }
  const pair = parsePairManifest(manifestBytes.toString("utf8"));
  const identity = historicalOfficialIdentity(pair);
  verifyHistoricalOfficialManifest({ ...identity, directory, trustedRow: row }, pair);
  const config = recordValue(pair.config, "raster config");
  const stages = recordValue(recordValue(pair.provenance.document, "raster provenance").stages ?? null, "raster stages");
  const raw = recordValue(stages.rawMermaid ?? null, "raw raster stage");
  const png = bytes(".png");
  return {
    slug,
    role: "official",
    sourceSvg: bytes(".svg"),
    renderedSvg: bytes(".rendered.svg"),
    png,
    publishedPng: png,
    pngDimensions: pair.png,
    config: pair.config,
    manifest: {
      sourceSvgSha256: pair.sourceSvgSha256,
      renderedSvgSha256: pair.renderedSvgSha256,
      pngSha256: pair.pngSha256,
      configSha256: pair.configSha256,
    },
    rawSvgSha256: stringValue(raw.sha256, "raw raster stage SHA"),
    stageSvgSha256: pair.renderedSvgSha256,
    canonicalSourceSha256: stringValue(config.canonicalSourceSha256, "canonical raster source SHA"),
    provenanceSha256: pair.provenance.sha256,
    loadedSvgSha256: row.loadedSvgSha256,
    capture: row.capture,
  };
}
