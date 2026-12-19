import fs from "node:fs";
import path from "node:path";
import type {
  FixtureSourcePin,
  LanguageName,
  ManagedFullCompareRequest,
} from "./managed-full-compare-input";
import { validateLanguageInventory } from "./managed-full-compare-input";
import {
  assertNativeFrameHtmlValidator,
  nativeFrameBuildProofArgv,
  requireNativeFrameBuildFacts,
} from "./native-frame-build-proof";
import {
  assertNativeFrameInputMode,
  assertNativeFrameInputs,
  captureNativeFrame,
  loadNativeFrameEvidence,
} from "./managed-full-compare-language-native";
import {
  copyNonemptyFixtures,
  createEmptyDirectory,
} from "./managed-full-compare-language-files";
import { runStep } from "./managed-full-compare-language-process";
import {
  runBinding,
  runCandidateProduction,
} from "./managed-full-compare-language-production";
import type {
  ManagedLanguagePaths,
  ManagedStep,
  PreparedManagedLanguage,
} from "./managed-full-compare-language-types";
import { parseChildJson } from "./managed-full-compare-process";

export async function prepareManagedLanguage(
  request: ManagedFullCompareRequest,
  language: LanguageName,
  buildReceiptPath: string,
  binaryPath: string,
  outputRoot: string,
  steps: ManagedStep[],
  expectedFixtureSources: FixtureSourcePin[],
): Promise<PreparedManagedLanguage> {
  const input = request.languages[language];
  const paths = languagePaths(outputRoot, language);
  initializeWorkspace(paths);
  const inventory = validateLanguageInventory(request, language, expectedFixtureSources);
  const slugs = inventory.slugs;
  assertNativeFrameInputMode(input);
  const buildProof = runNativeFrameBuildProof(
    request,
    language,
    input,
    outputRoot,
    steps,
  );
  let nativeFrame = loadNativeFrameEvidence(request, input, language, slugs);
  copyNonemptyFixtures(input.fixtures, paths.candidateFixtures, inventory.sources, slugs);
  createEmptyDirectory(paths.comparisonDirectory);
  runCandidateProduction(
    request,
    language,
    input,
    paths,
    buildReceiptPath,
    binaryPath,
    outputRoot,
    steps,
    slugs,
  );
  if (nativeFrame !== undefined) {
    assertNativeFrameInputs(
      nativeFrame.evidence,
      paths.svgDirectory,
      paths.rasterPairs,
      slugs,
    );
  }
  if (input.nativeFrameCapture !== undefined) {
    nativeFrame = captureNativeFrame(
      request,
      language,
      input.nativeFrameCapture,
      paths.svgDirectory,
      paths.rasterPairs,
      paths.workspace,
      slugs,
    );
  }
  const bindingSha256 = runBinding(request, input, paths, outputRoot, steps, slugs);
  return {
    request,
    language,
    input,
    buildReceiptPath,
    paths,
    slugs,
    fixtureSources: inventory.sources,
    nativeFrameEvidence: nativeFrame?.pin,
    nativeEvidenceValue: nativeFrame?.evidence,
    buildProof: { stdoutPath: buildProof.stdoutPath },
    bindingSha256,
  };
}

function languagePaths(outputRoot: string, language: LanguageName): ManagedLanguagePaths {
  const workspace = path.join(outputRoot, language);
  const rasterAttempt = path.join(workspace, "candidate-raster-attempt");
  return {
    workspace,
    svgDirectory: path.join(workspace, "candidate-svg"),
    candidateFixtures: path.join(workspace, "canonical-nonempty-fixtures"),
    rasterAttempt,
    rasterPairs: path.join(workspace, "candidate-raster-pairs"),
    sessionConfig: path.join(workspace, "candidate-raster-session.json"),
    rasterEvidence: path.join(rasterAttempt, "raster-process-evidence.json"),
    rasterReceipt: path.join(rasterAttempt, "raster-production-receipt.json"),
    bindingConfig: path.join(workspace, "fresh-raster-comparison-binding.json"),
    comparisonDirectory: path.join(workspace, "comparison"),
  };
}

function initializeWorkspace(paths: ManagedLanguagePaths): void {
  fs.mkdirSync(paths.workspace, { mode: 0o700 });
  createEmptyDirectory(paths.svgDirectory);
  createEmptyDirectory(paths.rasterAttempt);
  createEmptyDirectory(paths.rasterPairs);
}

function runNativeFrameBuildProof(
  request: ManagedFullCompareRequest,
  language: LanguageName,
  input: ManagedFullCompareRequest["languages"]["en"],
  outputRoot: string,
  steps: ManagedStep[],
) {
  const capture = input.nativeFrameCapture;
  if (capture === undefined) {
    throw new Error("Native frame managed capture pins are missing");
  }
  assertNativeFrameHtmlValidator(capture, "before");
  const result = runStep(
    request,
    outputRoot,
    steps,
    `${language}-native-frame-build-proof`,
    nativeFrameBuildProofArgv(
      request.tools.python.path,
      capture.buildProof.htmlOwnerRoot,
      capture,
    ),
    capture.buildProof.htmlOwnerRoot,
  );
  assertNativeFrameHtmlValidator(capture, "end");
  requireNativeFrameBuildFacts(
    parseChildJson<unknown>(result, "native frame build proof"),
    capture,
    request.tools.cargo.sha256,
  );
  return result;
}
