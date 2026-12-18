import fs from "node:fs";
import path from "node:path";
import {
  type ManagedFullCompareRequest,
  type PinnedInputs,
  validateFreshInputState,
} from "./managed-full-compare-input";
import type { ManagedStep } from "./managed-full-compare-language";
import { writeExclusive } from "./managed-full-compare-process";
import { fileSha256, sha256 } from "./mermaid-pair-manifest";
import { parseSourceManifest, sameFileRecords, verifyNativeBuildReceipt } from "./native-build-receipt";
import { captureNativeSourceManifest } from "./native-source-manifest";
import { physicalFileIdentity } from "./raster-comparison-binding";
import { type RasterFileIdentity, sameRasterFileIdentity } from "./raster-production-binding";
import type { LanguageResult, RunReceipt } from "./managed-full-compare-types";
import { assertCallerSourceBinding } from "./managed-full-compare-build";

export function verifyFinalState(
  request: ManagedFullCompareRequest,
  pins: PinnedInputs,
  requestPath: string,
  requestSha256: string,
  requestIdentity: RasterFileIdentity,
  sourceDigest: string,
  sourceFiles: ReturnType<typeof parseSourceManifest>["files"],
  buildReceiptPath: string,
  binaryPath: string,
): void {
  validateFreshInputState(request, pins);
  if (
    fileSha256(requestPath) !== requestSha256 ||
    !sameRasterFileIdentity(requestIdentity, physicalFileIdentity(requestPath))
  )
    throw new Error("Run request changed during execution");
  const currentSource = captureNativeSourceManifest(request.repositoryRoot);
  const build = verifyNativeBuildReceipt(
    buildReceiptPath,
    binaryPath,
    request.runtime.path,
    request.repositoryRoot,
  );
  assertCallerSourceBinding(build, sourceDigest, sourceFiles);
  if (
    !sameFileRecords(sourceFiles, currentSource.files) ||
    build.sourceDigest !== currentSource.digest
  ) {
    throw new Error("Current source or managed build receipt changed during comparison");
  }
}

export function readPinnedRequest(
  requestPath: string,
  expectedSha256: string,
): { bytes: Buffer; identity: RasterFileIdentity } {
  const canonical = path.resolve(requestPath);
  const stat = fs.lstatSync(requestPath);
  const bytes = fs.readFileSync(requestPath);
  if (
    !path.isAbsolute(requestPath) ||
    canonical !== requestPath ||
    stat.isSymbolicLink() ||
    !stat.isFile() ||
    fs.realpathSync(requestPath) !== requestPath ||
    !/^[a-f0-9]{64}$/.test(expectedSha256) ||
    sha256(bytes) !== expectedSha256 ||
    fileSha256(requestPath) !== expectedSha256
  ) {
    throw new Error("Run request must be an externally pinned canonical regular file");
  }
  const identity = physicalFileIdentity(requestPath);
  if (identity.sha256 !== expectedSha256) {
    throw new Error("Run request changed while it was being read");
  }
  return { bytes, identity };
}

export function createRunRoot(outputRoot: string): void {
  fs.mkdirSync(outputRoot, { mode: 0o700 });
  fs.mkdirSync(path.join(outputRoot, "logs"), { mode: 0o700 });
}

export function initialReceipt(
  requestPath: string,
  requestSha256: string,
  steps: ManagedStep[],
  languages: LanguageResult[],
  request: ManagedFullCompareRequest,
  sourceDigest: string,
  fileCount: number,
): RunReceipt {
  return {
    schema: "krr-mermaid-managed-full-run-v1",
    status: "failed",
    diagnosticOnly: false,
    accepted: false,
    request: { path: requestPath, sha256: requestSha256 },
    receiptPath: path.join(request.outputRoot, "receipt.json"),
    source: {
      path: request.sourceManifest.path,
      sha256: request.sourceManifest.sha256,
      digest: sourceDigest,
      fileCount,
    },
    buildReceipt: null,
    languages,
    steps,
    acceptance: { R01: false, R02: false },
    error: null,
  };
}

export function writeRunReceipt(outputRoot: string, receipt: RunReceipt): void {
  writeExclusive(path.join(outputRoot, "receipt.json"), receipt);
}
