import { expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { RasterComparisonBinding } from "./raster-comparison-binding";
import { physicalFileIdentity } from "./raster-comparison-binding";
import { rasterSha256 } from "./raster-production-binding";
import { comparisonBuilderFixture } from "./raster_comparison_test_builder_support";
import { fixture, hash, png } from "./raster_comparison_test_support";

test("config mutation cannot refresh its own externally supplied SHA", () => {
  const f = fixture();
  f.trustedConfig.roles.official.nonce = "replay";
  f.save();
  expect(() => RasterComparisonBinding.read(f.configPath, f.originalExpectedSha, ["unit"])).toThrow(
    "config SHA mismatch",
  );
});
test("receipt replacement is rejected even while the external config stays fixed", () => {
  const f = fixture();
  fs.appendFileSync(f.trustedConfig.roles.official.receiptPath, " ");
  expect(() => RasterComparisonBinding.read(f.configPath, f.originalExpectedSha, ["unit"])).toThrow(
    "receipt SHA mismatch",
  );
});
test("white PNG plus refreshed manifest cannot match original pinned output", () => {
  const f = fixture();
  const binding = RasterComparisonBinding.read(f.configPath, f.originalExpectedSha, ["unit"]);
  const changedPng = Buffer.from("white replacement"),
    original = f.pair("official");
  expect(() =>
    binding.verifyRole("official", [
      {
        ...original,
        png: changedPng,
        publishedPng: changedPng,
        manifest: { ...original.manifest, pngSha256: rasterSha256(changedPng) },
      },
    ]),
  ).toThrow("PNG differs");
});
test("missing real-process fields fail closed even under a new synthetic unit pin", () => {
  const f = fixture();
  const config: Partial<typeof f.trustedConfig.roles.official> = f.trustedConfig.roles.official;
  delete config.browserProcess;
  const expected = f.save();
  expect(() => RasterComparisonBinding.read(f.configPath, expected, ["unit"])).toThrow();
});
test("external browser ancestry and executable closure are mandatory", () => {
  for (const change of ["ancestry", "executable", "cleanup"] as const) {
    const f = fixture(),
      closure = f.trustedConfig.roles.official.browserProcess;
    if (change === "ancestry") {
      const parent = closure.parentChain[0];
      if (parent === undefined) throw new Error("Missing synthetic browser parent");
      parent.startIdentity = "unrelated";
    }
    if (change === "executable") closure.argv[0] = "/wrong/browser";
    if (change === "cleanup") closure.groupGone = false;
    expect(() => RasterComparisonBinding.read(f.configPath, f.save(), ["unit"])).toThrow();
  }
});
test("external inventory and capture observations cannot be silently taken from sidecar", () => {
  const f = fixture();
  const capture = f.trustedConfig.roles.official.observedCaptures[0];
  if (capture === undefined) throw new Error("Missing synthetic capture observation");
  capture.loadedSvgSha256 = hash("different input");
  expect(() => RasterComparisonBinding.read(f.configPath, f.save(), ["unit"])).toThrow(
    "capture observations differ",
  );
  const clean = fixture();
  expect(() =>
    RasterComparisonBinding.read(clean.configPath, clean.originalExpectedSha, ["extra", "unit"]),
  ).toThrow("inventory differs");
});
test("physical browser endpoint changed after capture is rejected", () => {
  const f = fixture();
  fs.appendFileSync(f.trustedConfig.roles.official.browserProcess.executable.path, "changed");
  expect(() => RasterComparisonBinding.read(f.configPath, f.originalExpectedSha, ["unit"])).toThrow(
    "physical endpoint differs",
  );
});
test("official-only adapter rejects stale physical endpoints before candidate binding", () => {
  const f = comparisonBuilderFixture();
  const lock = f.f.trustedConfig.roles.official.observedEndpoints.find(
    (endpoint) => endpoint.kind === "lock",
  );
  if (lock === undefined) throw new Error("Missing synthetic lock endpoint");
  fs.appendFileSync(lock.end.path, "changed");
  expect(() =>
    RasterComparisonBinding.validateOfficialRole(f.input.trustedRepositoryRoot, f.input.official, [
      "unit",
    ]),
  ).toThrow("physical endpoint differs");
});
test("official-only adapter accepts the complete role and pair inventory", () => {
  const f = comparisonBuilderFixture();
  expect(() =>
    RasterComparisonBinding.validateOfficialRole(f.input.trustedRepositoryRoot, f.input.official, [
      "unit",
    ]),
  ).not.toThrow();
});
test("official-only adapter rejects a tampered official pair artifact before candidate binding", () => {
  const f = comparisonBuilderFixture();
  fs.unlinkSync(path.join(f.input.official.pairDirectory, "unit.pair.json"));
  expect(() =>
    RasterComparisonBinding.validateOfficialRole(f.input.trustedRepositoryRoot, f.input.official, [
      "unit",
    ]),
  ).toThrow();
});
test("official-only adapter rejects a tampered official loaded SVG digest before candidate binding", () => {
  const f = comparisonBuilderFixture();
  const receiptPath = f.input.official.receiptPath;
  const receipt = JSON.parse(fs.readFileSync(receiptPath, "utf8")) as {
    rows: Array<{ loadedSvgSha256: string }>;
  };
  const row = receipt.rows[0];
  if (row === undefined) throw new Error("Missing synthetic official SVG row");
  row.loadedSvgSha256 = "f".repeat(64);
  fs.writeFileSync(receiptPath, JSON.stringify(receipt));
  expect(() =>
    RasterComparisonBinding.validateOfficialRole(f.input.trustedRepositoryRoot, f.input.official, [
      "unit",
    ]),
  ).toThrow();
});
test("comparison input drift is rejected after initial read", () => {
  const f = fixture(),
    binding = RasterComparisonBinding.read(f.configPath, f.originalExpectedSha, ["unit"]);
  const input = path.join(f.directory, "published.png");
  fs.writeFileSync(input, png);
  binding.readObservedFile(input);
  fs.writeFileSync(input, "replacement");
  expect(() => binding.assertUnchanged()).toThrow("endpoint drift");
});
test("comparison config leaf inode replacement rejects unchanged bytes SHA size and mode", () => {
  const f = fixture(),
    binding = RasterComparisonBinding.read(f.configPath, f.originalExpectedSha, ["unit"]);
  const before = physicalFileIdentity(f.configPath),
    bytes = fs.readFileSync(f.configPath),
    replacement = `${f.configPath}.replacement`;
  fs.writeFileSync(replacement, bytes, { flag: "wx", mode: before.mode });
  fs.chmodSync(replacement, before.mode);
  fs.renameSync(replacement, f.configPath);
  const after = physicalFileIdentity(f.configPath);
  expect(fs.readFileSync(f.configPath)).toEqual(bytes);
  expect({ ...after, ino: before.ino }).toEqual(before);
  expect(after.ino).not.toBe(before.ino);
  expect(() => binding.readObservedFile(f.configPath)).toThrow("input changed");
  expect(() => binding.assertUnchanged()).toThrow("endpoint drift");
});
test("symlink and directory inputs cannot stand in for pinned regular files", () => {
  const f = fixture(),
    symlink = path.join(f.directory, "symlink");
  fs.symlinkSync(f.configPath, symlink);
  expect(() => physicalFileIdentity(symlink)).toThrow("regular file");
  expect(() => physicalFileIdentity(f.directory)).toThrow("regular file");
});
