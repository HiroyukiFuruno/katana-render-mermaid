import fs from "node:fs";
import path from "node:path";
import { physicalUnusedSource, type RawUnusedSource } from "katana-diagram-bridge-scripts/bundle/runtime-unused-origin";
import { Lines } from "katana-diagram-bridge-scripts/bundle/runtime-unused-source-map";
import { canonicalRegularFile } from "katana-render-validation/native-build/file-records";
import { z } from "zod";

/** Logical IDs retained by the Rust classic-facts contract. */
export const SHARED_SCRIPT_EXECUTION = "katana-js-runtime/src/script_execution.rs";

export const RUST_CLASSIC_INPUT_PATHS = [
  "crates/katana-render-runtime/src/markdown/mermaid_renderer/js_runtime_scripts.rs",
  "crates/katana-render-runtime/src/markdown/mermaid_renderer/js_runtime.rs",
  "crates/katana-render-runtime/src/markdown/diagram_js_runtime.rs",
  "crates/katana-render-runtime/src/v8_script.rs",
  "crates/katana-render-runtime/src/lib.rs",
  "crates/katana-render-runtime/src/markdown/mermaid_renderer/render.rs",
  "crates/katana-render-runtime/src/markdown/runtime_resource_loader.rs",
  "crates/katana-render-runtime/src/renderer/backends/mermaid.rs",
  "crates/katana-render-runtime/src/markdown/mermaid_renderer/render_instance.rs",
  "crates/katana-render-runtime/src/resource_bytes.rs",
  "Cargo.toml",
  "Cargo.lock",
  "crates/kdr-linter/Cargo.toml",
  SHARED_SCRIPT_EXECUTION,
  "katana-render-mermaid/src/markdown/runtime_resource_loader.rs",
] as const;

export type RustClassicOwnerProfile = Readonly<{
  /** Every logical input must be explicitly mapped; no old-repository fallback exists. */
  logicalToPhysical: Readonly<Record<string, string>>;
}>;

const factPaths = {
  "mermaid-build-forwarding": RUST_CLASSIC_INPUT_PATHS[0],
  "mermaid-classic-script-order": RUST_CLASSIC_INPUT_PATHS[0],
  "mermaid-classic-shared-realm-loop": RUST_CLASSIC_INPUT_PATHS[2],
  "mermaid-classic-source-identities": RUST_CLASSIC_INPUT_PATHS[0],
  "mermaid-render-format": RUST_CLASSIC_INPUT_PATHS[0],
  "mermaid-request-build-render-route": RUST_CLASSIC_INPUT_PATHS[1],
  "v8-compile-order": SHARED_SCRIPT_EXECUTION,
  "v8-script-origin-helper": RUST_CLASSIC_INPUT_PATHS[3],
  "v8-script-private-module": RUST_CLASSIC_INPUT_PATHS[4],
} as const;

const rangeSchema = z.strictObject({
  lineStart: z.number().int().positive(),
  columnStart: z.number().int().positive(),
  lineEnd: z.number().int().positive(),
  columnEnd: z.number().int().positive(),
});

function scriptEntry(name: string, sourceBinding: string, owned = false) {
  return z.strictObject({
    name: z.literal(name),
    ownership: z.literal(owned ? "owned" : "borrowed"),
    sourceBinding: z.literal(sourceBinding),
    producer: z.literal(owned ? "render_script" : "identity"),
  });
}

const runtimeEntry = scriptEntry("mermaid-runtime.min.js", "MERMAID_RUNTIME");
const vendorEntry = scriptEntry("mermaid.min.js", "bundle");
const pluginEntry = scriptEntry("mermaid-zenuml.min.js", "zenuml_bundle");
const zenumlEntry = scriptEntry("zenuml-runtime.min.js", "ZENUML_RUNTIME");
const renderEntry = scriptEntry("render-mermaid.js", "request_json", true);

const reportSchema = z.strictObject({
  schema: z.literal("kdr-linter/mermaid-classic-script-facts/v1"),
  status: z.literal("verified"),
  parser: z.strictObject({
    crate: z.literal("syn"),
    resolvedVersion: z.literal("3.0.10"),
    features: z.tuple([z.literal("full"), z.literal("visit")]),
    spanLocations: z.literal(true),
  }),
  facts: z.array(z.strictObject({ id: z.string().min(1), path: z.string().min(1), range: rangeSchema })).length(9),
  inputSha256: z.record(z.enum(RUST_CLASSIC_INPUT_PATHS), z.string().regex(/^[a-f0-9]{64}$/u)),
  manifest: z.strictObject({
    normal: z.tuple([runtimeEntry, vendorEntry, pluginEntry, renderEntry]),
    zenuml: z.tuple([runtimeEntry, vendorEntry, pluginEntry, zenumlEntry, renderEntry]),
    sourceIdentities: z.tuple([
      z.strictObject({ binding: z.literal("MERMAID_RUNTIME"), identity: z.strictObject({ kind: z.literal("include-relative"), path: z.literal("../diagram_runtime/generated/mermaid-runtime.min.js") }) }),
      z.strictObject({ binding: z.literal("ZENUML_RUNTIME"), identity: z.strictObject({ kind: z.literal("include-relative"), path: z.literal("../diagram_runtime/generated/zenuml-runtime.min.js") }) }),
      z.strictObject({ binding: z.literal("MERMAID_ZENUML_RUNTIME"), identity: z.strictObject({ kind: z.literal("build-output"), environment: z.literal("OUT_DIR"), suffix: z.literal("/mermaid-zenuml.min.js") }) }),
    ]),
    formatProducer: z.strictObject({
      semanticTemplate: z.literal("katanaRunMermaidRuntime({request_json});"),
      entrypoint: z.literal("katanaRunMermaidRuntime"),
      interpolation: z.literal("request_json"),
      interpolationRole: z.literal("JSON data; actual bytes unavailable"),
    }),
    scriptKind: z.literal("individual classic scripts in one V8 realm"),
  }),
  sourceProofVerified: z.literal(true),
  requestBytesVerified: z.literal(false),
  materializedScriptsVerified: z.literal(false),
  vendorBytesVerified: z.literal(false),
  pluginBytesVerified: z.literal(false),
  nativeExecutionVerified: z.literal(false),
  performanceVerified: z.literal(false),
  acceptedConsumerClosure: z.literal(false),
});

