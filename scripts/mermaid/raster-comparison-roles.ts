import { isDeepStrictEqual } from "node:util";
import type { JsonInput } from "./raster-json-input";
import {
  digest,
  absolute,
  keys,
  object,
  positiveInteger,
  sameEndpointList,
  text,
} from "./raster-comparison-file";
import {
  parseRasterFileIdentity,
  parseRasterProductionReceipt,
  rasterSha256,
  sameRasterFileIdentity,
  rasterCaptureContext,
  type RasterBindingRow,
  type RasterEndpoint,
  type RasterFileIdentity,
  type RasterPairObservation,
  type RasterRole,
  type TrustedRasterInput,
} from "./raster-production-binding";
import { verifyLiveEndpointIdentities } from "./raster-comparison-role-endpoints";
import { rawHtmlSvgViewBoxSize } from "./svg-viewbox-size";

export const RAW_VIEWPORT_POLICY = "raw-svg-viewbox-viewport-before-assignment-v1";

export interface RoleBinding {
  receiptBytes: Buffer;
  trusted: TrustedRasterInput;
  endpoints: RasterEndpoint[];
  manifests: Array<{ slug: string; sha256: string }>;
  observations: Pick<RasterBindingRow, "slug" | "loadedSvgSha256" | "capture">[];
}

export interface RoleReadContext {
  readObservedFile(filePath: string): Buffer;
}
export function readRole(
  context: RoleReadContext,
  role: RasterRole,
  value: JsonInput,
  inventory: string[],
): RoleBinding {
  return readRoleWithEndpointPolicy(context, role, value, inventory, true);
}
// 過去の公式証跡だけは、生成時のendpointを現在のファイルとして再読込しない。
export function readHistoricalOfficialRole(
  context: RoleReadContext,
  role: RasterRole,
  value: JsonInput,
  inventory: string[],
): RoleBinding {
  if (role !== "official") throw new Error("Historical raster role must be official");
  return readRoleWithEndpointPolicy(context, role, value, inventory, false);
}
function readRoleWithEndpointPolicy(
  context: RoleReadContext,
  role: RasterRole,
  value: JsonInput,
  inventory: string[],
  verifyLiveEndpoints: boolean,
): RoleBinding {
  const input = object(value, `${role} raster binding`);
  keys(input, [
    "receiptPath",
    "receiptSha256",
    "attempt",
    "nonce",
    "inventory",
    "observedEndpoints",
    "observedCaptures",
    "observedPairManifests",
    "browserProcess",
  ]);
  const receiptBytes = context.readObservedFile(absolute(input.receiptPath));
  const receiptSha256 = digest(input.receiptSha256);
  if (rasterSha256(receiptBytes) !== receiptSha256)
    throw new Error("Externally pinned raster receipt SHA mismatch");
  const receipt = parseRasterProductionReceipt(receiptBytes);
  const trusted: TrustedRasterInput = {
    receiptSha256,
    role,
    attempt: absolute(input.attempt),
    nonce: text(input.nonce),
    inventory,
  };
  if (
    !isDeepStrictEqual(input.inventory, inventory) ||
    receipt.role !== role ||
    receipt.attempt !== trusted.attempt ||
    receipt.nonce !== trusted.nonce ||
    !isDeepStrictEqual(receipt.inventory, inventory)
  ) {
    throw new Error("Trusted raster role/attempt/nonce/inventory differs");
  }
  if (!sameEndpointList(input.observedEndpoints, receipt.endpoints))
    throw new Error("Externally pinned raster endpoint observations differ");
  const observations = receipt.rows.map(({ slug, loadedSvgSha256, capture }) => ({
    slug,
    loadedSvgSha256,
    capture,
  }));
  if (!isDeepStrictEqual(input.observedCaptures, observations))
    throw new Error("Externally pinned raster capture observations differ");
  if (!Array.isArray(input.observedPairManifests))
    throw new Error("Missing externally pinned pair manifests");
  const manifests = input.observedPairManifests.map((entry: JsonInput) => {
    const row = object(entry, "trusted pair manifest");
    keys(row, ["slug", "sha256"]);
    return { slug: text(row.slug), sha256: digest(row.sha256) };
  });
  if (!isDeepStrictEqual(manifests.map((row) => row.slug), inventory))
    throw new Error("Externally pinned pair manifest inventory differs");
  requireBrowserProcess(input.browserProcess, receipt.endpoints);
  if (verifyLiveEndpoints) verifyLiveEndpointIdentities(context, receipt.endpoints);
  return { receiptBytes, trusted, endpoints: receipt.endpoints, observations, manifests };
}
export function validateRawViewport(
  pair: RasterPairObservation,
  context: ReturnType<typeof rasterCaptureContext>,
): void {
  if (context.captureResize !== RAW_VIEWPORT_POLICY) return;
  const size = rawHtmlSvgViewBoxSize(pair.sourceSvg.toString("utf8"));
  if (size === undefined) throw new Error(`Raw SVG viewBox missing: ${pair.slug}`);
  const expected = { width: Math.ceil(size.width) + 24, height: Math.ceil(size.height) + 24 };
  if (!isDeepStrictEqual(context.viewport, expected))
    throw new Error(`Raw SVG viewport differs from capture: ${pair.slug}`);
}

