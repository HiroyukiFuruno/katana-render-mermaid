import fs from "node:fs";
import { LAYERED_OFFICIAL_RASTER_SCHEMA } from "./official-layered-raster-binding";
import { buildLayeredOfficialRole, readPinnedLayeredOfficialPlan, type LayeredOfficialPlanInput } from "./official-layered-raster-config";
import path from "node:path";
import { parseArgs } from "node:util";
import { FixtureRepository } from "./diagram_update_fixtures";
import { absolute, physicalFileIdentity } from "./raster-comparison-file";
import { comparisonRoleConfig } from "./raster-comparison-builder";
import {
  rasterSha256,
  sameRasterFileIdentity,
  type RasterRole,
} from "./raster-production-binding";
import { RasterComparisonBinding } from "./raster-comparison-binding";
import {
  HISTORICAL_OFFICIAL_SCHEMA,
  pinHistoricalOfficialJsAssets,
  type HistoricalOfficialJsAssetInput,
} from "./historical-official-raster-binding";

export interface RasterRoleConfigInput {
  receiptPath: string;
  receiptSha256: string;
  processEvidencePath: string;
  processEvidenceSha256: string;
  pairDirectory: string;
}

export interface RasterComparisonConfigInput {
  trustedRepositoryRoot: string;
  fixturesDir: string;
  configPath: string;
  official: RasterRoleConfigInput;
  candidate: RasterRoleConfigInput;
  historicalOfficial?: HistoricalOfficialJsAssetInput;
  layeredOfficial?: LayeredOfficialPlanInput;
}

export function writeRasterComparisonConfig(input: RasterComparisonConfigInput) {
  const root = absolute(input.trustedRepositoryRoot);
  const configPath = absolute(input.configPath);
  const parent = path.dirname(configPath);
  if (fs.realpathSync(parent) !== parent || fs.existsSync(configPath))
    throw new Error("Raster comparison config requires a new canonical output path");
  const inventory = rasterComparisonInventory(input.fixturesDir);
  const pins = new Map<string, ReturnType<typeof physicalFileIdentity>>();
  const roles = {
    official: input.layeredOfficial === undefined
      ? comparisonRoleConfig("official", input.official, inventory, root, pins)
      : buildLayeredOfficialRole(input.layeredOfficial, inventory, root, pins),
    candidate: comparisonRoleConfig("candidate", input.candidate, inventory, root, pins),
  };
  const historicalOfficial =
    input.historicalOfficial === undefined
      ? undefined
      : pinHistoricalOfficialJsAssets(input.historicalOfficial, pins);
  if (input.layeredOfficial !== undefined && historicalOfficial === undefined) {
    throw new Error("Layered official comparison requires pinned renderer assets");
  }
  const config = {
    schema:
      historicalOfficial === undefined
        ? "katana-mermaid-trusted-raster-comparison-v1"
        : input.layeredOfficial === undefined ? HISTORICAL_OFFICIAL_SCHEMA : LAYERED_OFFICIAL_RASTER_SCHEMA,
    diagnosticOnly: true,
    accepted: false,
    trustedRepositoryRoot: root,
    roles,
    ...(historicalOfficial === undefined ? {} : { officialJsAssets: historicalOfficial }),
  };
  const bytes = Buffer.from(`${JSON.stringify(config)}\n`);
  fs.writeFileSync(configPath, bytes, { flag: "wx", mode: 0o600 });
  const sha256 = rasterSha256(bytes);
  const binding = RasterComparisonBinding.read(configPath, sha256, inventory);
  for (const role of ["official", "candidate"] as const)
    for (const slug of inventory)
      binding.readPairManifest(
        role,
        slug,
        path.join(input[role].pairDirectory, `${slug}.pair.json`),
      );
  binding.assertUnchanged();
  assertPinnedInputsUnchanged(pins);
  return { path: configPath, sha256, inventory };
}

export function writeHistoricalOfficialRasterComparisonConfig(
  input: RasterComparisonConfigInput & { historicalOfficial: HistoricalOfficialJsAssetInput },
) {
  return writeRasterComparisonConfig(input);
}

export function rasterComparisonInventory(fixturesDir: string): string[] {
  return new FixtureRepository(absolute(fixturesDir))
    .list()
    .filter((fixture) => (fixture.originalFenceSource ?? "").trim() !== "")
    .map((fixture) => fixture.slug);
}

function assertPinnedInputsUnchanged(
  pins: Map<string, ReturnType<typeof physicalFileIdentity>>,
): void {
  for (const [file, pin] of pins)
    if (!sameRasterFileIdentity(physicalFileIdentity(file), pin))
      throw new Error(`Raster builder input changed: ${file}`);
}

function requiredCliValue(
  values: Record<string, string | boolean | undefined>,
  name: string,
): string {
  const value = values[name];
  if (typeof value !== "string" || value.length === 0)
    throw new Error(`Missing required --${name}`);
  return value;
}

export function parseRasterComparisonConfigCli(args: string[]) {
  const { values } = parseArgs({
    args,
    options: {
      "trusted-repository-root": { type: "string" },
      fixtures: { type: "string" },
      config: { type: "string" },
      "official-receipt": { type: "string" },
      "official-receipt-sha256": { type: "string" },
      "official-process-evidence": { type: "string" },
      "official-process-sha256": { type: "string" },
      "official-pair-directory": { type: "string" },
      "candidate-receipt": { type: "string" },
      "candidate-receipt-sha256": { type: "string" },
      "candidate-process-evidence": { type: "string" },
      "candidate-process-sha256": { type: "string" },
      "candidate-pair-directory": { type: "string" },
      "historical-official": { type: "boolean" },
      "layered-official-plan": { type: "string" },
      "layered-official-plan-sha256": { type: "string" },
      "historical-official-mermaid-js": { type: "string" },
      "historical-official-mermaid-zenuml-js": { type: "string" },
    },
    strict: true,
    allowPositionals: false,
  });
  const value = (name: string) => requiredCliValue(values, name);
  const historicalOfficial = values["historical-official"]
    ? {
        mermaidJs: value("historical-official-mermaid-js"),
        mermaidZenumlJs: value("historical-official-mermaid-zenuml-js"),
      }
    : undefined;
  const layeredOfficial = values["layered-official-plan"] !== undefined ||
    values["layered-official-plan-sha256"] !== undefined
    ? readPinnedLayeredOfficialPlan(value("layered-official-plan"), value("layered-official-plan-sha256"))
    : undefined;
  return writeRasterComparisonConfig({
    trustedRepositoryRoot: value("trusted-repository-root"),
    fixturesDir: value("fixtures"),
    configPath: value("config"),
    official: roleCliInput("official", value),
    candidate: roleCliInput("candidate", value),
    ...(historicalOfficial === undefined ? {} : { historicalOfficial }),
    ...(layeredOfficial === undefined ? {} : { layeredOfficial }),
  });
}

function roleCliInput(
  role: RasterRole,
  value: (name: string) => string,
): RasterRoleConfigInput {
  return {
    receiptPath: value(`${role}-receipt`),
    receiptSha256: value(`${role}-receipt-sha256`),
    processEvidencePath: value(`${role}-process-evidence`),
    processEvidenceSha256: value(`${role}-process-sha256`),
    pairDirectory: value(`${role}-pair-directory`),
  };
}


export function runRasterComparisonConfigCli(args: string[]): void {
  try {
    process.stdout.write(`${JSON.stringify(parseRasterComparisonConfigCli(args))}\n`);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
