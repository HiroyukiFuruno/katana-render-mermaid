import { expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { bindingArgv } from "./managed-full-compare-language-argv";
import type { ManagedFullCompareRequest } from "./managed-full-compare-input";
import type { ManagedLanguagePaths } from "./managed-full-compare-language-types";

test("managed comparison passes the request's official JS assets for reuse", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "mermaid-binding-argv-"));
  try {
    const rasterReceipt = path.join(directory, "candidate-receipt");
    const rasterEvidence = path.join(directory, "candidate-evidence");
    fs.writeFileSync(rasterReceipt, "receipt");
    fs.writeFileSync(rasterEvidence, "evidence");
    const request = {
      repositoryRoot: directory,
      tools: {
        bun: { path: "/tool/bun" },
        mermaidJs: { path: "/official/mermaid.js" },
        mermaidZenUmlJs: { path: "/official/zenuml.js" },
      },
    } as unknown as ManagedFullCompareRequest;
    const input = {
      officialReceipt: { path: "/official/receipt", sha256: "a".repeat(64) },
      officialProcessEvidence: { path: "/official/process", sha256: "b".repeat(64) },
      officialPairDirectory: "/official/pairs",
    } as ManagedFullCompareRequest["languages"]["en"];
    const paths = {
      candidateFixtures: directory,
      bindingConfig: path.join(directory, "binding.json"),
      rasterReceipt,
      rasterEvidence,
      rasterPairs: directory,
    } as ManagedLanguagePaths;
    const args = bindingArgv(request, input, paths);
    expect(args).toContain("--historical-official");
    expect(args[args.indexOf("--historical-official-mermaid-js") + 1]).toBe(
      "/official/mermaid.js",
    );
    expect(args[args.indexOf("--historical-official-mermaid-zenuml-js") + 1]).toBe(
      "/official/zenuml.js",
    );
    expect(args).toContain("--candidate-receipt");
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
