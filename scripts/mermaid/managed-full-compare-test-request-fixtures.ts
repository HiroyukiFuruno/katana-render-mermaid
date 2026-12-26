import fs from "node:fs";
import path from "node:path";
import type { FontEnvironment } from "katana-render-validation/native-build/font-environment";
import { parseManagedFullCompareRequest } from "./managed-full-compare-input";
import { fileSha256 } from "./mermaid-pair-manifest";
import { readNativeFrameCaptureConfig } from "./native-frame-capture-context";
import { physicalFileIdentity } from "./raster-comparison-binding";
import { mermaidOwnerProfile } from "./owner-profile";

export function validRequest() {
  const pin = (name: string) => ({ path: `/repo/${name}`, sha256: "a".repeat(64) });
  const language = (code: string) => ({
    fixtures: `/repo/fixtures/${code}`,
    officialTemplate: pin(`official-${code}.json`),
    officialReceipt: pin(`official-${code}-receipt.json`),
    officialProcessEvidence: pin(`official-${code}-process.json`),
    officialPairDirectory: `/repo/pairs/${code}`,
  });
  return {
    schema: "krr-mermaid-managed-full-run-request-v1",
    repositoryRoot: "/repo",
    outputRoot: "/repo/tmp/managed-run",
    sourceManifest: pin("source.json"),
    protectedRegistry: pin("protected.json"),
    binary: "/repo/target/debug/krr",
    runtime: pin("mermaid.js"),
    tools: {
      cargo: pin("cargo"),
      rustc: pin("rustc"),
      python: pin("python"),
      bun: pin("bun"),
      mermaidJs: pin("mermaid-vendor.js"),
      mermaidZenUmlJs: pin("zenuml-vendor.js"),
    },
    languages: { en: language("en"), ja: language("ja") },
  };
}

export function executableProbeRequest(repositoryRoot: string, parent: string) {
  const pin = (name: string) => pinnedFile(parent, name),
    language = (code: "en" | "ja") => executableProbeLanguage(repositoryRoot, parent, code);
  return parseManagedFullCompareRequest({
    schema: "krr-mermaid-managed-full-run-request-v1",
    repositoryRoot,
    outputRoot: path.join(parent, "run"),
    sourceManifest: pin("source.json"),
    protectedRegistry: pin("protected.json"),
    binary: path.join(repositoryRoot, "target/debug", mermaidOwnerProfile.binaryName),
    runtime: pin("runtime.js"),
    tools: {
      cargo: pin("tools/cargo"),
      rustc: pin("tools/rustc"),
      python: pin("tools/python"),
      bun: pin("tools/bun"),
      mermaidJs: pin("tools/mermaid.js"),
      mermaidZenUmlJs: pin("tools/zenuml.js"),
    },
    languages: { en: language("en"), ja: language("ja") },
  });
}

function executableProbeLanguage(repositoryRoot: string, parent: string, code: "en" | "ja") {
  const pairDirectory = path.join(parent, `${code}-pairs`);
  fs.mkdirSync(pairDirectory);
  const htmlOwnerRoot = path.join(parent, `${code}-html-owner`);
  const htmlValidatorPath = path.join(
    htmlOwnerRoot,
    "scripts/release/verify_html_performance_evidence.py",
  );
  fs.mkdirSync(path.dirname(htmlValidatorPath), { recursive: true });
  fs.writeFileSync(htmlValidatorPath, `# ${code} fixture validator\n`, { flag: "wx", mode: 0o600 });
  const htmlValidatorIdentity = physicalFileIdentity(htmlValidatorPath);
  return {
    fixtures: path.join(repositoryRoot, "tests/fixtures/mermaid", code),
    officialTemplate: pinnedFile(parent, `${code}/official-template.json`),
    officialReceipt: pinnedFile(parent, `${code}/official-receipt.json`),
    officialProcessEvidence: pinnedFile(parent, `${code}/official-process.json`),
    officialPairDirectory: pairDirectory,
    nativeFrameCapture: {
      probeBinary: pinnedFile(parent, `${code}/probe`, 0o644),
      config: pinnedJson(parent, `${code}/config.json`, nativeFrameConfigDefaults()),
      fontContext: pinnedJson(parent, `${code}/font-context.json`, managedFontContextFixture()),
      buildProof: {
        bundleManifest: pinnedFile(parent, `${code}/bundle/bundle.json`),
        artifactPath: "candidate/bin",
        artifactSha256: "b".repeat(64),
        htmlOwnerRoot,
        htmlValidator: {
          relativePath: "scripts/release/verify_html_performance_evidence.py" as const,
          path: htmlValidatorPath,
          sha256: htmlValidatorIdentity.sha256,
          before: htmlValidatorIdentity,
          end: htmlValidatorIdentity,
        },
        sourceHead: "d".repeat(40),
      },
    },
  };
}

function pinnedFile(parent: string, name: string, mode = 0o600) {
  const filePath = path.join(parent, name);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, name, { flag: "wx", mode });
  fs.chmodSync(filePath, mode);
  return { path: filePath, sha256: fileSha256(filePath) };
}

function pinnedJson(parent: string, name: string, value: unknown) {
  const filePath = path.join(parent, name);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(value)}\n`, { flag: "wx", mode: 0o600 });
  return { path: filePath, sha256: fileSha256(filePath) };
}

function nativeFrameConfigDefaults() {
  const filePath = path.join(process.cwd(), "scripts/mermaid/native-frame-capture-defaults.json");
  return readNativeFrameCaptureConfig({ path: filePath, sha256: fileSha256(filePath) });
}

function managedFontContextFixture(): FontEnvironment {
  return {
    schema: "krr-font-environment-v1",
    cacheable: true,
    platform: process.platform,
    inventorySha256: "a".repeat(64),
    recordCount: 1,
    missReasons: [],
    pythonVersion: "fixture",
    pythonExecutableSha256: "b".repeat(64),
  };
}
