import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { writeInitialOfficialRasterSessionConfig } from "./raster-production-session";
import { fileSha256 } from "./mermaid-pair-manifest";
import { rasterComparisonInventory, RasterComparisonBinding } from "./raster-comparison-binding";
import { resolveOfficialRendererAssetInputs } from "./official-renderer-asset-inputs";

type FilePin = { path: string; sha256: string };
export type LanguageInputs = {
  fixtures: string;
  officialTemplate: FilePin;
  officialReceipt: FilePin;
  officialProcessEvidence: FilePin;
  officialPairDirectory: string;
};

export const officialProducerRepositoryRoot = path.resolve(import.meta.dir, "../..");
export function officialProducerAssets() {
  return resolveOfficialRendererAssetInputs([], process.env, officialProducerRepositoryRoot, os.homedir());
}

function absolute(value: string, name: string): string {
  const resolved = path.resolve(value);
  if (resolved !== value) throw new Error(`${name} must be an absolute normalized path`);
  return resolved;
}

export function requireRegular(filePath: string, name: string): string {
  const resolved = absolute(filePath, name);
  const stat = fs.lstatSync(resolved);
  if (!stat.isFile() || stat.isSymbolicLink() || fs.realpathSync(resolved) !== resolved) {
    throw new Error(`${name} must be a canonical regular file`);
  }
  return resolved;
}

function pin(filePath: string, name: string): FilePin {
  const resolved = requireRegular(filePath, name);
  return { path: resolved, sha256: fileSha256(resolved) };
}

export function writeExclusive(filePath: string, bytes: string | Buffer): void {
  fs.writeFileSync(filePath, bytes, { flag: "wx", mode: 0o600 });
}

function run(argv: string[], cwd: string, stdoutPath: string, stderrPath: string): void {
  const result = spawnSync(argv[0], argv.slice(1), {
    cwd,
    encoding: "buffer",
    stdio: ["ignore", "pipe", "pipe"],
  });
  writeExclusive(stdoutPath, result.stdout ?? Buffer.alloc(0));
  writeExclusive(stderrPath, result.stderr ?? Buffer.alloc(0));
  if (result.error !== undefined) throw result.error;
  if (result.status !== 0) throw new Error(`official producer exited with status ${result.status}`);
}

export function produceOfficialReferenceBatch(
  fixtures: string,
  languageRoot: string,
  python: string,
  bun: string,
  expectedInventory: string[],
  assertFixturesUnchanged: () => void,
): LanguageInputs {
  const { mermaidJs: officialRuntime, mermaidZenumlJs: zenumlRuntime } = officialProducerAssets();
  const attempt = path.join(languageRoot, "attempt");
  const pairs = path.join(languageRoot, "official-pairs");
  fs.mkdirSync(languageRoot, { recursive: true, mode: 0o700 });
  fs.mkdirSync(attempt, { recursive: true, mode: 0o700 });
  fs.mkdirSync(pairs, { recursive: true, mode: 0o700 });

  const seedPath = path.join(languageRoot, "seed-options.json");
  const sessionConfig = path.join(languageRoot, "official-session.json");
  const endpoint = (name: string, kind: string, endpointPath: string) => ({
    name,
    kind,
    version: "owner-pinned-input",
    path: requireRegular(endpointPath, `${name} endpoint`),
  });
  writeExclusive(
    seedPath,
    `${JSON.stringify({
      schema: "katana-mermaid-raster-session-seed-v1",
      observerPython: python,
      endpoints: [
        endpoint("producer", "producer", path.join(officialProducerRepositoryRoot, "scripts/mermaid/diagram-update.ts")),
        endpoint("playwright", "playwright", path.join(officialProducerRepositoryRoot, "node_modules/playwright/package.json")),
        endpoint("lock", "lock", path.join(officialProducerRepositoryRoot, "bun.lock")),
        endpoint("runtime-mermaid", "runtime", officialRuntime),
        endpoint("runtime-zenuml", "runtime", zenumlRuntime),
        endpoint("font", "font", path.join(officialProducerRepositoryRoot, "scripts/mermaid/diagram_theme.ts")),
        endpoint("config", "config", path.join(officialProducerRepositoryRoot, "package.json")),
      ],
    })}\n`,
  );

  const config = writeInitialOfficialRasterSessionConfig({
    seedOptionsPath: seedPath,
    fixturesDir: fixtures,
    attempt,
    outputDir: pairs,
    configPath: sessionConfig,
  });
  const bunPath = requireRegular(fs.realpathSync(bun), "bun");
  assertFixturesUnchanged();
  run(
    [
      python,
      path.join(officialProducerRepositoryRoot, "scripts/mermaid/produce_raster_process_evidence.py"),
      "--config",
      config.path,
      "--config-sha256",
      config.sha256,
      "--role",
      "official",
      "--bun",
      bunPath,
      "--fixtures",
      fixtures,
      "--input",
      fixtures,
      "--output",
      pairs,
      "--fixture-glob",
      "*.md",
      "--mermaid-js",
      officialRuntime,
      "--mermaid-zenuml-js",
      zenumlRuntime,
    ],
    officialProducerRepositoryRoot,
    path.join(languageRoot, "evidence.stdout"),
    path.join(languageRoot, "evidence.stderr"),
  );
  const receipt = path.join(attempt, "raster-production-receipt.json");
  const evidence = path.join(attempt, "raster-process-evidence.json");
  const inventory = rasterComparisonInventory(fixtures);
  assertFixturesUnchanged();
  if (JSON.stringify(inventory) !== JSON.stringify(expectedInventory)) {
    throw new Error("Observed official inventory differs from the planned fixtures");
  }
  RasterComparisonBinding.validateOfficialRole(
    officialProducerRepositoryRoot,
    {
      receiptPath: receipt,
      receiptSha256: fileSha256(receipt),
      processEvidencePath: evidence,
      processEvidenceSha256: fileSha256(evidence),
      pairDirectory: pairs,
    },
    inventory,
  );
  assertFixturesUnchanged();
  return {
    fixtures,
    officialTemplate: pin(config.path, `official template`),
    officialReceipt: pin(receipt, `official receipt`),
    officialProcessEvidence: pin(evidence, `official process evidence`),
    officialPairDirectory: pairs,
  };
}
