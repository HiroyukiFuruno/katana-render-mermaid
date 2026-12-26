import { expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { parseRasterComparisonConfigCli, RasterComparisonBinding, writeRasterComparisonConfig } from "./raster-comparison-binding";
import type { JsonInput, JsonObject } from "./raster-json-input";
import { physicalFileIdentity } from "./raster-comparison-binding";
import { rasterSha256 } from "./raster-production-binding";
import { comparisonBuilderCliArgs, comparisonBuilderFixture } from "./raster_comparison_test_builder_support";
import { fixture, hash } from "./raster_comparison_test_support";

test("external caller pin permits only synthetic role bindings, without acceptance promotion", () => {
  const f = fixture();
  const binding = RasterComparisonBinding.read(f.configPath, f.originalExpectedSha, ["unit"]);
  binding.verifyRole("official", [f.pair("official")]);
  binding.verifyRole("candidate", [f.pair("candidate")]);
  binding.assertUnchanged();
  expect(f.trustedConfig.accepted).toBe(false);
});
test("comparison config builder binds both roles to lifecycle and browser proof", () => {
  const prepared = comparisonBuilderFixture();
  const result = writeRasterComparisonConfig(prepared.input);
  expect(result.inventory).toEqual(["unit"]);
  expect(result.sha256).toBe(rasterSha256(fs.readFileSync(result.path)));
  expect(() => RasterComparisonBinding.read(result.path, result.sha256, ["unit"])).not.toThrow();
});
test("comparison config builder CLI writes the same pinned config as the managed API", () => {
  const prepared = comparisonBuilderFixture();
  prepared.input.configPath = path.join(prepared.f.directory, "comparison-cli-config.json");
  const result = parseRasterComparisonConfigCli(comparisonBuilderCliArgs(prepared.input));
  expect(result.path).toBe(prepared.input.configPath);
  expect(result.inventory).toEqual(["unit"]);
  expect(result.sha256).toBe(rasterSha256(fs.readFileSync(result.path)));
});
test("comparison config builder CLI rejects missing required values and unknown options", () => {
  const missing = comparisonBuilderFixture();
  missing.input.configPath = path.join(missing.f.directory, "comparison-cli-missing.json");
  expect(() =>
    parseRasterComparisonConfigCli(comparisonBuilderCliArgs(missing.input).slice(0, -2)),
  ).toThrow();
  expect(fs.existsSync(missing.input.configPath)).toBe(false);

  const unknown = comparisonBuilderFixture();
  unknown.input.configPath = path.join(unknown.f.directory, "comparison-cli-unknown.json");
  expect(() =>
    parseRasterComparisonConfigCli([
      ...comparisonBuilderCliArgs(unknown.input),
      "--unknown-option",
      "value",
    ]),
  ).toThrow();
  expect(fs.existsSync(unknown.input.configPath)).toBe(false);
});
test.each([
  [
    "owner exit",
    (proof: JsonObject) =>
      (proof.ownerObservation = { path: "", sha256: hash("missing"), size: 0 }),
  ],
  [
    "lifecycle closure",
    (proof: JsonObject) => (proof.lifecycle = { path: "", sha256: hash("missing"), size: 0 }),
  ],
  [
    "browser observation reuse",
    (proof: JsonObject) => {
      const observations = proof.browserObservations as JsonInput[];
      proof.browserObservations = [observations[0], observations[0]];
    },
  ],
  ["collector-only proof", (proof: JsonObject) => delete proof.ownerObservation],
] as const)("comparison config builder rejects %s", (_name, mutate) => {
  const prepared = comparisonBuilderFixture(),
    proofPath = prepared.processEvidence.official.path,
    proof = JSON.parse(fs.readFileSync(proofPath, "utf8")) as JsonObject;
  mutate(proof);
  fs.writeFileSync(proofPath, JSON.stringify(proof));
  expect(() => writeRasterComparisonConfig(prepared.input)).toThrow();
});
test.each([
  [
    "owner exit",
    (owner: JsonObject, _lifecycle: JsonObject, _process: JsonObject): void => {
      owner.actualExit = 1;
    },
  ],
  [
    "owner timestamp",
    (owner: JsonObject, _lifecycle: JsonObject, _process: JsonObject): void => {
      owner.endedNs = "99999999999";
    },
  ],
  [
    "lifecycle raw fd closure",
    (_owner: JsonObject, lifecycle: JsonObject, _process: JsonObject): void => {
      lifecycle.rawFdsClosed = false;
    },
  ],
  [
    "producer start identity",
    (_owner: JsonObject, _lifecycle: JsonObject, process: JsonObject): void => {
      process.producerStartIdentity = "101.000001";
    },
  ],
  [
    "browser argv",
    (_owner: JsonObject, _lifecycle: JsonObject, process: JsonObject): void => {
      process.argv = ["/wrong/browser"];
    },
  ],
] as const)("comparison config builder rejects proof %s", (_name, mutate) => {
  const prepared = comparisonBuilderFixture(),
    proofPath = prepared.processEvidence.official.path,
    proof = JSON.parse(fs.readFileSync(proofPath, "utf8")) as JsonObject,
    ownerPin = proof.ownerObservation as JsonObject,
    lifecyclePin = proof.lifecycle as JsonObject,
    process = proof.browserProcess as JsonObject,
    owner = JSON.parse(fs.readFileSync(String(ownerPin.path), "utf8")) as JsonObject,
    lifecycle = JSON.parse(fs.readFileSync(String(lifecyclePin.path), "utf8")) as JsonObject;
  mutate(owner, lifecycle, process);
  fs.writeFileSync(String(ownerPin.path), JSON.stringify(owner));
  fs.writeFileSync(String(lifecyclePin.path), JSON.stringify(lifecycle));
  const repin = (filePath: string) => {
    const identity = physicalFileIdentity(filePath);
    return { path: identity.path, sha256: identity.sha256, size: identity.size };
  };
  proof.ownerObservation = repin(String(ownerPin.path));
  proof.lifecycle = repin(String(lifecyclePin.path));
  fs.writeFileSync(proofPath, JSON.stringify(proof));
  prepared.input.official.processEvidenceSha256 = rasterSha256(fs.readFileSync(proofPath));
  expect(() => writeRasterComparisonConfig(prepared.input)).toThrow();
});
