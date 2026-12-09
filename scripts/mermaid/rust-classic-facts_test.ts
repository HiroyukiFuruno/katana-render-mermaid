import { afterAll, beforeAll, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { sha256 } from "katana-render-validation/native-build/file-records";
import {
  RUST_CLASSIC_INPUT_PATHS,
  SHARED_SCRIPT_EXECUTION,
  inspectRustClassicScriptFacts,
  physicalInputs,
  validateOutput,
  type RustClassicOwnerProfile,
} from "./rust-classic-facts";
import { mermaidRustFactsSources } from "./rust-facts-owner-sources";
import ownerInputs from "../../crates/katana-mermaid-rust-facts/owner-inputs.json" with { type: "json" };

const repositoryRoot = fs.realpathSync(path.resolve(import.meta.dir, "../.."));
const temporaryRoot = fs.realpathSync(
  fs.mkdtempSync(path.join(os.tmpdir(), "mermaid-rust-classic-facts-")),
);
let facts: ReturnType<typeof inspectRustClassicScriptFacts>;
// 実Rustの変異・拒否経路は結合検査として実行し、純粋な境界assertionとは分離する。
const RUST_FACTS_INTEGRATION_TIMEOUT_MS = 30_000;

const ownerProfile: RustClassicOwnerProfile = {
  logicalToPhysical: mermaidRustFactsSources.logicalToPhysical,
};
const REQUIRED_FIXED_INPUTS = [
  "crates/katana-render-runtime/src/markdown/diagram_js_runtime.rs",
  "crates/katana-render-runtime/src/v8_script.rs",
  "crates/katana-render-runtime/src/lib.rs",
  "crates/katana-render-runtime/src/markdown/runtime_resource_loader.rs",
  "crates/katana-render-runtime/src/resource_bytes.rs",
] as const;
const pinnedSha256 = new Map(
  ownerInputs.rustInputs
    .filter((entry) => entry.sha256)
    .map((entry) => [entry.logical, entry.sha256] as const),
);

beforeAll(() => {
  facts = inspectRustClassicScriptFacts(repositoryRoot, ownerProfile);
});

afterAll(() => fs.rmSync(temporaryRoot, { recursive: true, force: true }));

function copiedSourceRoot(name: string): { root: string; profile: RustClassicOwnerProfile } {
  const sourceRoot = path.join(temporaryRoot, name);
  const logicalToPhysical = Object.fromEntries(RUST_CLASSIC_INPUT_PATHS.map((logical) => [
    logical,
    ownerProfile.logicalToPhysical[logical]!,
  ]));
  for (const logical of RUST_CLASSIC_INPUT_PATHS) {
    const source = path.join(repositoryRoot, ownerProfile.logicalToPhysical[logical]!);
    const target = path.join(sourceRoot, logicalToPhysical[logical]!);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source, target);
    expect(sha256(fs.readFileSync(target))).toBe(facts.inputSha256[logical]);
    const pinned = pinnedSha256.get(logical);
    if (pinned) expect(sha256(fs.readFileSync(target))).toBe(pinned);
  }
  expect(RUST_CLASSIC_INPUT_PATHS).toHaveLength(15);
  for (const logical of REQUIRED_FIXED_INPUTS) {
    expect(RUST_CLASSIC_INPUT_PATHS).toContain(logical);
    expect(pinnedSha256.has(logical)).toBe(true);
  }
  return { root: fs.realpathSync(sourceRoot), profile: { logicalToPhysical } };
}

function physicalPath(sourceRoot: string, profile: RustClassicOwnerProfile, logical: string): string {
  return path.join(sourceRoot, profile.logicalToPhysical[logical]!);
}

function replaceExactlyOnce(
  sourceRoot: string,
  relativePath: string,
  before: string,
  after: string,
): void {
  const target = physicalPath(sourceRoot, ownerProfileForRoot(sourceRoot), relativePath);
  const source = fs.readFileSync(target, "utf8");
  const occurrences = source.split(before).length - 1;
  expect(occurrences).toBe(1);
  if (occurrences !== 1) throw new Error(`expected one mutation snippet in ${relativePath}`);
  fs.writeFileSync(target, source.replace(before, after));
}

function ownerProfileForRoot(sourceRoot: string): RustClassicOwnerProfile {
  return sourceRoot === repositoryRoot ? ownerProfile : {
    logicalToPhysical: Object.fromEntries(RUST_CLASSIC_INPUT_PATHS.map((logical) => [
      logical,
      ownerProfile.logicalToPhysical[logical]!,
    ])),
  };
}

function expectRustRejection(
  sourceRoot: string,
  profile: RustClassicOwnerProfile,
  diagnostic: string,
): void {
  let failure: unknown;
  try {
    inspectRustClassicScriptFacts(sourceRoot, profile);
  } catch (error) {
    failure = error;
  }
  expect(failure).toBeInstanceOf(Error);
  if (!(failure instanceof Error)) throw new Error("expected the public Rust adapter to reject");
  const marker = "Rust classic facts stdout: ";
  const markerIndex = failure.message.indexOf(marker);
  expect(markerIndex).toBeGreaterThanOrEqual(0);
  if (markerIndex < 0) throw new Error("Rust rejection report was not preserved by the adapter");
  const stdout = failure.message.slice(markerIndex + marker.length).split(/\r?\n/u, 1)[0];
  if (!stdout) throw new Error("Rust rejection report was empty");
  const report: unknown = JSON.parse(stdout);
  expect(report).toMatchObject({
    schema: "kdr-linter/mermaid-classic-script-facts/v1",
    status: "rejected",
    errors: [expect.stringContaining(diagnostic)],
  });
}