export function sameRoleCaptureContext(
  left: ReturnType<typeof rasterCaptureContext>,
  right: ReturnType<typeof rasterCaptureContext>,
): boolean {
  if (left.captureResize !== RAW_VIEWPORT_POLICY || right.captureResize !== RAW_VIEWPORT_POLICY)
    return isDeepStrictEqual(left, right);
  return isDeepStrictEqual({ ...left, viewport: null }, { ...right, viewport: null });
}

function requireBrowserProcess(value: JsonInput, endpoints: RasterEndpoint[]): void {
  const process = object(value, "trusted browser process closure");
  keys(process, [
    "pid",
    "startIdentity",
    "producerPid",
    "producerStartIdentity",
    "parentChain",
    "executable",
    "argv",
    "version",
    "beforeEndEqual",
    "producerExitCode",
    "reaped",
    "groupGone",
  ]);
  const pid = positiveInteger(process.pid);
  const producerPid = positiveInteger(process.producerPid);
  text(process.startIdentity);
  const producerStart = text(process.producerStartIdentity);
  if (pid === producerPid || !Array.isArray(process.parentChain) || process.parentChain.length === 0)
    throw new Error("Trusted browser has no producer ancestry");
  const parents = process.parentChain.map((entry: JsonInput) => {
    const parent = object(entry, "browser parent");
    keys(parent, ["pid", "startIdentity"]);
    return { pid: positiveInteger(parent.pid), startIdentity: text(parent.startIdentity) };
  });
  if (
    new Set(parents.map((row) => row.pid)).size !== parents.length ||
    parents.some((row) => row.pid === pid) ||
    !parents.some((row) => row.pid === producerPid && row.startIdentity === producerStart)
  )
    throw new Error("Trusted browser producer ancestry differs");
  const browser = endpoints.filter((row) => row.kind === "browser");
  const browserEndpoint = browser[0];
  let executable: RasterFileIdentity;
  try {
    executable = parseRasterFileIdentity(process.executable);
  } catch {
    throw new Error("Missing or inconsistent trusted browser process evidence");
  }
  if (
    browser.length !== 1 ||
    browserEndpoint === undefined ||
    !sameRasterFileIdentity(executable, browserEndpoint.end) ||
    process.version !== browserEndpoint.version ||
    !Array.isArray(process.argv) ||
    process.argv.length === 0 ||
    process.argv.some((entry: JsonInput) => typeof entry !== "string" || entry.length === 0) ||
    process.argv[0] !== browserEndpoint.end.path ||
    process.beforeEndEqual !== true ||
    process.producerExitCode !== 0 ||
    process.reaped !== true ||
    process.groupGone !== true
  )
    throw new Error("Missing or inconsistent trusted browser process evidence");
}
