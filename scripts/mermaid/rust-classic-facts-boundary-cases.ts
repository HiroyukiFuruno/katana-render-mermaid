import { expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { sha256 } from "katana-render-validation/native-build/file-records";
import {
  RUST_CLASSIC_INPUT_PATHS,
  SHARED_SCRIPT_EXECUTION,
  inspectRustClassicScriptFacts,
  physicalInputs,
  validateOutput,
} from "./rust-classic-facts";
import {
  repositoryRoot,
  temporaryRoot,
  facts,
  RUST_FACTS_INTEGRATION_TIMEOUT_MS,
  ownerProfile,
  REQUIRED_FIXED_INPUTS,
  copiedSourceRoot,
  physicalPath,
  replaceExactlyOnce,
  expectRustRejection,
} from "./rust-classic-facts-test-support";

export function registerBoundaryCases() {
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
}
