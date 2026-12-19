import fs from "node:fs";
import path from "node:path";
import { fileSha256, parseJsonValue, sha256 } from "./mermaid-pair-manifest";
import type { Fixture } from "./diagram_update_fixtures";
import type { NativeBuildReceiptSummary } from "./native-build-receipt";
import { validateCliAttestation } from "./native-render-provenance-attestation";
import type { NativeRenderReceipt, NativeRenderRow } from "./native-render-provenance-types";
import {
  isSha256,
  isSafeSibling,
  record,
  sameCliFileRecord,
  scalarString,
  validateFixtureTempDirectory,
} from "./native-render-provenance-common";

export function nativeRenderArgv(
  binary: string,
  input: string,
  output: string,
  runtime: string,
  attestation: string,
  token: string,
): string[] {
  return [
    binary,
    "mermaid",
    "render",
    "--input",
    input,
    "--output",
    output,
    "--runtime",
    runtime,
    "--input-format",
    "diagram-source",
    "--render-attestation",
    attestation,
    "--attempt-token",
    token,
  ];
}

export function sourceAdapterPolicy(fixture: Fixture): string {
  return fixture.fenceLanguage === "zenuml" ? "zenuml-prefix-v1" : "mermaid-fence-lines-v1";
}

export function validateNativeRow(
  receipt: NativeRenderReceipt,
  build: NativeBuildReceiptSummary,
  row: NativeRenderRow,
  fixture: Fixture,
  renderedSvg: Buffer,
  bindingsDirectory: string,
) {
  if (fixture.originalFenceSource === undefined || fixture.canonicalSource === undefined) {
    throw new Error(`Native render source is incomplete for ${fixture.slug}`);
  }
  const canonicalBytes = Buffer.from(fixture.canonicalSource, "utf8");
  const markdownPath = path.resolve(fixture.filePath);
  const inputPath = path.join(bindingsDirectory, `${fixture.slug}.request.mmd`);
  const outputPath = path.join(bindingsDirectory, `${fixture.slug}.svg`);
  const stdoutPath = path.join(bindingsDirectory, row.stdoutPath);
  const stderrPath = path.join(bindingsDirectory, row.stderrPath);
  const attestationPath = path.join(bindingsDirectory, `${fixture.slug}.cli-attestation.json`);
  validateFixtureTempDirectory(row, bindingsDirectory);
  if (row.cliAttestationPath !== path.basename(attestationPath)) {
    throw new Error(`Native render attestation path differs for ${fixture.slug}`);
  }
  const expectedArgv = nativeRenderArgv(
    receipt.binaryPath,
    inputPath,
    outputPath,
    receipt.runtimePath,
    attestationPath,
    row.cliAttemptToken,
  );
  if (
    receipt.status !== "completed" ||
    receipt.referenceMode !== "strictVendorOriginal" ||
    receipt.referenceScope !== "formal" ||
    receipt.workingDirectory !== path.resolve(process.cwd()) ||
    receipt.formalAccepted !== false ||
    receipt.diagnosticOnly !== true ||
    receipt.accepted !== false ||
    receipt.effectiveVendorConfigObserved !== false ||
    receipt.vendorCacheBranchObserved !== false ||
    receipt.externalRuntimeConfigObserved !== false ||
    receipt.expectedFenceCount < receipt.expectedNonemptyCount ||
    receipt.outputCount !== receipt.expectedNonemptyCount ||
    receipt.rows.length !== receipt.expectedNonemptyCount ||
    receipt.buildReceiptSha256 !== build.receiptSha256 ||
    receipt.sourceDigest !== build.sourceDigest ||
    receipt.binaryPath !== build.binaryPath ||
    receipt.binarySha256 !== build.binarySha256 ||
    receipt.binarySha256Before !== build.binarySha256 ||
    receipt.binarySha256After !== build.binarySha256 ||
    receipt.runtimePath !== path.resolve(receipt.runtimePath) ||
    row.markdownPath !== markdownPath ||
    row.inputMarkdownSha256 !== fileSha256(markdownPath) ||
    row.inputMarkdownSha256After !== fileSha256(markdownPath) ||
    row.inputPath !== inputPath ||
    row.inputSha256 !== sha256(canonicalBytes) ||
    row.inputSha256After !== sha256(canonicalBytes) ||
    row.originalFenceSourceSha256 !== sha256(Buffer.from(fixture.originalFenceSource, "utf8")) ||
    row.canonicalSourceSha256 !== sha256(canonicalBytes) ||
    row.sourceAdapterPolicy !== sourceAdapterPolicy(fixture) ||
    receipt.sourceParserPath !==
      path.relative(
        process.cwd(),
        path.resolve("src/bin/mermaid/diagram_source.rs"),
      ) ||
    receipt.sourceParserSha256Before !==
      fileSha256(path.resolve("src/bin/mermaid/diagram_source.rs")) ||
    receipt.sourceParserSha256After !== receipt.sourceParserSha256Before ||
    row.sourceParserSha256Before !== receipt.sourceParserSha256Before ||
    row.sourceParserSha256After !== receipt.sourceParserSha256After ||
    row.binaryPath !== receipt.binaryPath ||
    row.binarySha256Before !== receipt.binarySha256 ||
    row.binarySha256 !== receipt.binarySha256 ||
    row.binarySha256After !== receipt.binarySha256 ||
    row.runtimePath !== receipt.runtimePath ||
    row.runtimeSha256 !== receipt.runtimeSha256 ||
    row.buildReceiptSha256 !== receipt.buildReceiptSha256 ||
    row.outputPath !== `${fixture.slug}.svg` ||
    row.argv.join("\0") !== expectedArgv.join("\0") ||
    row.pid === null ||
    row.exitStatus !== 0 ||
    row.signal !== null ||
    row.spawnError !== null ||
    row.renderError !== null ||
    row.outputSvgSha256 !== sha256(renderedSvg) ||
    !isSha256(row.stdoutSha256) ||
    !isSha256(row.stderrSha256) ||
    !isSafeSibling(stdoutPath, bindingsDirectory) ||
    !isSafeSibling(stderrPath, bindingsDirectory) ||
    !fs.existsSync(stdoutPath) ||
    !fs.existsSync(stderrPath) ||
    fileSha256(stdoutPath) !== row.stdoutSha256 ||
    fileSha256(stderrPath) !== row.stderrSha256 ||
    fileSha256(outputPath) !== row.outputSvgSha256 ||
    fileSha256(inputPath) !== row.inputSha256 ||
    fileSha256(attestationPath) !== row.cliAttestationSha256
  ) {
    throw new Error(
      `Native render binding does not match current source/output for ${fixture.slug}`,
    );
  }
  validateCliAttestation(
    attestationPath,
    row,
    canonicalBytes,
    outputPath,
    receipt.runtimePath,
    receipt.binaryPath,
  );
  const attestation = record(
    parseJsonValue(fs.readFileSync(attestationPath, "utf8"), "CLI render attestation"),
    "CLI render attestation",
  );
  if (row.attestedTempDir !== scalarString(attestation.tempDir, "CLI temporary directory")) {
    throw new Error(
      `Native render binding has an unbound CLI temporary directory for ${fixture.slug}`,
    );
  }
}
