import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { FixtureRepository } from "./diagram_update_fixtures";
import { readPinnedRasterSessionConfig } from "./raster-session-config";
import { RasterProductionSession, type RasterProductionSessionOptions } from "./raster-session-active";
import { rasterSha256, type RasterRole } from "./raster-production-binding";

export interface RasterSessionConfigInput {
  templateConfigPath: string;
  templateConfigSha256: string;
  fixturesDir: string;
  attempt: string;
  outputDir: string;
  configPath: string;
  current?: Pick<RasterProductionSessionOptions, "observerPython" | "endpoints">;
}

export function writeCandidateRasterSessionConfig(input: RasterSessionConfigInput) {
  return writeRasterSessionConfig(input, "candidate");
}

export function writeOfficialRasterSessionConfig(input: RasterSessionConfigInput) {
  return writeRasterSessionConfig(input, "official");
}

export function writeRasterSessionConfig(input: RasterSessionConfigInput, role: RasterRole) {
  if (input.current && role !== "candidate") {
    throw new Error("Only candidate sessions accept current endpoints");
  }
  const template = input.current === undefined
    ? RasterProductionSession.fromPinnedConfig(input.templateConfigPath, input.templateConfigSha256)
    : readPinnedRasterSessionConfig(input.templateConfigPath, input.templateConfigSha256);
  if (template.options.role !== "official") {
    throw new Error("Raster config template must be an externally pinned official session");
  }
  const templateOptions = role === "candidate" && input.current !== undefined
    ? input.current
    : template.options;
  const options = rasterSessionOptions(input, templateOptions, role);
  new RasterProductionSession(options);
  return writeAndVerifyRasterConfig(input.configPath, options);
}

export function rasterSessionOptions(
  input: Pick<RasterSessionConfigInput, "fixturesDir" | "attempt" | "outputDir" | "configPath">,
  template: Pick<RasterProductionSessionOptions, "observerPython" | "endpoints">,
  role: RasterRole,
) {
  const fixturesDir = canonicalDirectory(input.fixturesDir),
    attempt = emptyCanonicalDirectory(input.attempt),
    outputDir = emptyCanonicalDirectory(input.outputDir),
    configPath = newFilePath(input.configPath);
  if (
    inside(attempt, outputDir) ||
    inside(outputDir, attempt) ||
    inside(configPath, attempt) ||
    inside(configPath, outputDir)
  ) {
    throw new Error("Raster config, attempt and output paths must remain separate");
  }
  const inventory = new FixtureRepository(fixturesDir)
    .list()
    .filter((fixture) => (fixture.originalFenceSource ?? "").trim() !== "")
    .map((fixture) => fixture.slug);
  if (inventory.length === 0 || new Set(inventory).size !== inventory.length) {
    throw new Error("Candidate fixture inventory must be nonempty and unique");
  }
  return {
    ...template,
    role,
    attempt,
    outputDir,
    nonce: randomUUID(),
    inventory,
  };
}

export function writeAndVerifyRasterConfig(
  configFile: string,
  options: RasterProductionSession["options"],
) {
  const configPath = newFilePath(configFile);
  const config = {
    schema: "katana-mermaid-raster-producer-input-v1",
    diagnosticOnly: true,
    accepted: false,
    ...options,
  };
  const bytes = Buffer.from(`${JSON.stringify(config)}\n`);
  fs.writeFileSync(configPath, bytes, { flag: "wx", mode: 0o600 });
  const sha256 = rasterSha256(bytes);
  RasterProductionSession.fromPinnedConfig(configPath, sha256);
  return { path: configPath, sha256, inventory: options.inventory, role: options.role };
}

function canonicalDirectory(value: string) {
  if (!path.isAbsolute(value) || path.resolve(value) !== value) {
    throw new Error("Raster config paths must be absolute and normalized");
  }
  const real = fs.realpathSync(value),
    stat = fs.lstatSync(value);
  if (!stat.isDirectory() || stat.isSymbolicLink() || real !== value) {
    throw new Error("Raster config path must be a canonical directory");
  }
  return real;
}

function emptyCanonicalDirectory(value: string) {
  const directory = canonicalDirectory(value);
  if (fs.readdirSync(directory).length !== 0) {
    throw new Error("Raster attempt/output directories must be fresh and empty");
  }
  return directory;
}

export function newFilePath(value: string) {
  if (!path.isAbsolute(value) || path.resolve(value) !== value) {
    throw new Error("Raster config output path must be absolute and normalized");
  }
  const parent = path.dirname(value);
  if (fs.realpathSync(parent) !== parent || fs.existsSync(value)) {
    throw new Error("Raster config output must be a new file in a canonical directory");
  }
  return value;
}

function inside(filePath: string, directory: string) {
  const relative = path.relative(directory, filePath);
  return (
    relative === "" ||
    (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative))
  );
}
