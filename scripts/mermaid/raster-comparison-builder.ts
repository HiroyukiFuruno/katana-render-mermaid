import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import type { JsonInput, JsonObject } from "./raster-json-input";
import {
  absolute,
  digest,
  object,
  readPhysicalFile,
  text,
} from "./raster-comparison-file";
import {
  parseRasterProductionReceipt,
  sameRasterFileIdentity,
  type RasterFileIdentity,
  type RasterRole,
} from "./raster-production-binding";
import type { RasterRoleConfigInput } from "./raster-comparison-config";

export function comparisonRoleConfig(
  role: RasterRole,
  input: RasterRoleConfigInput,
  inventory: string[],
  root: string,
  pins: Map<string, RasterFileIdentity>,
) {
  const receiptInput = pinnedBuilderInput(input.receiptPath, input.receiptSha256, pins);
  const receipt = parseRasterProductionReceipt(receiptInput.bytes);
  const proofInput = pinnedBuilderInput(
    input.processEvidencePath,
    input.processEvidenceSha256,
    pins,
  );
  const proof = object(JSON.parse(proofInput.bytes.toString("utf8")), "raster process proof");
  if (
    proof.schema !== "krr-mermaid-raster-process-evidence-v1" ||
    proof.diagnosticOnly !== true ||
    proof.accepted !== false ||
    proof.descendantClosureProved !== false ||
    proof.role !== role ||
    receipt.role !== role ||
    proof.attempt !== receipt.attempt ||
    proof.nonce !== receipt.nonce ||
    !isDeepStrictEqual(receipt.inventory, inventory)
  )
    throw new Error("Raster process proof does not bind the requested producer");
  const proofReceipt = proofBuilderInput(proof.receipt, pins);
  if (!sameRasterFileIdentity(proofReceipt.identity, receiptInput.identity))
    throw new Error("Raster process proof receipt differs");
  const process = validatedBuilderProcess(proof, role, root, pins);
  const manifests = inventory.map((slug) => ({
    slug,
    sha256: pinnedBuilderInput(
      path.join(absolute(input.pairDirectory), `${slug}.pair.json`),
      undefined,
      pins,
    ).identity.sha256,
  }));
  return {
    receiptPath: receiptInput.identity.path,
    receiptSha256: receiptInput.identity.sha256,
    attempt: receipt.attempt,
    nonce: receipt.nonce,
    inventory,
    observedEndpoints: receipt.endpoints,
    observedCaptures: receipt.rows.map(({ slug, loadedSvgSha256, capture }) => ({
      slug,
      loadedSvgSha256,
      capture,
    })),
    observedPairManifests: manifests,
    browserProcess: process,
  };
}

function pinnedBuilderInput(
  file: string,
  expected: string | undefined,
  pins: Map<string, RasterFileIdentity>,
) {
  const canonical = absolute(file);
  const value = readPhysicalFile(canonical);
  if (expected !== undefined && value.identity.sha256 !== digest(expected))
    throw new Error(`Raster builder input SHA differs: ${file}`);
  const previous = pins.get(canonical);
  if (previous !== undefined && !sameRasterFileIdentity(previous, value.identity))
    throw new Error(`Raster builder input changed: ${file}`);
  pins.set(canonical, value.identity);
  return value;
}

function proofBuilderInput(value: JsonInput, pins: Map<string, RasterFileIdentity>) {
  const pin = object(value, "raster process input pin");
  if (Object.keys(pin).sort().join(",") !== "path,sha256,size")
    throw new Error("Unexpected raster binding fields");
  const read = pinnedBuilderInput(absolute(pin.path), digest(pin.sha256), pins);
  if (read.bytes.length !== pin.size) throw new Error("Raster process input size differs");
  return read;
}

