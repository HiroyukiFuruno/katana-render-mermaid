import { expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import type { JsonObject } from "./raster-json-input";
import { rasterSha256 } from "./raster-production-binding";
import {
  RasterProductionSession,
  writeCandidateRasterSessionConfig,
  writeOfficialRasterSessionConfig,
} from "./raster-production-session";
import { processSample, sessionFixture } from "./raster_observation_test_support";

test("session refuses to issue a receipt without actual browser observation", () => {
  const f = sessionFixture(),
    session = new RasterProductionSession(f.options);
  session.markBrowserClosed();
  expect(() => session.finish()).toThrow("actual browser/capture closure");
  expect(fs.existsSync(path.join(f.outputDir, "raster-production-receipt.json"))).toBe(false);
});
test("source input consumption and runtime physical changes fail closed", () => {
  const f = sessionFixture(),
    session = new RasterProductionSession(f.options),
    file = path.join(f.directory, "input.md");
  fs.writeFileSync(file, "raw input");
  session.pinInput(file, Buffer.from("raw input"));
  expect(() => session.pinInput(file, Buffer.from("normalized input"))).toThrow("Consumed");
  fs.writeFileSync(file, "changed input");
  expect(() => session.pinInput(file, Buffer.from("changed input"))).toThrow("changed");
});
test("producer input config requires an external pin and rejects static browser identity", () => {
  const f = sessionFixture(),
    originalSha = f.save();
  expect(() => RasterProductionSession.fromPinnedConfig(f.configPath, originalSha)).not.toThrow();
  f.config.nonce = "replayed";
  f.save();
  expect(() => RasterProductionSession.fromPinnedConfig(f.configPath, originalSha)).toThrow(
    "config SHA",
  );
  const injected: JsonObject = f.config;
  injected.browserProcess = processSample();
  expect(() => RasterProductionSession.fromPinnedConfig(f.configPath, f.save())).toThrow("fields");
});

test("candidate session config reuses pinned official endpoints and derives exact fixture inventory", () => {
  const f = sessionFixture(),
    fixturesDir = path.join(f.directory, "fixtures"),
    attempt = path.join(f.directory, "candidate-attempt"),
    outputDir = path.join(f.directory, "candidate-output"),
    configPath = path.join(f.directory, "candidate-session.json");
  fs.mkdirSync(fixturesDir);
  fs.writeFileSync(path.join(fixturesDir, "zeta.md"), "# Zeta\n\n```mermaid\nclassDiagram\n```\n");
  fs.writeFileSync(
    path.join(fixturesDir, "alpha.md"),
    "# Alpha\n\n```mermaid\nclassDiagram\n```\n",
  );
  fs.mkdirSync(attempt);
  fs.mkdirSync(outputDir);
  const result = writeCandidateRasterSessionConfig({
    templateConfigPath: f.configPath,
    templateConfigSha256: f.save(),
    fixturesDir,
    attempt,
    outputDir,
    configPath,
  });
  const bytes = fs.readFileSync(configPath),
    config = JSON.parse(bytes.toString("utf8")) as JsonObject;
  expect(result.sha256).toBe(rasterSha256(bytes));
  expect(result.role).toBe("candidate");
  expect(result.inventory).toEqual(["alpha", "zeta"]);
  expect(config).toMatchObject({
    schema: "katana-mermaid-raster-producer-input-v1",
    diagnosticOnly: true,
    accepted: false,
    role: "candidate",
    attempt,
    outputDir,
    inventory: ["alpha", "zeta"],
    endpoints: f.options.endpoints,
  });
  expect(config.nonce).toEqual(expect.any(String));
  expect(Object.keys(config).sort()).toEqual(
    [
      "schema",
      "diagnosticOnly",
      "accepted",
      "role",
      "attempt",
      "nonce",
      "inventory",
      "outputDir",
      "observerPython",
      "endpoints",
    ].sort(),
  );
  expect(() => RasterProductionSession.fromPinnedConfig(configPath, result.sha256)).not.toThrow();
});

test("official session config shares pinned template validation and emits fresh exact inputs", () => {
  const f = sessionFixture(),
    fixturesDir = path.join(f.directory, "official-fixtures"),
    attempt = path.join(f.directory, "official-attempt"),
    outputDir = path.join(f.directory, "official-output"),
    configPath = path.join(f.directory, "official-session.json");
  fs.mkdirSync(fixturesDir);
  fs.writeFileSync(path.join(fixturesDir, "zeta.md"), "# Zeta\n\n```mermaid\nclassDiagram\n```\n");
  fs.writeFileSync(
    path.join(fixturesDir, "alpha.md"),
    "# Alpha\n\n```mermaid\nclassDiagram\n```\n",
  );
  fs.mkdirSync(attempt);
  fs.mkdirSync(outputDir);
  const result = writeOfficialRasterSessionConfig({
    templateConfigPath: f.configPath,
    templateConfigSha256: f.save(),
    fixturesDir,
    attempt,
    outputDir,
    configPath,
  });
  const bytes = fs.readFileSync(configPath),
    config = JSON.parse(bytes.toString("utf8")) as JsonObject;
  expect(result.role).toBe("official");
  expect(result.inventory).toEqual(["alpha", "zeta"]);
  expect(config).toMatchObject({
    schema: "katana-mermaid-raster-producer-input-v1",
    diagnosticOnly: true,
    accepted: false,
    role: "official",
    attempt,
    outputDir,
    inventory: ["alpha", "zeta"],
    endpoints: f.options.endpoints,
  });
  expect(config.nonce).not.toBe(f.options.nonce);
  expect(fs.statSync(configPath).mode & 0o777).toBe(0o600);
  expect(() => RasterProductionSession.fromPinnedConfig(configPath, result.sha256)).not.toThrow();

  const cliAttempt = path.join(f.directory, "cli-candidate-attempt"),
    cliOutput = path.join(f.directory, "cli-candidate-output"),
    cliConfigPath = path.join(f.directory, "cli-candidate-session.json");
  fs.mkdirSync(cliAttempt);
  fs.mkdirSync(cliOutput);
  const cliResult = Bun.spawnSync([
    "bun",
    path.join(import.meta.dir, "raster-production-session.ts"),
    "--template",
    f.configPath,
    "--template-sha256",
    f.save(),
    "--fixtures",
    fixturesDir,
    "--attempt",
    cliAttempt,
    "--output",
    cliOutput,
    "--config",
    cliConfigPath,
  ]);
  expect(cliResult.exitCode).toBe(0);
  expect(JSON.parse(fs.readFileSync(cliConfigPath, "utf8"))).toMatchObject({
    role: "candidate",
    inventory: ["alpha", "zeta"],
    attempt: cliAttempt,
    outputDir: cliOutput,
  });

  const officialCliAttempt = path.join(f.directory, "cli-official-attempt"),
    officialCliOutput = path.join(f.directory, "cli-official-output"),
    officialCliConfigPath = path.join(f.directory, "cli-official-session.json");
  fs.mkdirSync(officialCliAttempt);
  fs.mkdirSync(officialCliOutput);
  const officialCliResult = Bun.spawnSync([
    "bun",
    path.join(import.meta.dir, "raster-production-session.ts"),
    "--template",
    f.configPath,
    "--template-sha256",
    f.save(),
    "--fixtures",
    fixturesDir,
    "--attempt",
    officialCliAttempt,
    "--output",
    officialCliOutput,
    "--config",
    officialCliConfigPath,
    "--role",
    "official",
  ]);
  expect(officialCliResult.exitCode).toBe(0);
  expect(JSON.parse(fs.readFileSync(officialCliConfigPath, "utf8"))).toMatchObject({
    role: "official",
    inventory: ["alpha", "zeta"],
    attempt: officialCliAttempt,
    outputDir: officialCliOutput,
  });
});
