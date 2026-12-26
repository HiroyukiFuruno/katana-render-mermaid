import { expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { RasterComparisonBinding } from "./raster-comparison-binding";
import { rawHtmlSvgViewBoxSize, svgViewBoxSize } from "./svg-viewbox-size";
import type { RasterCaptureState } from "./raster-production-binding";
import { fixture } from "./raster_comparison_test_support";
import { rawViewportPair, repinSyntheticCapture } from "./raster_comparison_test_capture_support";

test("new viewport policy binds each verified raw SVG while allowing role dimensions to differ", () => {
  const f = fixture();
  const official = rawViewportPair(
    f,
    "official",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100.2 80"/>',
    { width: 125, height: 104 },
  );
  const candidate = rawViewportPair(
    f,
    "candidate",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90"/>',
    { width: 144, height: 114 },
  );
  const binding = RasterComparisonBinding.read(f.configPath, f.save(), ["unit"]);
  expect(() => binding.verifyRole("official", [official])).not.toThrow();
  expect(() => binding.verifyRole("candidate", [candidate])).not.toThrow();
});

test("raw HTML viewport accepts Kanban xlink while native XML stays strict", () => {
  const raw =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80"><a xlink:href="https://github.com/mermaid-js/mermaid/issues/2038"><text>issue</text></a></svg>';
  const f = fixture();
  const pair = rawViewportPair(f, "official", raw, { width: 124, height: 104 });
  const binding = RasterComparisonBinding.read(f.configPath, f.save(), ["unit"]);
  expect(() => binding.verifyRole("official", [pair])).not.toThrow();
  expect(() => svgViewBoxSize(raw)).toThrow();
  expect(rawHtmlSvgViewBoxSize(` \n<!-- comment -->${raw} `)).toEqual({ width: 100, height: 80 });
});

for (const [label, raw] of [
  ["multiple roots", '<svg viewBox="0 0 1 1"></svg><svg viewBox="0 0 1 1"></svg>'],
  ["text beside root", 'unexpected<svg viewBox="0 0 1 1"></svg>'],
  ["non SVG root", '<div viewBox="0 0 1 1"></div>'],
  ["foreign namespace", '<math><svg viewBox="0 0 1 1"></svg></math>'],
  ["incorrect SVG declaration", '<svg xmlns="urn:wrong" viewBox="0 0 1 1"></svg>'],
] as const) {
  test(`raw HTML viewport rejects ${label}`, () => {
    expect(() => rawHtmlSvgViewBoxSize(raw)).toThrow();
  });
}

for (const [rawSvg, error] of [
  ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80"/>', "Raw SVG viewport differs"],
  ['<svg xmlns="http://www.w3.org/2000/svg"/>', "Raw SVG viewBox missing"],
  ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 0 80"/>', "invalid SVG viewBox"],
] as const) {
  test(`new viewport policy rejects inconsistent or absent raw geometry: ${rawSvg}`, () => {
    const f = fixture();
    const pair = rawViewportPair(f, "official", rawSvg, { width: 125, height: 104 });
    const binding = RasterComparisonBinding.read(f.configPath, f.save(), ["unit"]);
    expect(() => binding.verifyRole("official", [pair])).toThrow(error);
  });
}

const contextMutations: Array<{
  name: string;
  change: (actual: RasterCaptureState) => RasterCaptureState;
}> = [
  { name: "theme", change: (actual) => ({ ...actual, theme: "light" }) },
  {
    name: "viewport width",
    change: (actual) => ({ ...actual, viewport: { ...actual.viewport, width: 2 } }),
  },
  {
    name: "viewport height",
    change: (actual) => ({ ...actual, viewport: { ...actual.viewport, height: 2 } }),
  },
  { name: "device scale", change: (actual) => ({ ...actual, deviceScaleFactor: 2 }) },
  { name: "SVG resize", change: (actual) => ({ ...actual, resized: true }) },
];
for (const mutation of contextMutations) {
  test(`truthfully pinned ${mutation.name} mismatch rejects one role and both roles`, () => {
    for (const roles of [["candidate"], ["official", "candidate"]] as const) {
      const f = fixture();
      const changed = roles.map((role) =>
        repinSyntheticCapture(f, role, mutation.change(f.pair(role).capture)),
      );
      const binding = RasterComparisonBinding.read(f.configPath, f.save(), ["unit"]);
      for (const pair of changed) {
        expect(() => binding.verifyRole(pair.role, [pair])).toThrow(
          "context differs from manifest config",
        );
      }
    }
  });
}
test("both declared and actual conditions may match per role but cross-role mismatch rejects", () => {
  const f = fixture(),
    original = f.pair("candidate");
  const declared = { ...f.config, theme: "light" };
  const changed = repinSyntheticCapture(
    f,
    "candidate",
    { ...original.capture, theme: "light" },
    declared,
  );
  const binding = RasterComparisonBinding.read(f.configPath, f.save(), ["unit"]);
  binding.verifyRole("official", [f.pair("official")]);
  expect(() => binding.verifyRole("candidate", [changed])).toThrow("role capture context mismatch");
});

test("existing relative runtime assets resolve only within externally pinned canonical repository root", () => {
  const f = fixture(),
    nested = path.join(f.directory, "scripts");
  fs.mkdirSync(nested);
  const file = path.join(nested, "runtime.js");
  fs.writeFileSync(file, "unit runtime");
  const binding = RasterComparisonBinding.read(f.configPath, f.originalExpectedSha, ["unit"]);
  binding.requireRepositoryRoot(f.directory);
  expect(() => binding.requireRepositoryRoot(nested)).toThrow("anchor differs");
  expect(binding.resolveRuntimeAsset("scripts/runtime.js")).toBe(file);
  expect(binding.readObservedFile(binding.resolveRuntimeAsset("scripts/runtime.js"))).toEqual(
    Buffer.from("unit runtime"),
  );
  for (const relative of [
    "../runtime.js",
    "scripts/../runtime.js",
    "./scripts/runtime.js",
    "scripts//runtime.js",
  ]) {
    expect(() => binding.resolveRuntimeAsset(relative)).toThrow();
  }
  const alias = path.join(f.directory, "alias");
  fs.symlinkSync(nested, alias);
  expect(() => binding.resolveRuntimeAsset("alias/runtime.js")).toThrow(
    "trusted canonical repository root",
  );
});
