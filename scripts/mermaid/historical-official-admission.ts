import path from "node:path";
import { historicalOfficialIdentity, verifyHistoricalOfficialManifest } from "./historical-official-reuse";
import {
  pinHistoricalPairFiles,
  verifyHistoricalCaptureMetadata,
} from "./historical-official-preflight";
import type { OfficialReferenceIdentity } from "./historical-official-plan";
import { parsePairManifest } from "./mermaid-pair-json";
import { comparisonRoleConfig } from "./raster-comparison-builder";
import type { RasterRoleConfigInput } from "./raster-comparison-config";
import { physicalFileIdentity, readPhysicalFile } from "./raster-comparison-file";
import { readHistoricalOfficialRole } from "./raster-comparison-roles";
import { assertExactPairInventory } from "./reference_pair_inventory_files";
import {
  parseRasterProductionReceipt,
  sameRasterFileIdentity,
  type RasterFileIdentity,
} from "./raster-production-binding";

export interface HistoricalOfficialKeys {
  fixtureDigests: ReadonlyMap<string, string>;
  mermaidJsSha256: string;
  mermaidZenumlJsSha256: string;
}

// 実行証跡の事前確認であり、画像・入力の最終照合は採点時に別途行う。
export function validateHistoricalOfficialAdmission(
  repositoryRoot: string,
  input: RasterRoleConfigInput,
  inventory: string[],
  keys: HistoricalOfficialKeys,
): void {
  validateHistoricalOfficialProducer(repositoryRoot, input, inventory, keys);
}

export function validateHistoricalOfficialProducer(
  repositoryRoot: string,
  input: RasterRoleConfigInput,
  inventory: string[],
  keys?: HistoricalOfficialKeys,
): void {
  inspectHistoricalOfficialProducer(repositoryRoot, input, inventory, keys, false);
}

export function verifiedHistoricalOfficialIdentities(
  repositoryRoot: string,
  input: RasterRoleConfigInput,
  inventory: string[],
): OfficialReferenceIdentity[] {
  return inspectHistoricalOfficialProducer(repositoryRoot, input, inventory, undefined, true);
}

function inspectHistoricalOfficialProducer(
  repositoryRoot: string,
  input: RasterRoleConfigInput,
  inventory: string[],
  keys: HistoricalOfficialKeys | undefined,
  discoverIdentities: boolean,
): OfficialReferenceIdentity[] {
  const pins = new Map<string, RasterFileIdentity>();
  const role = comparisonRoleConfig("official", input, inventory, repositoryRoot, pins);
  assertExactPairInventory(input.pairDirectory, inventory, "official");
  const binding = readHistoricalOfficialRole(
    { readObservedFile: (filePath) => readPhysicalFile(filePath).bytes },
    "official",
    role,
    inventory,
  );
  const identities: OfficialReferenceIdentity[] = [];
  const observedRuntimes = discoverIdentities
    ? new Map(binding.endpoints.filter((endpoint) => endpoint.kind === "runtime")
      .map((endpoint) => [endpoint.name, endpoint.end.sha256]))
    : null;
  if (keys !== undefined || discoverIdentities) {
    for (const row of parseRasterProductionReceipt(binding.receiptBytes).rows) {
      pinHistoricalPairFiles(input.pairDirectory, row, pins);
      const manifestPath = path.join(input.pairDirectory, `${row.slug}.pair.json`);
      const manifest = readPhysicalFile(manifestPath);
      const expectedManifest = pins.get(manifestPath);
      if (expectedManifest === undefined || !sameRasterFileIdentity(expectedManifest, manifest.identity)) {
        throw new Error(`Historical official manifest changed: ${row.slug}`);
      }
      const pair = parsePairManifest(manifest.bytes.toString("utf8"));
      const identity = historicalOfficialIdentity(pair);
      if (observedRuntimes !== null && (
        observedRuntimes.get("runtime-mermaid") !== identity.mermaidJsSha256 ||
        observedRuntimes.get("runtime-zenuml") !== identity.mermaidZenumlJsSha256
      )) {
        throw new Error(`Historical official runtime differs from the recorded producer: ${row.slug}`);
      }
      const fixtureSha256 = keys === undefined ? identity.fixtureSha256 : keys.fixtureDigests.get(row.slug);
      if (fixtureSha256 === undefined) throw new Error(`Missing historical fixture: ${row.slug}`);
      verifyHistoricalOfficialManifest(
        {
          directory: input.pairDirectory,
          slug: row.slug,
          trustedRow: row,
          fixtureSha256,
          mermaidJsSha256: keys?.mermaidJsSha256 ?? identity.mermaidJsSha256,
          mermaidZenumlJsSha256: keys?.mermaidZenumlJsSha256 ?? identity.mermaidZenumlJsSha256,
        },
        pair,
      );
      verifyHistoricalCaptureMetadata(pair, row);
      identities.push(identity);
    }
  }
  for (const [filePath, identity] of pins) {
    if (!sameRasterFileIdentity(identity, physicalFileIdentity(filePath))) {
      throw new Error(`Historical official admission input changed: ${filePath}`);
    }
  }
  return identities;
}
