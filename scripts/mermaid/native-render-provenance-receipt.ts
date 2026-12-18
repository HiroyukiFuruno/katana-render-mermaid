import type { JsonValue } from "./mermaid-pair-manifest";
import type { NativeRenderReceipt, NativeRenderRow } from "./native-render-provenance-types";
import {
  fileRecordArray,
  nullableJsonValue,
  nullableNumber,
  nullableString,
  numberField,
  record,
  stringArray,
  stringField,
} from "./native-render-provenance-common";

export function parseReceipt(value: JsonValue): NativeRenderReceipt {
  const root = record(value, "receipt");
  if (
    root.schema !== "katana-mermaid-native-render-bindings-v1" ||
    root.status !== "completed" ||
    root.referenceMode !== "strictVendorOriginal" ||
    root.referenceScope !== "formal" ||
    root.diagnosticOnly !== true ||
    root.accepted !== false ||
    root.formalAccepted !== false ||
    root.effectiveVendorConfigObserved !== false ||
    root.vendorCacheBranchObserved !== false ||
    root.externalRuntimeConfigObserved !== false ||
    (root.renderConcurrency !== 1 && root.renderConcurrency !== 2) ||
    !Array.isArray(root.errors) ||
    root.errors.length !== 0 ||
    !Array.isArray(root.rows) ||
    !Array.isArray(root.skippedEmpty)
  ) {
    throw new Error("Native render bindings have an unsupported schema or status");
  }
  const rows = root.rows.map((value) => {
    const row = record(value, "row");
    return {
      slug: stringField(row, "slug"),
      markdownPath: stringField(row, "markdownPath"),
      inputMarkdownSha256: stringField(row, "inputMarkdownSha256"),
      inputPath: stringField(row, "inputPath"),
      inputSha256: stringField(row, "inputSha256"),
      inputSha256After: stringField(row, "inputSha256After"),
      originalFenceSourceSha256: stringField(row, "originalFenceSourceSha256"),
      canonicalSourceSha256: stringField(row, "canonicalSourceSha256"),
      sourceAdapterPolicy: stringField(row, "sourceAdapterPolicy"),
      sourceParserSha256Before: stringField(row, "sourceParserSha256Before"),
      sourceParserSha256After: stringField(row, "sourceParserSha256After"),
      binaryPath: stringField(row, "binaryPath"),
      binarySha256Before: stringField(row, "binarySha256Before"),
      binarySha256: stringField(row, "binarySha256"),
      binarySha256After: stringField(row, "binarySha256After"),
      runtimePath: stringField(row, "runtimePath"),
      runtimeSha256: stringField(row, "runtimeSha256"),
      buildReceiptSha256: stringField(row, "buildReceiptSha256"),
      cliAttemptToken: stringField(row, "cliAttemptToken"),
      argv: stringArray(row.argv),
      pid: nullableNumber(row, "pid"),
      exitStatus: nullableNumber(row, "exitStatus"),
      signal: nullableString(row, "signal"),
      spawnError: nullableString(row, "spawnError"),
      stdoutPath: stringField(row, "stdoutPath"),
      stdoutSha256: stringField(row, "stdoutSha256"),
      stderrPath: stringField(row, "stderrPath"),
      stderrSha256: stringField(row, "stderrSha256"),
      outputPath: stringField(row, "outputPath"),
      outputSvgSha256: nullableString(row, "outputSvgSha256"),
      inputMarkdownSha256After: stringField(row, "inputMarkdownSha256After"),
      cliAttestationPath: stringField(row, "cliAttestationPath"),
      cliAttestationSha256: nullableString(row, "cliAttestationSha256"),
      tempRoot: stringField(row, "tempRoot"),
      attestedTempDir: nullableString(row, "attestedTempDir"),
      actualRenderSourceSha256: nullableString(row, "actualRenderSourceSha256"),
      cliActualRenderInput: nullableJsonValue(row.cliActualRenderInput),
      renderError: nullableString(row, "renderError"),
    } satisfies NativeRenderRow;
  });
  const skippedEmpty = root.skippedEmpty.map((value) => {
    const item = record(value, "empty fixture");
    return { slug: stringField(item, "slug"), reason: stringField(item, "reason") };
  });
  if (new Set(rows.map((row) => row.slug)).size !== rows.length) {
    throw new Error("Native render bindings contain duplicate slugs");
  }
  if (rows.some((row) => row.attestedTempDir !== row.tempRoot)) {
    throw new Error("Native render bindings contain an unbound CLI temporary directory");
  }
  if (new Set(rows.map((row) => row.tempRoot)).size !== rows.length) {
    throw new Error("Native render bindings contain duplicate CLI temporary directories");
  }
  return {
    schema: root.schema,
    status: root.status,
    diagnosticOnly: true,
    accepted: false,
    referenceMode: root.referenceMode,
    referenceScope: root.referenceScope,
    workingDirectory: stringField(root, "workingDirectory"),
    formalAccepted: false,
    effectiveVendorConfigObserved: false,
    vendorCacheBranchObserved: false,
    externalRuntimeConfigObserved: false,
    expectedFenceCount: numberField(root, "expectedFenceCount"),
    expectedNonemptyCount: numberField(root, "expectedNonemptyCount"),
    outputCount: numberField(root, "outputCount"),
    sourceManifestPath: stringField(root, "sourceManifestPath"),
    sourceManifestSha256: stringField(root, "sourceManifestSha256"),
    sourceDigest: stringField(root, "sourceDigest"),
    sourceFileCount: numberField(root, "sourceFileCount"),
    sourceParserPath: stringField(root, "sourceParserPath"),
    sourceParserSha256Before: stringField(root, "sourceParserSha256Before"),
    sourceParserSha256After: stringField(root, "sourceParserSha256After"),
    sourceCurrentPins: fileRecordArray(root.sourceCurrentPins, "source current pins"),
    codePins: fileRecordArray(root.codePins, "native code pins"),
    buildReceiptPath: stringField(root, "buildReceiptPath"),
    buildReceiptSha256: stringField(root, "buildReceiptSha256"),
    cargoLockPath: stringField(root, "cargoLockPath"),
    cargoLockSha256: stringField(root, "cargoLockSha256"),
    binaryPath: stringField(root, "binaryPath"),
    binarySha256Before: stringField(root, "binarySha256Before"),
    binarySha256: stringField(root, "binarySha256"),
    binarySha256After: stringField(root, "binarySha256After"),
    runtimePath: stringField(root, "runtimePath"),
    runtimeSha256: stringField(root, "runtimeSha256"),
    runtimeAssetPins: fileRecordArray(root.runtimeAssetPins, "runtime asset pins"),
    skippedEmpty,
    renderConcurrency: root.renderConcurrency,
    errors: stringArray(root.errors),
    rows,
  };
}
