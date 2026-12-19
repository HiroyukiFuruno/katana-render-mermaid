import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Fixture } from "./diagram_update_fixtures";
import { fileSha256, type JsonValue, parseJsonValue, sha256 } from "./mermaid-pair-manifest";
import { canonicalRegularFile, type NativeBuildReceiptSummary } from "./native-build-receipt";
import { spawnNativeCli } from "./native-cli-process";
import { type NativeRenderBatchResult, renderNativeFixtureBatch } from "./native-render-batch";
import { validateCliAttestation } from "./native-render-provenance-attestation";
import { record, scalarString } from "./native-render-provenance-common";
import { safeFileSha256 } from "./native-render-provenance-files";
import { nativeRenderArgv, sourceAdapterPolicy } from "./native-render-provenance-row";
import type { NativeRenderRow } from "./native-render-provenance-types";
import type { NativeRenderProvenanceOptions as Options } from "./native_render_provenance_options";

export async function renderFixtures(
  fixtures: Fixture[],
  input: Options,
  build: NativeBuildReceiptSummary,
  concurrency: 1 | 2,
): Promise<{ rows: NativeRenderRow[]; errors: string[] }> {
  const batch = await renderNativeFixtureBatch(fixtures, concurrency, async (fixture) => {
    const row = await renderFixture(fixture, input, build);
    return { row, renderError: row.renderError } satisfies NativeRenderBatchResult;
  });
  return {
    rows: batch.results.flatMap(({ result }) => (result.row === null ? [] : [result.row])),
    errors: batch.errors,
  };
}

async function renderFixture(
  fixture: Fixture,
  input: Options,
  build: NativeBuildReceiptSummary,
): Promise<NativeRenderRow> {
  if (fixture.originalFenceSource === undefined || fixture.canonicalSource === undefined) {
    throw new Error(`Native render source is incomplete for ${fixture.slug}`);
  }
  const canonicalBytes = Buffer.from(fixture.canonicalSource, "utf8");
  const sourceParserPath = path.resolve("src/bin/mermaid/diagram_source.rs");
  const sourceParserPin = build.sourceFiles.find((item) => item.path === sourceParserPath);
  if (sourceParserPin === undefined) {
    throw new Error("Native build source manifest does not include the Mermaid source parser");
  }
  const markdownPath = path.resolve(fixture.filePath);
  const inputPath = path.join(input.outputDir, `${fixture.slug}.request.mmd`);
  const outputPath = path.join(input.outputDir, `${fixture.slug}.svg`);
  const stdoutPath = path.join(input.outputDir, `${fixture.slug}.stdout.log`);
  const stderrPath = path.join(input.outputDir, `${fixture.slug}.stderr.log`);
  const attestationPath = path.join(input.outputDir, `${fixture.slug}.cli-attestation.json`);
  const outputDirectory = fs.realpathSync(input.outputDir);
  const tempRoot = fs.realpathSync(
    fs.mkdtempSync(path.join(outputDirectory, `${fixture.slug}.tmp-`)),
  );
  const token = randomUUID();
  fs.writeFileSync(inputPath, canonicalBytes, { flag: "wx" });
  const inputSha256 = fileSha256(inputPath);
  const inputMarkdownSha256 = fileSha256(markdownPath);
  const argv = nativeRenderArgv(
    input.binary,
    inputPath,
    outputPath,
    input.runtime,
    attestationPath,
    token,
  );
  const child = await spawnNativeCli(input.binary, argv, stdoutPath, stderrPath, tempRoot);
  const outputSvgSha256 = safeFileSha256(outputPath);
  const cliAttestationSha256 = safeFileSha256(attestationPath);
  let cliActualRenderInput: JsonValue | null = null;
  let actualRenderSourceSha256: string | null = null;
  let attestedTempDir: string | null = null;
  let renderError: string | null = null;
  if (
    child.pid === null ||
    child.exitStatus !== 0 ||
    child.signal !== null ||
    child.spawnError !== null ||
    outputSvgSha256 === null
  ) {
    renderError = "Owned native CLI did not exit successfully with an SVG output";
  } else {
    try {
      validateCliAttestation(
        attestationPath,
        {
          cliAttemptToken: token,
          pid: child.pid,
          inputPath,
          inputSha256,
          binarySha256: build.binarySha256,
          runtimeSha256: fileSha256(input.runtime),
          outputSvgSha256,
          cliAttestationSha256,
          actualRenderSourceSha256: sha256(canonicalBytes),
          tempRoot,
        },
        canonicalBytes,
        outputPath,
        input.runtime,
        input.binary,
      );
      const attestation = record(
        parseJsonValue(fs.readFileSync(attestationPath, "utf8"), "CLI render attestation"),
        "CLI render attestation",
      );
      actualRenderSourceSha256 = scalarString(
        attestation.actualRenderSourceSha256,
        "actual source SHA",
      );
      attestedTempDir = scalarString(attestation.tempDir, "CLI temporary directory");
      cliActualRenderInput = attestation.actualRenderInput ?? null;
    } catch (error) {
      renderError = error instanceof Error ? error.message : String(error);
    }
  }
  const stdoutSha256 = fileSha256(stdoutPath);
  const stderrSha256 = fileSha256(stderrPath);
  return {
    slug: fixture.slug,
    markdownPath,
    inputMarkdownSha256,
    inputPath,
    inputSha256,
    inputSha256After: safeFileSha256(inputPath) ?? "",
    originalFenceSourceSha256: sha256(Buffer.from(fixture.originalFenceSource, "utf8")),
    canonicalSourceSha256: sha256(canonicalBytes),
    sourceAdapterPolicy: sourceAdapterPolicy(fixture),
    sourceParserSha256Before: sourceParserPin.sha256,
    sourceParserSha256After: fileSha256(sourceParserPath),
    binaryPath: input.binary,
    binarySha256Before: build.binarySha256,
    binarySha256: build.binarySha256,
    binarySha256After: build.binarySha256,
    runtimePath: input.runtime,
    runtimeSha256: fileSha256(input.runtime),
    buildReceiptSha256: build.receiptSha256,
    cliAttemptToken: token,
    argv,
    pid: child.pid,
    exitStatus: child.exitStatus,
    signal: child.signal,
    spawnError: child.spawnError,
    stdoutPath: path.basename(stdoutPath),
    stdoutSha256,
    stderrPath: path.basename(stderrPath),
    stderrSha256,
    outputPath: path.basename(outputPath),
    outputSvgSha256,
    inputMarkdownSha256After: fileSha256(markdownPath),
    cliAttestationPath: path.basename(attestationPath),
    cliAttestationSha256,
    tempRoot,
    attestedTempDir,
    actualRenderSourceSha256,
    cliActualRenderInput,
    renderError,
  };
}
