import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { parseArgs } from "node:util";
import { z } from "zod";
import { captureFontEnvironment } from "katana-render-validation/native-build/font-environment";
import { captureNativeSourceManifest } from "katana-render-validation/native-build/git-source-manifest";
import { fileSha256, sha256 } from "katana-render-validation/native-build/file-records";
import { mermaidOwnerProfile } from "./owner-profile";
import { resolveOfficialRendererAssetInputs } from "./official-renderer-asset-inputs";
import { physicalFileIdentity } from "./raster-comparison-binding";
import {
  assertManagedOutputRoot,
  managedFullCompareRequestSchema,
  validatePinnedInputs,
} from "./managed-full-compare-input";
import { readNativeFrameFontContext } from "./native-frame-capture-context";

const digest = z.string().regex(/^[a-f0-9]{64}$/u);
const commit = z.string().regex(/^[a-f0-9]{40}$/u);
const absolute = z.string().refine((value) => path.isAbsolute(value) && path.resolve(value) === value);
const pinSchema = z.object({ path: absolute, sha256: digest }).strict();
const officialLanguage = z.object({
  fixtures: absolute,
  officialTemplate: pinSchema,
  officialReceipt: pinSchema,
  officialProcessEvidence: pinSchema,
  officialPairDirectory: absolute,
}).strict();
const officialInputsSchema = z.object({ en: officialLanguage, ja: officialLanguage }).strict();
const proofSchema = z.object({
  schema: z.literal("krr-html-candidate-build-proof-result-v1"),
  buildProofValidated: z.literal(true),
  htmlPerformanceAcceptance: z.literal("not-evaluated"),
  bundleManifest: pinSchema,
  candidateBuildArtifact: pinSchema,
  candidateProbeBinary: pinSchema,
  candidateBuildFacts: z.object({
    binarySha256: digest,
    sourceHead: commit,
    sourceSnapshotSha256: digest,
    lockSha256: digest,
    buildArtifactSha256: digest,
    cargoExecutableSha256: digest,
  }).strict(),
}).strict();
type FilePin = z.infer<typeof pinSchema>;
type OfficialInputs = z.infer<typeof officialInputsSchema>;
type Proof = z.infer<typeof proofSchema>;

function canonicalDirectory(value: string, label: string): string {
  const resolved = path.resolve(value);
  const stat = fs.lstatSync(resolved);
  if (!stat.isDirectory() || stat.isSymbolicLink() || fs.realpathSync(resolved) !== resolved) {
    throw new Error(label + " must be a canonical directory");
  }
  return resolved;
}

function canonicalFile(value: string, label: string): string {
  const resolved = path.resolve(value);
  const stat = fs.lstatSync(resolved);
  if (!stat.isFile() || stat.isSymbolicLink() || fs.realpathSync(resolved) !== resolved) {
    throw new Error(label + " must be a canonical regular file");
  }
  return resolved;
}

function pinFile(value: FilePin, label: string): FilePin {
  const filePath = canonicalFile(value.path, label);
  if (fileSha256(filePath) !== value.sha256) throw new Error(label + " SHA differs from its pin");
  return { path: filePath, sha256: value.sha256 };
}

function writeExclusive(filePath: string, bytes: Buffer): FilePin {
  fs.writeFileSync(filePath, bytes, { flag: "wx", mode: 0o600 });
  return { path: filePath, sha256: sha256(bytes) };
}

function identityPin(filePath: string) {
  const identity = physicalFileIdentity(filePath);
  return {
    path: identity.path,
    canonical: identity.canonical,
    sha256: identity.sha256,
    size: identity.size,
    dev: identity.dev,
    ino: identity.ino,
    mode: identity.mode,
  };
}

