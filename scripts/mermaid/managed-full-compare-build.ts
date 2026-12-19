import path from "node:path";
import type { ManagedFullCompareRequest } from "./managed-full-compare-input";
import type { ManagedStep } from "./managed-full-compare-language";
import { parseChildJson, requireCommandSuccess, runManagedCommand } from "./managed-full-compare-process";
import { parseSourceManifest, sameFileRecords, verifyNativeBuildReceipt } from "./native-build-receipt";
import { mermaidOwnerProfile } from "./owner-profile";

interface BuildResponse {
  receipt: string;
}

export function buildNativeCli(
  request: ManagedFullCompareRequest,
  sourceDigest: string,
  sourceFiles: ReturnType<typeof parseSourceManifest>["files"],
  steps: ManagedStep[],
): { receiptPath: string; binaryPath: string } {
  const argv = [
    request.tools.python.path,
    "scripts/mermaid/produce_native_cli_build_receipt.py",
    "--root",
    request.repositoryRoot,
    "--expected-source",
    request.sourceManifest.path,
    "--expected-source-sha256",
    request.sourceManifest.sha256,
    "--protected-registry",
    request.protectedRegistry.path,
    "--protected-registry-sha256",
    request.protectedRegistry.sha256,
    "--cargo",
    request.tools.cargo.path,
    "--rustc",
    request.tools.rustc.path,
    "--runtime",
    request.runtime.path,
  ];
  const result = runManagedCommand(
    request.outputRoot,
    "native-cli-build",
    argv,
    request.repositoryRoot,
    { kind: "python3", ...request.tools.python },
  );
  steps.push({
    label: result.label,
    argv: result.argv,
    cwd: result.cwd,
    stdoutPath: result.stdoutPath,
    stderrPath: result.stderrPath,
    exitPath: result.exitPath,
    actualExitCode: result.exitCode,
    signal: result.signal,
    spawnError: result.spawnError,
  });
  requireCommandSuccess(result);
  const response = parseChildJson<BuildResponse>(result, "managed native build producer");
  const summary = verifyNativeBuildReceipt(
    response.receipt,
    managedFrozenBinaryPath(response.receipt),
    request.runtime.path,
    request.repositoryRoot,
  );
  assertCallerSourceBinding(summary, sourceDigest, sourceFiles);
  return { receiptPath: response.receipt, binaryPath: summary.binaryPath };
}

export function managedFrozenBinaryPath(receiptPath: string): string {
  return path.join(path.dirname(receiptPath), "frozen", mermaidOwnerProfile.binaryName);
}

export function assertCallerSourceBinding(
  summary: Pick<
    ReturnType<typeof verifyNativeBuildReceipt>,
    "sourceManifestSha256" | "sourceDigest" | "sourceFiles"
  >,
  sourceDigest: string,
  sourceFiles: ReturnType<typeof parseSourceManifest>["files"],
): void {
  if (summary.sourceDigest !== sourceDigest || !sameFileRecords(summary.sourceFiles, sourceFiles)) {
    throw new Error("Managed native build receipt does not bind the caller-pinned source");
  }
}