export type RustClassicScriptFacts = z.infer<typeof reportSchema>;

function mappedPath(root: string, profile: RustClassicOwnerProfile, logical: string): string {
  const relative = profile.logicalToPhysical[logical];
  if (!relative || relative.split("/").some((part) => !/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/u.test(part)))
    throw new Error(`Rust classic owner profile mapping is missing or unsafe: ${logical}`);
  const candidate = path.join(root, relative);
  canonicalRegularFile(candidate, `Rust classic input ${logical}`);
  return candidate;
}

export function physicalInputs(root: string, profile: RustClassicOwnerProfile): ReadonlyMap<string, RawUnusedSource> {
  if (!path.isAbsolute(root) || fs.realpathSync(root) !== root || !fs.lstatSync(root).isDirectory())
    throw new Error("Rust classic source root is not canonical");
  return new Map(RUST_CLASSIC_INPUT_PATHS.map((logical) => {
    const file = mappedPath(root, profile, logical);
    return [logical, physicalUnusedSource(fs.readFileSync(file))];
  }));
}

function validateRange(fact: RustClassicScriptFacts["facts"][number], source: RawUnusedSource) {
  const lines = new Lines(source.code);
  const start = lines.offset(fact.range.lineStart, fact.range.columnStart - 1);
  const end = lines.offset(fact.range.lineEnd, fact.range.columnEnd - 1);
  if (end <= start || source.code.slice(start, end).trim().length === 0)
    throw new Error(`Rust classic fact range is empty or reversed: ${fact.id}`);
}

export function validateOutput(value: unknown, sources: ReadonlyMap<string, RawUnusedSource>) {
  const report = reportSchema.parse(value);
  const expectedIds = Object.keys(factPaths).sort();
  const actualIds = report.facts.map((fact) => fact.id).sort();
  if (JSON.stringify(expectedIds) !== JSON.stringify(actualIds)) throw new Error("Rust classic fact ID inventory drift");
  for (const fact of report.facts) {
    const expected = factPaths[fact.id as keyof typeof factPaths];
    const source = sources.get(fact.path);
    if (fact.path !== expected || !source)
      throw new Error(`Rust classic fact path drift: ${fact.id}`);
    validateRange(fact, source);
  }
  for (const logical of RUST_CLASSIC_INPUT_PATHS) {
    const source = sources.get(logical);
    if (!source || report.inputSha256[logical] !== source.sha256)
      throw new Error(`Rust classic physical input drift: ${logical}`);
  }
  return report;
}

export function inspectRustClassicScriptFacts(
  sourceRoot: string,
  profile: RustClassicOwnerProfile,
): RustClassicScriptFacts {
  const repositoryRoot = fs.realpathSync(path.resolve(import.meta.dir, "../.."));
  const actualSourceRoot = fs.realpathSync(sourceRoot);
  const before = physicalInputs(actualSourceRoot, profile);
  const host = canonicalRegularFile(path.join(import.meta.dir, "native-cli-rust-facts-host.ts"), "Rust facts host CLI");
  const child = Bun.spawnSync(
    ["bun", host, "run", repositoryRoot, "classic", actualSourceRoot],
    { cwd: repositoryRoot, timeout: 120_000 },
  );
  const stdout = Buffer.from(child.stdout).toString("utf8").trim();
  const stderr = Buffer.from(child.stderr).toString("utf8");
  if (child.exitCode !== 0) throw new Error(`Rust classic facts command failed (${child.exitCode}): ${stderr}\nRust classic facts stdout: ${stdout}`);
  if (!stdout) throw new Error("Rust classic facts command returned no JSON");
  const report = validateOutput(JSON.parse(stdout) as unknown, before);
  const after = physicalInputs(actualSourceRoot, profile);
  for (const logical of RUST_CLASSIC_INPUT_PATHS)
    if (after.get(logical)?.sha256 !== before.get(logical)?.sha256)
      throw new Error(`Rust classic input changed during inspection: ${logical}`);
  return Object.freeze(report);
}