function validatedBuilderProcess(
  proof: JsonObject,
  role: RasterRole,
  root: string,
  pins: Map<string, RasterFileIdentity>,
) {
  const owner = readProofObject(proof.ownerObservation, "raster owner", pins);
  const lifecycle = readProofObject(proof.lifecycle, "raster lifecycle", pins);
  const process = object(proof.browserProcess, "raster browser process");
  const identity = object(lifecycle.identity, "raster owned child");
  if (
    owner.actualExit !== 0 ||
    owner.reaped !== true ||
    owner.cwd !== root ||
    owner.label !== `mermaid-raster-${role}` ||
    !isDeepStrictEqual(owner.errors, []) ||
    lifecycle.exitCode !== 0 ||
    lifecycle.groupClosed !== true ||
    lifecycle.rawFdsClosed !== true ||
    lifecycle.failure !== null ||
    lifecycle.cleanupFailure !== null ||
    owner.pid !== identity.pid ||
    identity.processGroupId !== owner.pid ||
    identity.sessionId !== owner.pid ||
    process.producerPid !== owner.pid ||
    process.producerExitCode !== owner.actualExit ||
    process.reaped !== owner.reaped ||
    process.groupGone !== lifecycle.groupClosed
  )
    throw new Error("Raster producer exit/reap/group proof differs");
  const start = text(process.producerStartIdentity).match(/^(\d+)\.(\d{6})$/);
  if (start === null) throw new Error("Invalid raster producer start identity");
  const startUs = BigInt(start[1] as string) * 1_000_000n + BigInt(start[2] as string);
  if (
    startUs < builderNanoseconds(owner.startedNs) / 1000n ||
    startUs > builderNanoseconds(owner.endedNs) / 1000n
  )
    throw new Error("Raster producer identity is outside the owned spawn interval");
  validateBuilderBrowserObservations(proof, process, pins);
  const config = readProofObject(proof.config, "raster session input", pins);
  if (config.role !== role || config.attempt !== proof.attempt || config.nonce !== proof.nonce)
    throw new Error("Raster process session input differs");
  return process;
}

function readProofObject(
  value: JsonInput,
  label: string,
  pins: Map<string, RasterFileIdentity>,
): JsonObject {
  return object(JSON.parse(proofBuilderInput(value, pins).bytes.toString("utf8")), label);
}

function builderNanoseconds(value: JsonInput): bigint {
  const decimal = text(value);
  if (!/^(0|[1-9]\d{0,19})$/.test(decimal)) throw new Error("Invalid raster owner timestamp");
  return BigInt(decimal);
}

function validateBuilderBrowserObservations(
  proof: JsonObject,
  process: JsonObject,
  pins: Map<string, RasterFileIdentity>,
): void {
  if (!Array.isArray(proof.browserObservations) || proof.browserObservations.length !== 2)
    throw new Error("Raster process proof requires both live browser observations");
  const paths = new Set<string>();
  for (const pin of proof.browserObservations) {
    const input = proofBuilderInput(pin, pins);
    if (paths.has(input.identity.path)) throw new Error("Raster browser observation was reused");
    paths.add(input.identity.path);
    const value = readJsonObject(input.bytes, "live browser observation");
    const measured = object(value.osMeasurement, "browser OS measurement");
    const producer = object(measured.producer, "live producer");
    const browser = object(measured.browser, "live browser");
    if (
      value.schema !== "katana-own-browser-identity-observation-v1" ||
      value.role !== proof.role ||
      value.attempt !== proof.attempt ||
      value.nonce !== proof.nonce ||
      value.collectorExitCode !== 0 ||
      value.collectorReaped !== true ||
      measured.beforeEndEqual !== true ||
      producer.pid !== process.producerPid ||
      producer.startIdentity !== process.producerStartIdentity ||
      browser.pid !== process.pid ||
      browser.startIdentity !== process.startIdentity ||
      !isDeepStrictEqual(browser.argv, process.argv)
    )
      throw new Error("Live raster browser/producer observations differ");
  }
}

function readJsonObject(bytes: Buffer, label: string): JsonObject {
  return object(JSON.parse(bytes.toString("utf8")), label);
}
