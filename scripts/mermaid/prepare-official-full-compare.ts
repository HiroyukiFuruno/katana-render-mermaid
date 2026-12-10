import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { writeInitialOfficialRasterSessionConfig } from "./raster-production-session";
import { fileSha256 } from "./mermaid-pair-manifest";
import { rasterComparisonInventory, RasterComparisonBinding } from "./raster-comparison-binding";
import { resolveOfficialRendererAssetInputs } from "./official-renderer-asset-inputs";

type FilePin = { path: string; sha256: string };
type LanguageInputs = {
  fixtures: string;
  officialTemplate: FilePin;
  officialReceipt: FilePin;
  officialProcessEvidence: FilePin;
  officialPairDirectory: string;
};

const root = path.resolve(import.meta.dir, "../..");
const rendererAssets = resolveOfficialRendererAssetInputs([], process.env, root, os.homedir());
const officialRuntime = rendererAssets.mermaidJs;
const zenumlRuntime = rendererAssets.mermaidZenumlJs;

function absolute(value: string, name: string): string {
  const resolved = path.resolve(value);
  if (resolved !== value) throw new Error(`${name} must be an absolute normalized path`);
  return resolved;
}

function requireRegular(filePath: string, name: string): string {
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

function freshDirectory(directory: string): string {
  const resolved = absolute(directory, "output");
  if (fs.realpathSync(path.dirname(resolved)) !== path.dirname(resolved)) {
    throw new Error("output parent must be canonical");
  }
  fs.mkdirSync(resolved, { mode: 0o700 });
  if (fs.realpathSync(resolved) !== resolved) throw new Error("output must be canonical");
  return resolved;
}

function writeExclusive(filePath: string, bytes: string | Buffer): void {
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

function parseArgs(argv: string[]): { output: string; python: string } {
  if (argv.length !== 4 || argv[0] !== "--output" || argv[2] !== "--python") {
    throw new Error(
      "Usage: bun run scripts/mermaid/prepare-official-full-compare.ts --output ABSOLUTE_DIR --python ABSOLUTE_EXECUTABLE",
    );
  }
  return { output: freshDirectory(argv[1]!), python: requireRegular(argv[3]!, "python") };
}

function prepareLanguage(
  language: "en" | "ja",
  output: string,
  python: string,
  bun: string,
): LanguageInputs {
  const fixtures = path.join(root, `tests/fixtures/mermaid/${language}`);
  const languageRoot = path.join(output, language);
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
        endpoint("producer", "producer", path.join(root, "scripts/mermaid/diagram-update.ts")),
        endpoint("playwright", "playwright", path.join(root, "node_modules/playwright/package.json")),
        endpoint("lock", "lock", path.join(root, "bun.lock")),
        endpoint("runtime-mermaid", "runtime", officialRuntime),
        endpoint("runtime-zenuml", "runtime", zenumlRuntime),
        endpoint("font", "font", path.join(root, "scripts/mermaid/diagram_theme.ts")),
        endpoint("config", "config", path.join(root, "package.json")),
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
  run(
    [
      python,
      path.join(root, "scripts/mermaid/produce_raster_process_evidence.py"),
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
    root,
    path.join(languageRoot, "evidence.stdout"),
    path.join(languageRoot, "evidence.stderr"),
  );
  const receipt = path.join(attempt, "raster-production-receipt.json");
  const evidence = path.join(attempt, "raster-process-evidence.json");
  const inventory = rasterComparisonInventory(fixtures);
  const expectedCount = language === "en" ? 59 : 58;
  if (inventory.length !== expectedCount) {
    throw new Error(`${language} official inventory must contain exactly ${expectedCount} fixtures`);
  }
  RasterComparisonBinding.validateOfficialRole(
    root,
    {
      receiptPath: receipt,
      receiptSha256: fileSha256(receipt),
      processEvidencePath: evidence,
      processEvidenceSha256: fileSha256(evidence),
      pairDirectory: pairs,
    },
    inventory,
  );
  return {
    fixtures,
    officialTemplate: pin(config.path, `${language} official template`),
    officialReceipt: pin(receipt, `${language} official receipt`),
    officialProcessEvidence: pin(evidence, `${language} official process evidence`),
    officialPairDirectory: pairs,
  };
}

function main(): void {
  const { output, python } = parseArgs(process.argv.slice(2));
  const bun = Bun.which("bun");
  if (bun === null) throw new Error("bun executable was not found");
  const result = { en: prepareLanguage("en", output, python, bun), ja: prepareLanguage("ja", output, python, bun) };
  writeExclusive(path.join(output, "official-inputs.json"), `${JSON.stringify(result, null, 2)}\n`);
}

if (import.meta.main) main();
