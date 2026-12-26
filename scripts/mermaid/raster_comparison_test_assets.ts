import { expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { prepareNestedRuntimeAsset } from "./raster_binding_test_fixtures";
import { RasterComparisonBinding, physicalFileIdentity } from "./raster-comparison-binding";
import { fixture, fixtureRoot } from "./raster_comparison_test_support";

test("trusted repository root cannot be a symlink alias even under an explicitly supplied synthetic pin", () => {
  const f = fixture(),
    alias = path.join(f.directory, "root-alias");
  fs.symlinkSync(f.directory, alias);
  f.trustedConfig.trustedRepositoryRoot = alias;
  expect(() => RasterComparisonBinding.read(f.configPath, f.save(), ["unit"])).toThrow(
    "canonical directory",
  );
});

test("preserves the exact macOS font inode when ArialHB is available", () => {
  const fontPath = "/System/Library/Fonts/ArialHB.ttc";
  if (!fs.existsSync(fontPath)) return;
  const identity = physicalFileIdentity(fontPath);
  const exact = fs.statSync(fontPath, { bigint: true });
  expect(identity.dev).toBe(exact.dev.toString());
  expect(identity.ino).toBe(exact.ino.toString());
});

// 独立IR-R4-P1-01のpath解決→祖先symlink差替→actual読取を、実FSだけで再現する。
test("resolved relative asset cannot rebaseline an outside target through an ancestor swap", () => {
  const f = fixture(),
    nested = path.join(f.directory, "scripts"),
    outside = fs.mkdtempSync(path.join(fixtureRoot as string, "outside-"));
  fs.mkdirSync(nested);
  fs.writeFileSync(path.join(nested, "runtime.js"), "same bytes");
  fs.writeFileSync(path.join(outside, "runtime.js"), "same bytes");
  const binding = RasterComparisonBinding.read(f.configPath, f.originalExpectedSha, ["unit"]);
  const resolved = binding.resolveRuntimeAsset("scripts/runtime.js");
  fs.renameSync(nested, `${nested}-saved`);
  fs.symlinkSync(outside, nested);
  expect(() => binding.readObservedFile(resolved)).toThrow("trusted canonical repository root");
});
test("relative asset ancestors stay closed at final validation even when bytes and leaf inode match", () => {
  const { binding, nested } = prepareNestedRuntimeAsset(fixture());
  binding.readObservedFile(binding.resolveRuntimeAsset("scripts/runtime.js"));
  fs.renameSync(nested, `${nested}-saved`);
  fs.mkdirSync(nested);
  fs.linkSync(path.join(`${nested}-saved`, "runtime.js"), path.join(nested, "runtime.js"));
  expect(() => binding.assertUnchanged()).toThrow("boundary changed");
});
test("ancestor alias inserted after a valid read fails final closure", () => {
  const { binding, nested } = prepareNestedRuntimeAsset(fixture());
  binding.readObservedFile(binding.resolveRuntimeAsset("scripts/runtime.js"));
  fs.renameSync(nested, `${nested}-saved`);
  fs.symlinkSync(`${nested}-saved`, nested);
  expect(() => binding.assertUnchanged()).toThrow("trusted canonical repository root");
});