test("the public Rust adapter preserves the actual four- and five-script manifests", () => {
  expect(facts.schema).toBe("kdr-linter/mermaid-classic-script-facts/v1");
  expect(facts.status).toBe("verified");
  expect(facts.facts).toHaveLength(9);
  expect(Object.keys(facts.inputSha256)).toHaveLength(RUST_CLASSIC_INPUT_PATHS.length);
  expect(facts.manifest.normal.map((script) => script.name)).toEqual([
    "mermaid-runtime.min.js",
    "mermaid.min.js",
    "mermaid-zenuml.min.js",
    "render-mermaid.js",
  ]);
  expect(facts.manifest.zenuml.map((script) => script.name)).toEqual([
    "mermaid-runtime.min.js",
    "mermaid.min.js",
    "mermaid-zenuml.min.js",
    "zenuml-runtime.min.js",
    "render-mermaid.js",
  ]);
  expect(facts.acceptedConsumerClosure).toBe(false);
});

test.each([
  [
    "shared-realm loop order",
    "crates/katana-render-runtime/src/markdown/diagram_js_runtime.rs",
    "for script in scripts {",
    "for script in scripts.iter().rev() {",
    `owner profile SHA mismatch: ${REQUIRED_FIXED_INPUTS[0]}`,
  ],
  [
    "source identity",
    "crates/katana-render-runtime/src/markdown/mermaid_renderer/js_runtime_scripts.rs",
    "../diagram_runtime/generated/mermaid-runtime.min.js",
    "../diagram_runtime/generated/zenuml-runtime.min.js",
    "mermaid-scripts:include-path",
  ],
  [
    "compile source",
    SHARED_SCRIPT_EXECUTION,
    "ScriptCompiler::compile_with_origin(scope, source, origin_name)",
    "ScriptCompiler::compile_with_origin(scope, other_source, origin_name)",
    `owner profile SHA mismatch: ${SHARED_SCRIPT_EXECUTION}`,
  ],
  [
    "run receiver",
    SHARED_SCRIPT_EXECUTION,
    "script.run(scope)",
    "other_script.run(scope)",
    `owner profile SHA mismatch: ${SHARED_SCRIPT_EXECUTION}`,
  ],
])(
  "the actual Rust producer rejects copied %s mutations",
  (_name, relativePath, before, after, diagnostic) => {
    const fixture = copiedSourceRoot(String(_name).replaceAll(" ", "-"));
    replaceExactlyOnce(fixture.root, String(relativePath), String(before), String(after));
    expectRustRejection(fixture.root, fixture.profile, String(diagnostic));
  },
  RUST_FACTS_INTEGRATION_TIMEOUT_MS,
);

test("the public adapter rejects a symlinked physical input before invoking Rust", () => {
  const fixture = copiedSourceRoot("symlink-boundary");
  const relativePath = RUST_CLASSIC_INPUT_PATHS[0];
  const target = physicalPath(fixture.root, fixture.profile, relativePath);
  const outside = path.join(temporaryRoot, "symlink-target.rs");
  fs.copyFileSync(target, outside);
  fs.unlinkSync(target);
  fs.symlinkSync(outside, target);

  expect(() => inspectRustClassicScriptFacts(fixture.root, fixture.profile)).toThrow(
    "canonical regular file",
  );
});

test("the split v8 compile fact remains bound to the shared script execution owner", () => {
  expect(facts.facts.find((fact) => fact.id === "v8-compile-order")?.path).toBe(
    SHARED_SCRIPT_EXECUTION,
  );
});

test("the explicit owner profile pins all classic inputs and preserves the nine fact IDs", () => {
  const sources = physicalInputs(repositoryRoot, ownerProfile);
  expect(sources.size).toBe(RUST_CLASSIC_INPUT_PATHS.length);
  expect(facts.facts).toHaveLength(9);
});

test("the verifier rejects a v8 compile fact path outside the shared owner", () => {
  const sources = physicalInputs(repositoryRoot, ownerProfile);
  const value = structuredClone(facts);
  const fact = value.facts.find((entry) => entry.id === "v8-compile-order");
  if (!fact) throw new Error("missing v8 compile fact");
  fact.path = "owner/invalid-script-execution.rs";
  expect(() => validateOutput(value, sources)).toThrow("Rust classic fact path drift");
});

test("the verifier rejects columns outside the factual source line", () => {
  const sources = physicalInputs(repositoryRoot, ownerProfile);
  const value = structuredClone(facts);
  value.facts[0]!.range.columnEnd = 10_000;
  expect(() => validateOutput(value, sources)).toThrow("source column out of bounds");
});

test("profile input bytes remain SHA-bound", () => {
  const logical = RUST_CLASSIC_INPUT_PATHS[0];
  const file = physicalPath(repositoryRoot, ownerProfile, logical);
  expect(physicalInputs(repositoryRoot, ownerProfile).get(logical)?.sha256).toBe(
    sha256(fs.readFileSync(file)),
  );
});
