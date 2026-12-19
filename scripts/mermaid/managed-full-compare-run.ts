import {
  parseManagedFullCompareRequest,
  validatePinnedInputs,
} from "./managed-full-compare-input";
import {
  managedLanguageRunner,
  runLanguageComparisons,
  validateOfficialBaselines,
} from "./managed-full-compare-aggregation";
import { buildNativeCli } from "./managed-full-compare-build";
import { requireFullScoreAcceptance } from "./managed-full-compare-results";
import {
  createRunRoot,
  initialReceipt,
  readPinnedRequest,
  verifyFinalState,
  writeRunReceipt,
} from "./managed-full-compare-state";
import type { LanguageResult, RunReceipt } from "./managed-full-compare-types";
import { fileSha256 } from "./mermaid-pair-manifest";
import { parseSourceManifest, sameFileRecords } from "./native-build-receipt";
import { captureNativeSourceManifest } from "./native-source-manifest";
import type { ManagedStep } from "./managed-full-compare-language";
import { traceFailure } from "./score-diagnostics";

export async function runManagedFullComparison(
  requestPath: string,
  requestSha256: string,
): Promise<RunReceipt> {
  const requestFile = readPinnedRequest(requestPath, requestSha256);
  const request = parseManagedFullCompareRequest(
    JSON.parse(requestFile.bytes.toString("utf8")) as unknown,
  );
  const pins = validatePinnedInputs(request);
  const expectedSource = parseSourceManifest(request.sourceManifest.path);
  const sourceBefore = captureNativeSourceManifest(request.repositoryRoot);
  if (!sameFileRecords(expectedSource.files, sourceBefore.files)) {
    throw new Error("Current managed source differs from the caller-pinned source manifest");
  }
  createRunRoot(request.outputRoot);
  const steps: ManagedStep[] = [];
  const languages: LanguageResult[] = [];
  const receipt = initialReceipt(
    requestPath,
    requestSha256,
    steps,
    languages,
    request,
    expectedSource.digest,
    expectedSource.files.length,
  );
  try {
    validateOfficialBaselines(request, pins);
    const build = buildNativeCli(request, expectedSource.digest, expectedSource.files, steps);
    receipt.buildReceipt = { path: build.receiptPath, sha256: fileSha256(build.receiptPath) };
    await runLanguageComparisons(
      managedLanguageRunner(request, build.receiptPath, build.binaryPath, steps, pins),
      () =>
        verifyFinalState(
          request,
          pins,
          requestPath,
          requestSha256,
          requestFile.identity,
          expectedSource.digest,
          expectedSource.files,
          build.receiptPath,
          build.binaryPath,
        ),
      (result) => languages.push(result),
    );
    verifyFinalState(
      request,
      pins,
      requestPath,
      requestSha256,
      requestFile.identity,
      expectedSource.digest,
      expectedSource.files,
      build.receiptPath,
      build.binaryPath,
    );
    requireFullScoreAcceptance(languages);
    receipt.status = "completed";
    receipt.accepted = true;
    receipt.acceptance = { R01: true, R02: true };
  } catch (error) {
    traceFailure("run", error);
    receipt.status = "failed";
    receipt.error = error instanceof Error ? error.message : String(error);
  }
  writeRunReceipt(request.outputRoot, receipt);
  return receipt;
}
