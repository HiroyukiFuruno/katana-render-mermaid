import { afterAll, beforeAll, expect } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { sha256 } from "katana-render-validation/native-build/file-records";
import {
  RUST_CLASSIC_INPUT_PATHS,
  inspectRustClassicScriptFacts,
  type RustClassicOwnerProfile,
} from "./rust-classic-facts";
import { mermaidRustFactsSources } from "./rust-facts-owner-sources";
import ownerInputs from "../../crates/katana-mermaid-rust-facts/owner-inputs.json" with { type: "json" };

export const repositoryRoot = fs.realpathSync(path.resolve(import.meta.dir, "../.."));
export const temporaryRoot = fs.realpathSync(
  fs.mkdtempSync(path.join(os.tmpdir(), "mermaid-rust-classic-facts-")),
);
export let facts: ReturnType<typeof inspectRustClassicScriptFacts>;
// 実Rustの変異・拒否経路は結合検査として実行し、純粋な境界assertionとは分離する。
export const RUST_FACTS_INTEGRATION_TIMEOUT_MS = 30_000;

export const ownerProfile: RustClassicOwnerProfile = {
  logicalToPhysical: mermaidRustFactsSources.logicalToPhysical,
};
export const REQUIRED_FIXED_INPUTS = [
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

export function copiedSourceRoot(name: string): { root: string; profile: RustClassicOwnerProfile } {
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

export function physicalPath(sourceRoot: string, profile: RustClassicOwnerProfile, logical: string): string {
  return path.join(sourceRoot, profile.logicalToPhysical[logical]!);
}

export function replaceExactlyOnce(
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

export function expectRustRejection(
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
