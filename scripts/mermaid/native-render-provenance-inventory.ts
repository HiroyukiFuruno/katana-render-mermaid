import fs from "node:fs";
import path from "node:path";
import type { Fixture } from "./diagram_update_fixtures";
import { fileSha256, parseJsonValue } from "./mermaid-pair-manifest";
import {
  canonicalRegularFile,
  type FileRecord,
  type NativeBuildReceiptSummary,
  sameFileRecords,
  verifyNativeBuildReceipt,
} from "./native-build-receipt";
import { captureCodePins } from "./native-render-provenance-pins";
import { parseReceipt } from "./native-render-provenance-receipt";
import type {
  NativeRenderReceipt,
  NativeRenderRow,
  VerifiedNativeRenderBinding,
} from "./native-render-provenance-types";
import { validateNativeRow } from "./native-render-provenance-row";
import { assertDirectoryWithoutSymlink, assertRegularFile } from "./native-render-provenance-files";

export function requireNativeRenderBinding(
  bindingsPath: string,
  fixture: Fixture,
  renderedSvg: Buffer,
): { receiptSha256: string; row: NativeRenderRow; receipt: NativeRenderReceipt } {
  if (fixture.originalFenceSource === undefined || fixture.canonicalSource === undefined) {
    throw new Error(`Native render source is incomplete for ${fixture.slug}`);
  }
  if (!fs.existsSync(bindingsPath) || fs.lstatSync(bindingsPath).isSymbolicLink()) {
    throw new Error(`Native render bindings are missing or unsafe: ${bindingsPath}`);
  }
  const parsed = parseJsonValue(fs.readFileSync(bindingsPath, "utf8"), "native render bindings");
  const receipt = parseReceipt(parsed);
  const current = verifyReceiptPins(receipt);
  const row = receipt.rows.find((candidate) => candidate.slug === fixture.slug);
  if (row === undefined) throw new Error(`Native render binding is missing ${fixture.slug}`);
  validateNativeRow(receipt, current, row, fixture, renderedSvg, path.dirname(bindingsPath));
  return { receiptSha256: fileSha256(bindingsPath), row, receipt };
}

export function requireNativeRenderInventory(
  bindingsPath: string,
  fixtures: Fixture[],
  svgDirectory: string,
): Map<string, VerifiedNativeRenderBinding> {
  assertDirectoryWithoutSymlink(svgDirectory, "native render SVG directory");
  if (
    path.resolve(bindingsPath) !== path.join(path.resolve(svgDirectory), "render-bindings.json") ||
    !fs.existsSync(bindingsPath) ||
    fs.lstatSync(bindingsPath).isSymbolicLink() ||
    !fs.lstatSync(bindingsPath).isFile()
  ) {
    throw new Error("Native render bindings must be a regular file beside the source SVGs");
  }
  const receiptSha256 = fileSha256(bindingsPath);
  const parsed = parseJsonValue(fs.readFileSync(bindingsPath, "utf8"), "native render bindings");
  const receipt = parseReceipt(parsed);
  const current = verifyReceiptPins(receipt);
  const nonempty = fixtures.filter((fixture) => (fixture.originalFenceSource ?? "").trim() !== "");
  const emptySlugs = fixtures
    .filter((fixture) => (fixture.originalFenceSource ?? "").trim() === "")
    .map((fixture) => fixture.slug)
    .sort();
  const skippedSlugs = receipt.skippedEmpty.map((item) => item.slug).sort();
  for (const fixture of fixtures) {
    assertRegularFile(fixture.filePath, `fixture source ${fixture.slug}`);
  }
  const expectedSlugs = nonempty.map((fixture) => fixture.slug).sort();
  const actualSlugs = receipt.rows.map((row) => row.slug).sort();
  if (
    receipt.expectedFenceCount !== fixtures.length ||
    receipt.expectedNonemptyCount !== nonempty.length ||
    receipt.rows.length !== nonempty.length ||
    JSON.stringify(emptySlugs) !== JSON.stringify(skippedSlugs) ||
    receipt.skippedEmpty.some((item) => item.reason !== "empty captured fence body") ||
    JSON.stringify(expectedSlugs) !== JSON.stringify(actualSlugs)
  ) {
    throw new Error("Native render bindings do not cover the exact fixture inventory");
  }
  const bindings = new Map<string, VerifiedNativeRenderBinding>();
  for (const fixture of nonempty) {
    const svgPath = path.join(svgDirectory, `${fixture.slug}.svg`);
    if (!fs.existsSync(svgPath) || fs.lstatSync(svgPath).isSymbolicLink()) {
      throw new Error(`Native render SVG is missing or unsafe: ${svgPath}`);
    }
    const row = receipt.rows.find((candidate) => candidate.slug === fixture.slug);
    if (row === undefined) throw new Error(`Native render binding is missing ${fixture.slug}`);
    validateNativeRow(receipt, current, row, fixture, fs.readFileSync(svgPath), svgDirectory);
    if (
      fileSha256(bindingsPath) !== receiptSha256 ||
      path.basename(row.outputPath) !== `${fixture.slug}.svg`
    ) {
      throw new Error(`Native render binding path or receipt changed for ${fixture.slug}`);
    }
    bindings.set(fixture.slug, { receiptSha256, row, receipt });
  }
  if (fileSha256(bindingsPath) !== receiptSha256) {
    throw new Error("Native render bindings changed during inventory verification");
  }
  return bindings;
}

function verifyReceiptPins(receipt: NativeRenderReceipt): NativeBuildReceiptSummary {
  const build = verifyNativeBuildReceipt(
    receipt.buildReceiptPath,
    receipt.binaryPath,
    receipt.runtimePath,
  );
  if (
    build.receiptSha256 !== receipt.buildReceiptSha256 ||
    build.sourceManifestPath !== receipt.sourceManifestPath ||
    build.sourceManifestSha256 !== receipt.sourceManifestSha256 ||
    build.sourceDigest !== receipt.sourceDigest ||
    build.sourceFileCount !== receipt.sourceFileCount ||
    build.binarySha256 !== receipt.binarySha256 ||
    build.cargoLockPath !== receipt.cargoLockPath ||
    build.cargoLockSha256 !== receipt.cargoLockSha256 ||
    !sameFileRecords(build.sourceFiles, receipt.sourceCurrentPins) ||
    !sameFileRecords(captureCodePins(), receipt.codePins) ||
    JSON.stringify(build.runtimeAssetPins) !== JSON.stringify(receipt.runtimeAssetPins)
  ) {
    throw new Error("Native render bindings differ from the current native build receipt");
  }
  for (const pin of receipt.sourceCurrentPins)
    verifyCurrentFileRecord(pin, "native source code pin");
  return build;
}

function verifyCurrentFileRecord(item: FileRecord, label: string) {
  const actualPath = canonicalRegularFile(item.path, label);
  if (
    actualPath !== item.path ||
    fs.statSync(actualPath).size !== item.size ||
    fileSha256(actualPath) !== item.sha256
  ) {
    throw new Error(`${label} changed after native rendering`);
  }
}
