import path from "node:path";
import { LAYERED_OFFICIAL_RASTER_SCHEMA, readLayeredOfficialBinding } from "./official-layered-raster-binding";
import type { JsonInput } from "./raster-json-input";
import {
  absolute,
  assertRelativeAssetBoundary,
  digest,
  initializeRepositoryRoot,
  keys,
  object,
  observeRepositoryRoot,
  readObservedFile,
  resolveRuntimeAsset,
  physicalFileIdentity,
  text,
  type ComparisonFileState,
} from "./raster-comparison-file";
import { comparisonRoleConfig } from "./raster-comparison-builder";
import {
  readRole,
  readHistoricalOfficialRole,
  type RoleBinding,
} from "./raster-comparison-roles";
import { verifyRasterComparisonRole } from "./raster-comparison-verification";
import {
  HISTORICAL_OFFICIAL_SCHEMA,
  HistoricalOfficialBindingState,
  type HistoricalOfficialJsDigests,
  readHistoricalOfficialJsAssets,
} from "./historical-official-raster-binding";
import {
  parseRasterComparisonConfigCli,
  runRasterComparisonConfigCli,
  rasterComparisonInventory,
  writeHistoricalOfficialRasterComparisonConfig,
  writeRasterComparisonConfig,
  type RasterComparisonConfigInput,
  type RasterRoleConfigInput,
} from "./raster-comparison-config";
import {
  rasterCaptureContext,
  rasterSha256,
  sameRasterFileIdentity,
  type RasterBindingRow,
  type RasterFileIdentity,
  type RasterPairObservation,
  type RasterRole,
} from "./raster-production-binding";

export type { RasterComparisonConfigInput, RasterRoleConfigInput } from "./raster-comparison-config";
export {
  parseRasterComparisonConfigCli,
  rasterComparisonInventory,
  writeHistoricalOfficialRasterComparisonConfig,
  writeRasterComparisonConfig,
};
export { physicalFileIdentity } from "./raster-comparison-file";

