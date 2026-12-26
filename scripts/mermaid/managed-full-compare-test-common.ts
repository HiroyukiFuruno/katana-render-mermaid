import { expect } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import type { LanguageAcceptance } from "./managed-full-compare-language";
import { runManagedCommand } from "./managed-full-compare-process";

export function ensureIgnoredTmpParent(repositoryRoot: string): string {
  const tmpRoot = path.join(repositoryRoot, "tmp");
  fs.mkdirSync(tmpRoot, { recursive: true, mode: 0o700 });
  return tmpRoot;
}

export function typedLanguageAcceptance(language: "en" | "ja"): LanguageAcceptance {
  const pin = { path: `/tmp/${language}-fixture`, sha256: "0".repeat(64), size: 0 };
  return {
    language,
    fixtureCount: language === "en" ? 59 : 58,
    minimumScore: 100,
    accepted: true,
    failedScores: [],
    failures: [],
    fixtureSources: [],
    buildReceipt: pin.path,
    nativeBindings: pin,
    rasterReceipt: pin,
    rasterProcessEvidence: pin,
    comparison: pin,
    bindingConfig: pin,
    nativeFrameBuildProof: pin,
  };
}

export function expectManagedToolRejections(
  outputRoot: string,
  cwd: string,
  tool: { kind: "bun" | "python3"; path: string; sha256: string },
): void {
  const args = [tool.path, "scripts/mermaid/produce_raster_process_evidence.py"];
  expect(() =>
    runManagedCommand(outputRoot, "wrong-hash", args, cwd, { ...tool, sha256: "0".repeat(64) }),
  ).toThrow();
  expect(() =>
    runManagedCommand(outputRoot, "wrong-role", args, cwd, { ...tool, kind: "bun" }),
  ).toThrow();
  expect(() =>
    runManagedCommand(outputRoot, "unknown-script", [tool.path, "scripts/unknown.py"], cwd, tool),
  ).toThrow();
  expect(() =>
    runManagedCommand(outputRoot, "wrong-executable", ["/bin/false", ...args.slice(1)], cwd, tool),
  ).toThrow();
}
