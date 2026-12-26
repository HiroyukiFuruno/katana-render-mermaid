import { expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import type { JsonObject } from "./raster-json-input";
import { rasterSha256 } from "./raster-production-binding";
import { RasterProductionSession, writeInitialOfficialRasterSessionConfig } from "./raster-production-session";
import { officialSeedFixture, runOfficialSeedCli } from "./raster_observation_test_seed_support";
import { sessionFixture } from "./raster_observation_test_support";

test("initial official session CLI seeds strict config without a prior template", () => {
  const f = sessionFixture(),
    input = officialSeedFixture(f),
    result = runOfficialSeedCli(input);
  expect(result.exitCode).toBe(0);
  const written = JSON.parse(result.stdout.toString("utf8")) as JsonObject,
    bytes = fs.readFileSync(input.configPath),
    config = JSON.parse(bytes.toString("utf8")) as JsonObject;
  expect(written).toMatchObject({
    path: input.configPath,
    role: "official",
    inventory: ["alpha", "zeta"],
  });
  expect(config).toMatchObject({
    schema: "katana-mermaid-raster-producer-input-v1",
    diagnosticOnly: true,
    accepted: false,
    role: "official",
    attempt: input.attempt,
    outputDir: input.outputDir,
    inventory: ["alpha", "zeta"],
  });
  expect(config.nonce).toEqual(expect.any(String));
  expect(config.endpoints).toContainEqual({
    name: "official-session-seed-options",
    kind: "config",
    version: "katana-mermaid-raster-session-seed-v1",
    path: input.seedOptionsPath,
  });
  expect(fs.statSync(input.configPath).mode & 0o777).toBe(0o600);
  expect(written.sha256).toBe(rasterSha256(bytes));
  expect(() =>
    RasterProductionSession.fromPinnedConfig(input.configPath, written.sha256 as string),
  ).not.toThrow();

  const retryAttempt = path.join(input.directory, "retry-attempt"),
    retryOutput = path.join(input.directory, "retry-output");
  fs.mkdirSync(retryAttempt);
  fs.mkdirSync(retryOutput);
  const overwrite = runOfficialSeedCli({
    ...input,
    attempt: retryAttempt,
    outputDir: retryOutput,
  });
  expect(overwrite.exitCode).toBe(1);
  expect(overwrite.stderr.toString()).toContain("new file");
  expect(fs.readFileSync(input.configPath)).toEqual(bytes);
});

test("initial official session excludes empty Mermaid fences from its inventory", () => {
  const f = sessionFixture(),
    input = officialSeedFixture(f);
  fs.writeFileSync(path.join(input.fixturesDir, "empty.md"), "# empty\n\n```mermaid\n \n\t\n```\n");
  const result = runOfficialSeedCli(input);
  expect(result.exitCode).toBe(0);
  const config = JSON.parse(fs.readFileSync(input.configPath, "utf8")) as JsonObject;
  expect(config.inventory).toEqual(["alpha", "zeta"]);
});

test("official seed API derives tool options only from its pinned seed file", () => {
  const f = sessionFixture(),
    input = officialSeedFixture(f),
    configPath = path.join(input.directory, "direct-api-session.json"),
    result = writeInitialOfficialRasterSessionConfig(
      Object.assign({}, input, {
        configPath,
        observerPython: path.join(input.directory, "unbound-python"),
        endpoints: [],
      }),
    ),
    session = RasterProductionSession.fromPinnedConfig(configPath, result.sha256);
  expect(session.options.observerPython).toBe(f.options.observerPython);
  expect(session.options.endpoints).toEqual([
    ...f.options.endpoints.filter((row) => row.kind !== "config"),
    {
      name: "official-session-seed-options",
      kind: "config",
      version: "katana-mermaid-raster-session-seed-v1",
      path: input.seedOptionsPath,
    },
  ]);
});

test("initial official session seed rejects role injection and incomplete or changed endpoints", () => {
  const f = sessionFixture(),
    wrongRole = officialSeedFixture(f),
    roleResult = runOfficialSeedCli(wrongRole, ["--role", "candidate"]);
  expect(roleResult.exitCode).toBe(1);
  expect(roleResult.stderr.toString()).toContain("supported named values");

  const missingEndpoint = officialSeedFixture(f),
    manifest = JSON.parse(fs.readFileSync(missingEndpoint.seedOptionsPath, "utf8")) as JsonObject;
  manifest.endpoints = (manifest.endpoints as JsonObject[]).filter((row) => row.kind !== "font");
  fs.writeFileSync(missingEndpoint.seedOptionsPath, JSON.stringify(manifest));
  const missingResult = runOfficialSeedCli(missingEndpoint);
  expect(missingResult.exitCode).toBe(1);
  expect(missingResult.stderr.toString()).toContain("physical tool endpoints are incomplete");
  expect(fs.existsSync(missingEndpoint.configPath)).toBe(false);

  const changedEndpoint = officialSeedFixture(f),
    changedManifest = JSON.parse(
      fs.readFileSync(changedEndpoint.seedOptionsPath, "utf8"),
    ) as JsonObject,
    runtimeRow = (changedManifest.endpoints as JsonObject[]).find((row) => row.kind === "runtime");
  if (runtimeRow === undefined || typeof runtimeRow.path !== "string") {
    throw new Error("Synthetic runtime endpoint missing");
  }
  const movedRuntimePath = `${runtimeRow.path}.moved`;
  fs.renameSync(runtimeRow.path, movedRuntimePath);
  fs.symlinkSync(movedRuntimePath, runtimeRow.path);
  const changedResult = runOfficialSeedCli(changedEndpoint);
  expect(changedResult.exitCode).toBe(1);
  expect(changedResult.stderr.toString()).toContain("regular file");
  expect(fs.existsSync(changedEndpoint.configPath)).toBe(false);
});

test("initial official session seed rejects empty inventories and unknown manifest fields", () => {
  const f = sessionFixture(),
    emptyInventory = officialSeedFixture(f, []),
    emptyResult = runOfficialSeedCli(emptyInventory);
  expect(emptyResult.exitCode).toBe(1);
  expect(emptyResult.stderr.toString()).toContain("Candidate fixture inventory must be nonempty");
  expect(fs.existsSync(emptyInventory.configPath)).toBe(false);

  const unknownField = officialSeedFixture(f),
    manifest = JSON.parse(fs.readFileSync(unknownField.seedOptionsPath, "utf8")) as JsonObject;
  manifest.role = "candidate";
  fs.writeFileSync(unknownField.seedOptionsPath, JSON.stringify(manifest));
  const unknownResult = runOfficialSeedCli(unknownField);
  expect(unknownResult.exitCode).toBe(1);
  expect(unknownResult.stderr.toString()).toContain("Unexpected raster producer config fields");
  expect(fs.existsSync(unknownField.configPath)).toBe(false);
});

test("raster config CLI rejects unsupported and duplicate options before reading inputs", () => {
  const script = path.join(import.meta.dir, "raster-production-session.ts"),
    base = [
      "--template",
      "missing",
      "--template-sha256",
      "missing",
      "--fixtures",
      "missing",
      "--attempt",
      "missing",
      "--output",
      "missing",
      "--config",
      "missing",
    ],
    unsupported = Bun.spawnSync(["bun", script, ...base, "--unknown", "value"]),
    unsupportedRole = Bun.spawnSync(["bun", script, ...base, "--role", "other"]),
    duplicate = Bun.spawnSync([
      "bun",
      script,
      ...base,
      "--role",
      "official",
      "--role",
      "candidate",
    ]);
  expect(unsupported.exitCode).toBe(1);
  expect(unsupported.stderr.toString()).toContain("supported named values");
  expect(unsupportedRole.exitCode).toBe(1);
  expect(unsupportedRole.stderr.toString()).toContain("role must be official or candidate");
  expect(duplicate.exitCode).toBe(1);
  expect(duplicate.stderr.toString()).toContain("Duplicate --role");
});
