import { isDeepStrictEqual } from "node:util";
import { readPinnedLayeredOfficialPlan } from "./official-layered-raster-config";
import type { ManagedFullCompareRequest } from "./managed-full-compare-input-schema";
import { readPinnedRasterSessionConfig, RasterProductionSession } from "./raster-production-session";
import {
  validateHistoricalOfficialAdmission, verifiedHistoricalOfficialIdentities, type HistoricalOfficialKeys,
} from "./historical-official-admission";
import { planOfficialReferences } from "./historical-official-plan";
import { routeOfficialLayers } from "./layered-official-routing";
import { readPhysicalFile } from "./raster-comparison-file";

type Lane = ManagedFullCompareRequest["languages"]["en"];
type Pin = { path: string; sha256: string };

export function readOfficialRequestLayers(input: Lane) {
  const pin = input.officialLayerPlan;
  if (pin === undefined) {
    if (input.officialFreshTemplate !== undefined) throw new Error("Fresh official template requires a layered plan");
    return undefined;
  }
  const plan = readPinnedLayeredOfficialPlan(pin.path, pin.sha256);
  const { role } = plan.base;
  if (
    role.receiptPath !== input.officialReceipt.path || role.receiptSha256 !== input.officialReceipt.sha256 ||
    role.processEvidencePath !== input.officialProcessEvidence.path ||
    role.processEvidenceSha256 !== input.officialProcessEvidence.sha256 ||
    (plan.fresh === null) !== (input.officialFreshTemplate === undefined)
  ) {
    throw new Error("Layered official plan differs from the pinned lane");
  }
  return plan;
}

export function validateOfficialRequestLayers(
  request: ManagedFullCompareRequest,
  lane: Lane,
  expected: string[],
  keys: HistoricalOfficialKeys,
): boolean {
  const plan = readOfficialRequestLayers(lane);
  if (plan === undefined || lane.officialLayerPlan === undefined) return false;
  const { base, fresh, reuse, generate } = plan;
  const classify = expected.map((slug) => {
    const fixtureSha256 = keys.fixtureDigests.get(slug);
    if (fixtureSha256 === undefined) throw new Error(`Missing selected official fixture pin: ${slug}`);
    return { slug, fixtureSha256, mermaidJsSha256: keys.mermaidJsSha256,
      mermaidZenumlJsSha256: keys.mermaidZenumlJsSha256 };
  });
  const verified = verifiedHistoricalOfficialIdentities(request.repositoryRoot, base.role, base.inventory);
  if (!isDeepStrictEqual(planOfficialReferences(classify, verified), { reuse, generate })) {
    throw new Error("Layered official routing differs from current fixture and JS digests");
  }
  routeOfficialLayers(expected, { reuse, generate }, base.inventory, fresh?.inventory ?? []);
  requireTemplate(lane.officialTemplate, base.inventory, base.role.pairDirectory, "historical");
  const required = [lane.officialLayerPlan, lane.officialTemplate, lane.officialReceipt, lane.officialProcessEvidence];
  if (fresh !== null) {
    const template = lane.officialFreshTemplate;
    if (!template) throw new Error("Missing fresh official template");
    requireTemplate(template, fresh.inventory, fresh.role.pairDirectory, "fresh");
    validateHistoricalOfficialAdmission(request.repositoryRoot, fresh.role, fresh.inventory, keys);
    required.push(template, { path: fresh.role.receiptPath, sha256: fresh.role.receiptSha256 },
      { path: fresh.role.processEvidencePath, sha256: fresh.role.processEvidenceSha256 });
  }
  requireRegisteredPins(request.protectedRegistry, required);
  return true;
}

function requireTemplate(
  pin: Pin, inventory: string[], pairDirectory: string, source: "historical" | "fresh",
): void {
  const { options } = source === "historical"
    ? readPinnedRasterSessionConfig(pin.path, pin.sha256)
    : RasterProductionSession.fromPinnedConfig(pin.path, pin.sha256);
  if (options.role !== "official" || options.outputDir !== pairDirectory ||
      !isDeepStrictEqual(options.inventory, inventory)) {
    throw new Error("Official layer differs from its pinned producer template");
  }
}

function requireRegisteredPins(registry: Pin, required: Pin[]): void {
  const file = readPhysicalFile(registry.path);
  if (file.identity.canonical !== registry.path || file.identity.sha256 !== registry.sha256) {
    throw new Error("Official layer registry differs from its request pin");
  }
  const value = JSON.parse(file.bytes.toString("utf8"));
  if (value.schema !== "krr-protected-refs-successor-v1" ||
      !Array.isArray(value.refs) || value.physicalRefCount !== value.refs.length) {
    throw new Error("Layered official request requires the protected evidence registry");
  }
  const entries = new Map<string, string>();
  for (const item of value.refs) {
    const { path, sha256 } = item ?? {};
    if (typeof path !== "string" || typeof sha256 !== "string" || entries.has(path)) {
      throw new Error("Invalid or duplicate official layer registry reference");
    }
    entries.set(path, sha256);
  }
  if (required.some(({ path, sha256 }) => entries.get(path) !== sha256)) {
    throw new Error("Layered official evidence is not pinned in the protected registry");
  }
}