function htmlValidatorPin(htmlRoot: string) {
  const validatorPath = canonicalFile(
    path.join(htmlRoot, "scripts/release/verify_html_performance_evidence.py"),
    "HTML validator",
  );
  const before = identityPin(validatorPath);
  const validatorSha = fileSha256(validatorPath);
  const end = identityPin(validatorPath);
  if (JSON.stringify(before) !== JSON.stringify(end)) throw new Error("HTML validator changed while being pinned");
  return {
    relativePath: "scripts/release/verify_html_performance_evidence.py" as const,
    path: validatorPath,
    sha256: validatorSha,
    before,
    end,
  };
}

function parseOfficialInputs(filePath: string): OfficialInputs {
  const inputs = canonicalFile(filePath, "official input manifest");
  return officialInputsSchema.parse(JSON.parse(fs.readFileSync(inputs, "utf8")));
}

function gitHead(root: string): string {
  const value = execFileSync("git", ["-C", root, "rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  if (!commit.safeParse(value).success) throw new Error("HTML owner HEAD is not a full commit SHA");
  return value;
}

function buildRequest(args: Record<string, string>): { requestSha256: string } {
  const repositoryRoot = canonicalDirectory(process.cwd(), "Mermaid repository");
  const htmlRoot = canonicalDirectory(args["html-root"], "HTML owner root");
  const outputRoot = path.resolve(args.output);
  const requestPath = path.resolve(args.request);
  if (fs.existsSync(outputRoot) || fs.existsSync(requestPath)) throw new Error("managed output/request must be fresh");
  const parent = canonicalDirectory(path.dirname(requestPath), "request parent");
  const tmpRoot = canonicalDirectory(path.join(repositoryRoot, "tmp"), "Mermaid tmp root");
  const relativeParent = path.relative(tmpRoot, parent);
  if (
    relativeParent.startsWith(".." + path.sep) ||
    relativeParent === ".." ||
    path.isAbsolute(relativeParent)
  ) {
    throw new Error("request parent must be inside Mermaid tmp");
  }
  assertManagedOutputRoot(outputRoot, repositoryRoot);
  const official = parseOfficialInputs(args["official-inputs"]);
  const proof: Proof = proofSchema.parse(JSON.parse(fs.readFileSync(canonicalFile(args["html-proof"], "HTML proof"), "utf8")));
  const htmlHead = gitHead(htmlRoot);
  if (htmlHead !== args["html-commit"] || proof.candidateBuildFacts.sourceHead !== htmlHead) {
    throw new Error("HTML proof source HEAD differs from requested HTML commit");
  }
  const cargo = canonicalFile(args.cargo, "Cargo executable");
  const rustc = canonicalFile(args.rustc, "Rustc executable");
  const python = canonicalFile(args.python, "Python executable");
  if (
    proof.candidateBuildFacts.binarySha256 !== proof.candidateProbeBinary.sha256 ||
    proof.candidateBuildFacts.buildArtifactSha256 !== proof.candidateBuildArtifact.sha256 ||
    proof.candidateBuildFacts.cargoExecutableSha256 !== fileSha256(cargo)
  ) {
    throw new Error("HTML proof facts differ from its public file pins or Cargo pin");
  }
  const assets = resolveOfficialRendererAssetInputs([], process.env, repositoryRoot, os.homedir());
  const runtime = pinFile({ path: assets.mermaidJs, sha256: fileSha256(assets.mermaidJs) }, "Mermaid runtime");
  const zenuml = pinFile({ path: assets.mermaidZenumlJs, sha256: fileSha256(assets.mermaidZenumlJs) }, "ZenUML runtime");
  const bunPath = canonicalFile(fs.realpathSync(process.execPath), "Bun executable");
  const inputRoot = path.join(parent, "managed-full-inputs-" + randomUUID());
  fs.mkdirSync(inputRoot, { mode: 0o700 });
  const source = captureNativeSourceManifest(repositoryRoot);
  const sourceManifest = writeExclusive(path.join(inputRoot, "source-manifest.json"), Buffer.from(JSON.stringify(source) + "\n"));
  const configSource = canonicalFile(path.join(repositoryRoot, "scripts/mermaid/native-frame-capture-defaults.json"), "capture defaults");
  const config = writeExclusive(path.join(inputRoot, "native-frame-capture-defaults.json"), fs.readFileSync(configSource));
  const fontContext = writeExclusive(
    path.join(inputRoot, "font-context.json"),
    Buffer.from(JSON.stringify(captureFontEnvironment(repositoryRoot)) + "\n"),
  );
  readNativeFrameFontContext(fontContext);
  const validator = htmlValidatorPin(htmlRoot);
  const bundleDirectory = path.dirname(proof.bundleManifest.path);
  const artifactPath = canonicalFile(proof.candidateBuildArtifact.path, "HTML build artifact");
  if (!artifactPath.startsWith(bundleDirectory + path.sep)) throw new Error("HTML artifact is outside proof bundle");
  const artifactRelative = path.relative(bundleDirectory, artifactPath);
  if (!artifactRelative || artifactRelative.startsWith(".." + path.sep) || path.isAbsolute(artifactRelative)) {
    throw new Error("HTML artifact relative path is unsafe");
  }
  const nativeFrameCapture = {
    probeBinary: pinFile(proof.candidateProbeBinary, "HTML probe binary"),
    config,
    fontContext,
    buildProof: {
      bundleManifest: pinFile(proof.bundleManifest, "HTML bundle manifest"),
      artifactPath: artifactRelative.split(path.sep).join("/"),
      artifactSha256: proof.candidateBuildArtifact.sha256,
      htmlOwnerRoot: htmlRoot,
      htmlValidator: validator,
      sourceHead: htmlHead,
    },
  };
  const registry = canonicalFile(args["protected-registry"], "protected registry");
  const request = managedFullCompareRequestSchema.parse({
    schema: "krr-mermaid-managed-full-run-request-v1",
    repositoryRoot,
    outputRoot,
    sourceManifest,
    protectedRegistry: { path: registry, sha256: fileSha256(registry) },
    binary: path.join(repositoryRoot, "target/debug", mermaidOwnerProfile.binaryName),
    runtime,
    tools: {
      cargo: { path: cargo, sha256: fileSha256(cargo) },
      rustc: { path: rustc, sha256: fileSha256(rustc) },
      python: { path: python, sha256: fileSha256(python) },
      bun: { path: bunPath, sha256: fileSha256(bunPath) },
      mermaidJs: runtime,
      mermaidZenUmlJs: zenuml,
    },
    languages: { en: { ...official.en, nativeFrameCapture }, ja: { ...official.ja, nativeFrameCapture } },
  });
  validatePinnedInputs(request);
  const bytes = Buffer.from(JSON.stringify(request) + "\n");
  writeExclusive(requestPath, bytes);
  return { requestSha256: sha256(bytes) };
}

function main(): void {
  const parsed = parseArgs({
    args: process.argv.slice(2),
    options: {
      "official-inputs": { type: "string" }, "html-root": { type: "string" },
      "html-proof": { type: "string" }, "html-commit": { type: "string" },
      "protected-registry": { type: "string" }, cargo: { type: "string" },
      rustc: { type: "string" }, python: { type: "string" }, output: { type: "string" },
      request: { type: "string" },
    },
    strict: true, allowPositionals: false,
  });
  const values = parsed.values as Record<string, string | undefined>;
  const names = ["official-inputs", "html-root", "html-proof", "html-commit", "protected-registry", "cargo", "rustc", "python", "output", "request"];
  if (parsed.positionals.length !== 0 || names.some((name) => typeof values[name] !== "string")) {
    throw new Error("all request-builder options are required");
  }
  const result = buildRequest(values as Record<string, string>);
  process.stdout.write(JSON.stringify({ path: path.resolve(values.request as string), sha256: result.requestSha256 }) + "\n");
}

if (import.meta.main) {
  try { main(); } catch (error) {
    process.stderr.write((error instanceof Error ? error.message : String(error)) + "\n");
    process.exitCode = 1;
  }
}
