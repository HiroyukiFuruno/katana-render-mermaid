import fs from "node:fs";
import path from "node:path";
import { type Fixture, FixtureRepository } from "./diagram_update_fixtures";
import { fileSha256 } from "./mermaid-pair-manifest";
import { sameFileRecords, verifyNativeBuildReceipt } from "./native-build-receipt";
import { captureCodePins } from "./native-render-provenance-pins";
import { renderFixtures } from "./native-render-provenance-render";
import type { NativeRenderProvenanceOptions as Options } from "./native_render_provenance_options";
import {
  assertDirectoryWithoutSymlink,
  assertFreshDirectory,
  assertRegularFile,
  matchesGlob,
} from "./native-render-provenance-files";

export async function run(input: Options) {
  const prepared = prepareRender(input);
  fs.mkdirSync(input.outputDir, { recursive: true });
  assertDirectoryWithoutSymlink(input.outputDir, "native renderer output directory");
  const rendered = prepared.fixtures.filter(
    (fixture) => (fixture.originalFenceSource ?? "").trim() !== "",
  );
  const skippedEmpty = prepared.fixtures
    .filter((fixture) => (fixture.originalFenceSource ?? "").trim() === "")
    .map((fixture) => ({ slug: fixture.slug, reason: "empty captured fence body" }));
  const renderedResult = await renderFixtures(
    rendered,
    input,
    prepared.build,
    input.renderConcurrency,
  );
  const rows = renderedResult.rows;
  const afterBuild = verifyNativeBuildReceipt(input.buildReceipt, input.binary, input.runtime);
  const afterCodePins = captureCodePins();
  const codeStable = sameFileRecords(prepared.beforeCodePins, afterCodePins);
  const success =
    codeStable &&
    afterBuild.receiptSha256 === prepared.build.receiptSha256 &&
    afterBuild.sourceDigest === prepared.build.sourceDigest &&
    rows.length === rendered.length &&
    rows.every(
      (row) =>
        row.exitStatus === 0 &&
        row.spawnError === null &&
        row.renderError === null &&
        row.inputMarkdownSha256 === row.inputMarkdownSha256After &&
        row.outputSvgSha256 !== null,
    ) &&
    renderedResult.errors.length === 0;
  const receipt = {
    schema: "katana-mermaid-native-render-bindings-v1",
    diagnosticOnly: true,
    accepted: false,
    formalAccepted: false,
    referenceMode: "strictVendorOriginal",
    referenceScope: "formal",
    workingDirectory: process.cwd(),
    sourceParserPath: path.relative(process.cwd(), prepared.sourceParserPath),
    sourceParserSha256Before: prepared.sourceParserSha256,
    sourceParserSha256After: fileSha256(prepared.sourceParserPath),
    effectiveVendorConfigObserved: false,
    vendorCacheBranchObserved: false,
    externalRuntimeConfigObserved: false,
    binaryPath: input.binary,
    binarySha256Before: prepared.build.binarySha256,
    binarySha256: prepared.build.binarySha256,
    binarySha256After: fileSha256(input.binary),
    runtimePath: input.runtime,
    runtimeSha256:
      prepared.build.runtimeAssetPins.find((item) => item.path === input.runtime)?.sha256 ?? "",
    sourceManifestPath: prepared.build.sourceManifestPath,
    sourceManifestSha256: prepared.build.sourceManifestSha256,
    sourceDigest: prepared.build.sourceDigest,
    sourceFileCount: prepared.build.sourceFileCount,
    sourceCurrentPins: prepared.build.sourceFiles,
    codePins: prepared.beforeCodePins,
    buildReceiptPath: prepared.build.receiptPath,
    buildReceiptSha256: prepared.build.receiptSha256,
    cargoLockPath: prepared.build.cargoLockPath,
    cargoLockSha256: prepared.build.cargoLockSha256,
    runtimeAssetPins: prepared.build.runtimeAssetPins,
    fixturesDir: input.fixturesDir,
    fixtureGlob: input.fixtureGlob,
    expectedFenceCount: prepared.fixtures.length,
    expectedNonemptyCount: rendered.length,
    skippedEmpty,
    outputCount: rows.length,
    renderConcurrency: input.renderConcurrency,
    errors: renderedResult.errors,
    status: success ? "completed" : "failed",
    rows,
  };
  const receiptPath = path.join(
    input.outputDir,
    success ? "render-bindings.json" : "render-bindings.failed.json",
  );
  fs.writeFileSync(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`, { flag: "wx" });
  if (!success)
    throw new Error(
      `Native renderer did not produce a complete strict source binding receipt: ${receiptPath}`,
    );
}

function prepareRender(input: Options) {
  assertDirectoryWithoutSymlink(input.fixturesDir, "native renderer fixture directory");
  assertFreshDirectory(input.outputDir);
  assertRegularFile(input.binary, "native renderer binary");
  assertRegularFile(input.runtime, "native Mermaid runtime");
  if (
    input.binary !== fs.realpathSync(input.binary) ||
    input.runtime !== fs.realpathSync(input.runtime)
  ) {
    throw new Error("Native render binary and runtime paths must be canonical");
  }
  const build = verifyNativeBuildReceipt(input.buildReceipt, input.binary, input.runtime);
  if (input.binary !== build.binaryPath) {
    throw new Error("Native render executable differs from the validated build binary");
  }
  const beforeCodePins = captureCodePins();
  const sourceParserPath = path.resolve("src/bin/mermaid/diagram_source.rs");
  if (!build.sourceFiles.some((item) => item.path === sourceParserPath)) {
    throw new Error("Native build source manifest does not include the Mermaid source parser");
  }
  const fixtures = new FixtureRepository(input.fixturesDir)
    .list()
    .filter((fixture) => matchesGlob(fixture.fileName, input.fixtureGlob));
  validateFixtures(fixtures);
  return {
    build,
    beforeCodePins,
    sourceParserPath,
    sourceParserSha256: fileSha256(sourceParserPath),
    fixtures,
  };
}

function validateFixtures(fixtures: Fixture[]) {
  if (fixtures.length === 0) throw new Error("Native renderer fixture inventory is empty");
  const slugs = fixtures.map((fixture) => fixture.slug);
  if (new Set(slugs).size !== slugs.length) {
    throw new Error("Native renderer fixture slugs are not unique");
  }
  for (const fixture of fixtures) {
    assertRegularFile(fixture.filePath, `fixture source ${fixture.slug}`);
    if (
      (fixture.originalFenceSource ?? "").trim() !== "" &&
      fixture.canonicalSource === undefined
    ) {
      throw new Error(`Canonical Mermaid source is missing for ${fixture.slug}`);
    }
  }
}