export class RasterComparisonBinding {
  private readonly state: ComparisonFileState = {
    repositoryRoot: "",
    repositoryStamp: null,
    relativeAssetAncestors: new Map(),
    pins: new Map(),
  };
  private readonly verifiedContexts = new Map<
    string,
    ReturnType<typeof rasterCaptureContext>
  >();
  private readonly roles = new Map<RasterRole, RoleBinding>();
  private readonly historical = new HistoricalOfficialBindingState();
  private layered?: ReturnType<typeof readLayeredOfficialBinding>;
  private layeredJs?: HistoricalOfficialJsDigests;
  static read(configPath: string, expectedSha256: string, inventory: string[]) {
    const binding = new RasterComparisonBinding();
    const bytes = binding.readObservedFile(absolute(configPath));
    if (rasterSha256(bytes) !== digest(expectedSha256))
      throw new Error("Externally pinned raster comparison config SHA mismatch");
    const config = object(JSON.parse(bytes.toString("utf8")), "raster comparison config");
    const layered = config.schema === LAYERED_OFFICIAL_RASTER_SCHEMA;
    const historical = config.schema === HISTORICAL_OFFICIAL_SCHEMA;
    keys(config, ["schema", "diagnosticOnly", "accepted", "trustedRepositoryRoot", "roles", ...(historical || layered ? ["officialJsAssets"] : [])]);
    if (
      (!historical && !layered && config.schema !== "katana-mermaid-trusted-raster-comparison-v1") ||
      config.diagnosticOnly !== true ||
      config.accepted !== false
    )
      throw new Error("Unsupported trusted raster comparison config");
    binding.initializeRepositoryRoot(text(config.trustedRepositoryRoot));
    const roles = object(config.roles, "raster roles");
    keys(roles, ["official", "candidate"]);
    if (layered) {
      binding.layeredJs = readHistoricalOfficialJsAssets(binding, config.officialJsAssets);
      binding.layered = readLayeredOfficialBinding(binding, roles.official, inventory);
    } else {
      binding.roles.set("official", historical
        ? readHistoricalOfficialRole(binding, "official", roles.official, inventory)
        : binding.readRole("official", roles.official, inventory));
      if (historical) binding.historical.load(binding, binding.role("official").receiptBytes, config.officialJsAssets);
    }
    binding.roles.set("candidate", binding.readRole("candidate", roles.candidate, inventory));
    binding.assertUnchanged();
    return binding;
  }
  static validateOfficialRole(
    repositoryRoot: string,
    input: RasterRoleConfigInput,
    inventory: string[],
  ): void {
    const binding = new RasterComparisonBinding();
    binding.initializeRepositoryRoot(repositoryRoot);
    const pins = new Map<string, RasterFileIdentity>();
    const role = comparisonRoleConfig("official", input, inventory, binding.state.repositoryRoot, pins);
    binding.roles.set("official", binding.readRole("official", role, inventory));
    for (const slug of inventory)
      binding.readPairManifest(
        "official",
        slug,
        path.join(absolute(input.pairDirectory), `${slug}.pair.json`),
      );
    binding.assertUnchanged();
    for (const [file, pin] of pins)
      if (!sameRasterFileIdentity(pin, physicalFileIdentity(file)))
        throw new Error(`Raster builder input changed: ${file}`);
  }
  readObservedFile(filePath: string): Buffer {
    return readObservedFile(this.state, filePath);
  }
  readPairManifest(role: RasterRole, slug: string, filePath: string): Buffer {
    const expected = this.selectedRole(role, slug).manifests.find((row) => row.slug === slug);
    const bytes = this.readObservedFile(filePath);
    if (expected === undefined || rasterSha256(bytes) !== expected.sha256)
      throw new Error(`Externally pinned pair manifest differs: ${role}/${slug}`);
    return bytes;
  }
  captureObservation(role: RasterRole, slug: string) {
    const observation = this.selectedRole(role, slug).observations.find((row) => row.slug === slug);
    if (observation === undefined)
      throw new Error(`Missing trusted raster capture ${role}/${slug}`);
    return observation;
  }
  isHistoricalOfficial(): boolean {
    return this.layered !== undefined || this.historical.isEnabled();
  }
  historicalOfficialRow(slug: string): RasterBindingRow {
    return this.layered?.get(slug).row ?? this.historical.row(slug);
  }
  officialJsDigests(): HistoricalOfficialJsDigests {
    return this.layeredJs ?? this.historical.jsDigests();
  }
  verifyRole(role: RasterRole, pairs: RasterPairObservation[]): void {
    if (role === "official" && this.layered) {
      this.layered.verify(pairs, this.verifiedContexts);
    } else verifyRasterComparisonRole(role, pairs, (value) => this.role(value), this.verifiedContexts);
  }
  requireRepositoryRoot(expectedCanonicalRoot: string): void {
    observeRepositoryRoot(this.state);
    if (this.state.repositoryRoot !== absolute(expectedCanonicalRoot))
      throw new Error("Trusted raster repository anchor differs from comparison repository");
  }
  resolveRuntimeAsset(assetPath: string): string {
    return resolveRuntimeAsset(this.state, assetPath);
  }
  assertUnchanged(): void {
    for (const [filePath, identity] of this.state.pins) {
      assertRelativeAssetBoundary(this.state, filePath);
      if (!sameRasterFileIdentity(identity, physicalFileIdentity(filePath)))
        throw new Error(`Raster comparison endpoint drift: ${filePath}`);
    }
    observeRepositoryRoot(this.state);
  }
  private initializeRepositoryRoot(repositoryRoot: string): void {
    initializeRepositoryRoot(this.state, repositoryRoot);
  }
  private readRole(role: RasterRole, value: JsonInput, inventory: string[]): RoleBinding {
    return readRole(this, role, value, inventory);
  }
  private selectedRole(role: RasterRole, slug: string): RoleBinding {
    return role === "official" && this.layered ? this.layered.get(slug).binding : this.role(role);
  }
  private role(role: RasterRole): RoleBinding {
    const value = this.roles.get(role);
    if (value === undefined) throw new Error(`Missing trusted raster role ${role}`);
    return value;
  }

}

if (import.meta.main) runRasterComparisonConfigCli(process.argv.slice(2));
