import fs from "node:fs";
import path from "node:path";
import { fileSha256, parseJsonValue, sha256 } from "./mermaid-pair-manifest";
import {
  CLASSIC_CLI_ATTESTATION_SCOPE,
  LEGACY_CLI_ATTESTATION_SCOPE,
  verifyNativeClassicCapture,
} from "./native-classic-capture";
import type { CliAttestationExpected } from "./native-render-provenance-types";
import {
  cliFileRecord,
  defaultRenderInputOptions,
  nullableString,
  record,
  sameCliFileRecord,
  sameJsonValue,
  scalarNumber,
  scalarString,
} from "./native-render-provenance-common";

export function validateCliAttestation(
  attestationPath: string,
  row: CliAttestationExpected,
  canonicalBytes: Buffer,
  outputPath: string,
  runtimePath: string,
  binaryPath: string,
) {
  if (!fs.existsSync(attestationPath) || fs.lstatSync(attestationPath).isSymbolicLink()) {
    throw new Error(`CLI render attestation is missing or unsafe: ${attestationPath}`);
  }
  const parsed = parseJsonValue(fs.readFileSync(attestationPath, "utf8"), "CLI render attestation");
  const cli = record(parsed, "CLI render attestation");
  const input = cliFileRecord(cli.input, "CLI input", row.inputPath);
  const runtime = cliFileRecord(cli.runtime, "CLI runtime", runtimePath);
  const executable = cliFileRecord(cli.executable, "CLI executable", binaryPath);
  const artifacts = record(cli.artifacts, "CLI artifacts");
  const artifactDir = path.join(
    path.dirname(attestationPath),
    `${path.basename(attestationPath, ".json")}.artifacts`,
  );
  const rawInput = cliFileRecord(
    artifacts.rawInput,
    "raw input artifact",
    path.join(artifactDir, "raw-input.bin"),
  );
  const renderSource = cliFileRecord(
    artifacts.renderSource,
    "render source artifact",
    path.join(artifactDir, "request-source.mmd"),
  );
  const renderInput = cliFileRecord(
    artifacts.renderInput,
    "render input artifact",
    path.join(artifactDir, "render-input.json"),
  );
  const outputArtifact = cliFileRecord(
    artifacts.output,
    "output artifact",
    path.join(artifactDir, "output.svg"),
  );
  const actualRenderInput = record(cli.actualRenderInput, "actual RenderInput");
  const bindingsBefore = record(cli.bindingsBefore, "pre-render CLI bindings");
  const bindingsAfter = record(cli.bindingsAfter, "post-render CLI bindings");
  const runtimeMetadata = record(cli.runtimeMetadata, "CLI runtime metadata");
  const declaredRuntime = record(runtimeMetadata.declaredRuntime, "declared runtime");
  const profile = record(runtimeMetadata.profile, "CLI profile");
  const diagnostics = record(cli.diagnostics, "CLI diagnostics");
  const declaredRuntimeName = scalarString(declaredRuntime.name, "declared runtime name");
  const declaredRuntimeVersion = scalarString(declaredRuntime.version, "declared runtime version");
  const declaredRuntimeChecksum = nullableString(declaredRuntime, "checksum");
  const profileId = scalarString(profile.id, "CLI profile id");
  nullableString(profile, "description");
  const output = cliFileRecord(cli.output, "CLI output", outputPath);
  const tempDir = scalarString(cli.tempDir, "CLI temporary directory");
  const hasClassicCapture = Object.hasOwn(artifacts, "classicCapture");
  if (hasClassicCapture) {
    verifyNativeClassicCapture(artifacts.classicCapture, artifactDir, canonicalBytes, [
      input,
      runtime,
      executable,
      output,
      rawInput,
      renderSource,
      renderInput,
      outputArtifact,
    ]);
  }
  if (
    scalarString(cli.schema, "schema") !== "katana-native-render-attestation-v1" ||
    scalarString(cli.status, "status") !== "output-written" ||
    cli.accepted !== false ||
    cli.actualExit !== null ||
    cli.requiresExternalExitEvidence !== true ||
    scalarString(cli.cwd, "CLI cwd") !== path.resolve(process.cwd()) ||
    scalarString(cli.scope, "CLI attestation scope") !==
      (hasClassicCapture ? CLASSIC_CLI_ATTESTATION_SCOPE : LEGACY_CLI_ATTESTATION_SCOPE) ||
    scalarString(cli.cliVersion, "CLI version").length === 0 ||
    !path.isAbsolute(tempDir) ||
    path.resolve(tempDir) !== tempDir ||
    fs.realpathSync(tempDir) !== tempDir ||
    (row.tempRoot !== undefined && tempDir !== row.tempRoot) ||
    declaredRuntimeName.length === 0 ||
    declaredRuntimeVersion.length === 0 ||
    declaredRuntimeChecksum !== runtime.sha256 ||
    profileId.length === 0 ||
    !Array.isArray(diagnostics.warnings) ||
    diagnostics.warnings.some((warning: unknown) => typeof warning !== "string") ||
    !Array.isArray(diagnostics.errors) ||
    diagnostics.errors.some((error: unknown) => typeof error !== "string") ||
    scalarString(cli.attemptToken, "attempt token") !== row.cliAttemptToken ||
    scalarNumber(cli.pid, "CLI pid") !== row.pid ||
    scalarString(cli.inputFormat, "CLI input format") !== "diagram-source" ||
    scalarString(cli.actualRenderSourceSha256, "actual source SHA") !== sha256(canonicalBytes) ||
    scalarString(actualRenderInput.kind, "RenderInput kind") !== "Mermaid" ||
    scalarString(actualRenderInput.source, "RenderInput source") !==
      canonicalBytes.toString("utf8") ||
    !defaultRenderInputOptions(actualRenderInput) ||
    !sameCliFileRecord(
      cliFileRecord(bindingsBefore.input, "pre-render input", input.path),
      input,
    ) ||
    !sameCliFileRecord(
      cliFileRecord(bindingsAfter.input, "post-render input", input.path),
      input,
    ) ||
    !sameCliFileRecord(
      cliFileRecord(bindingsBefore.runtime, "pre-render runtime", runtime.path),
      runtime,
    ) ||
    !sameCliFileRecord(
      cliFileRecord(bindingsAfter.runtime, "post-render runtime", runtime.path),
      runtime,
    ) ||
    !sameCliFileRecord(
      cliFileRecord(bindingsBefore.executable, "pre-render executable", executable.path),
      executable,
    ) ||
    !sameCliFileRecord(
      cliFileRecord(bindingsAfter.executable, "post-render executable", executable.path),
      executable,
    ) ||
    input.path !== row.inputPath ||
    input.sha256 !== row.inputSha256 ||
    runtime.path !== runtimePath ||
    runtime.sha256 !== row.runtimeSha256 ||
    executable.path !== binaryPath ||
    executable.sha256 !== row.binarySha256 ||
    output.path !== outputPath ||
    output.sha256 !== row.outputSvgSha256 ||
    rawInput.sha256 !== sha256(canonicalBytes) ||
    renderSource.sha256 !== sha256(canonicalBytes) ||
    outputArtifact.sha256 !== row.outputSvgSha256 ||
    fs.readFileSync(rawInput.path).compare(canonicalBytes) !== 0 ||
    fs.readFileSync(renderSource.path).compare(canonicalBytes) !== 0 ||
    fs.readFileSync(outputArtifact.path).compare(fs.readFileSync(outputPath)) !== 0 ||
    !sameJsonValue(
      parseJsonValue(fs.readFileSync(renderInput.path, "utf8"), "serialized RenderInput"),
      actualRenderInput,
    ) ||
    row.actualRenderSourceSha256 !== cli.actualRenderSourceSha256 ||
    row.cliAttestationSha256 !== fileSha256(attestationPath)
  ) {
    throw new Error("CLI render attestation does not prove the fixed canonical source/output");
  }
}
