import type { ManagedFullCompareRequest } from "./managed-full-compare-input";
import { fileSha256 } from "./mermaid-pair-manifest";
import type { ManagedLanguagePaths } from "./managed-full-compare-language-types";

export function candidateSessionArgv(
  request: ManagedFullCompareRequest,
  input: ManagedFullCompareRequest["languages"]["en"],
  paths: ManagedLanguagePaths,
): string[] {
  return [
    request.tools.bun.path,
    "run",
    "scripts/mermaid/raster-production-session.ts",
    "--template",
    input.officialTemplate.path,
    "--template-sha256",
    input.officialTemplate.sha256,
    ...(input.officialLayerPlan === undefined ? [] : [
      "--current-repository-root", request.repositoryRoot,
      "--current-observer-python", request.tools.python.path,
      "--current-mermaid-js", request.tools.mermaidJs.path,
      "--current-mermaid-zenuml-js", request.tools.mermaidZenUmlJs.path,
    ]),
    "--fixtures",
    paths.candidateFixtures,
    "--attempt",
    paths.rasterAttempt,
    "--output",
    paths.rasterPairs,
    "--config",
    paths.sessionConfig,
    "--role",
    "candidate",
  ];
}

export function nativeRenderArgv(
  request: ManagedFullCompareRequest,
  fixtureArguments: ["--fixtures-dir", string],
  paths: ManagedLanguagePaths,
  binaryPath: string,
  buildReceiptPath: string,
): string[] {
  return [
    request.tools.bun.path,
    "run",
    "scripts/mermaid/native-render-provenance.ts",
    ...fixtureArguments,
    "--fixture-glob",
    "*.md",
    "--output-dir",
    paths.svgDirectory,
    "--binary",
    binaryPath,
    "--runtime",
    request.runtime.path,
    "--build-receipt",
    buildReceiptPath,
  ];
}

export function rasterProcessArgv(
  request: ManagedFullCompareRequest,
  fixtureArguments: ["--fixtures", string],
  paths: ManagedLanguagePaths,
  sessionSha256: string,
): string[] {
  return [
    request.tools.python.path,
    "scripts/mermaid/produce_raster_process_evidence.py",
    "--config",
    paths.sessionConfig,
    "--config-sha256",
    sessionSha256,
    "--role",
    "candidate",
    "--bun",
    request.tools.bun.path,
    ...fixtureArguments,
    "--input",
    paths.svgDirectory,
    "--output",
    paths.rasterPairs,
    "--fixture-glob",
    "*.md",
    "--mermaid-js",
    request.tools.mermaidJs.path,
    "--mermaid-zenuml-js",
    request.tools.mermaidZenUmlJs.path,
  ];
}

export function bindingArgv(
  request: ManagedFullCompareRequest,
  input: ManagedFullCompareRequest["languages"]["en"],
  paths: ManagedLanguagePaths,
): string[] {
  return [
    request.tools.bun.path,
    "run",
    "scripts/mermaid/raster-comparison-binding.ts",
    "--trusted-repository-root",
    request.repositoryRoot,
    "--fixtures",
    paths.candidateFixtures,
    "--config",
    paths.bindingConfig,
    "--official-receipt",
    input.officialReceipt.path,
    "--official-receipt-sha256",
    input.officialReceipt.sha256,
    "--official-process-evidence",
    input.officialProcessEvidence.path,
    "--official-process-sha256",
    input.officialProcessEvidence.sha256,
    "--official-pair-directory",
    input.officialPairDirectory,
    "--candidate-receipt",
    paths.rasterReceipt,
    "--candidate-receipt-sha256",
    fileSha256(paths.rasterReceipt),
    "--candidate-process-evidence",
    paths.rasterEvidence,
    "--candidate-process-sha256",
    fileSha256(paths.rasterEvidence),
    "--candidate-pair-directory",
    paths.rasterPairs,
    "--historical-official",
    "--historical-official-mermaid-js",
    request.tools.mermaidJs.path,
    "--historical-official-mermaid-zenuml-js",
    request.tools.mermaidZenUmlJs.path,
    ...(input.officialLayerPlan === undefined ? [] : [
      "--layered-official-plan", input.officialLayerPlan.path,
      "--layered-official-plan-sha256", input.officialLayerPlan.sha256,
    ]),
  ];
}
