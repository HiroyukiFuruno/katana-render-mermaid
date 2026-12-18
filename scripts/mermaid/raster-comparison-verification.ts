import {
  rasterCaptureContext,
  verifyRasterProductionBinding,
  type RasterPairObservation,
  type RasterRole,
} from "./raster-production-binding";
import {
  sameRoleCaptureContext,
  validateRawViewport,
  type RoleBinding,
} from "./raster-comparison-roles";

export function verifyRasterComparisonRole(
  role: RasterRole,
  pairs: RasterPairObservation[],
  getRole: (role: RasterRole) => RoleBinding,
  verifiedContexts: Map<string, ReturnType<typeof rasterCaptureContext>>,
): void {
  const value = getRole(role);
  verifyRasterProductionBinding(value.receiptBytes, value.trusted, pairs, value.endpoints);
  const contexts = pairs.map((pair) => rasterCaptureContext(pair.config, pair.capture));
  for (const [index, pair] of pairs.entries()) {
    const context = contexts[index];
    if (context === undefined) throw new Error("Missing verified capture context");
    validateRawViewport(pair, context);
    const other = verifiedContexts.get(
      `${role === "official" ? "candidate" : "official"}/${pair.slug}`,
    );
    if (other !== undefined && !sameRoleCaptureContext(other, context))
      throw new Error(`Actual role capture context mismatch: ${pair.slug}`);
  }
  for (const [index, pair] of pairs.entries()) {
    const context = contexts[index];
    if (context === undefined) throw new Error("Missing verified capture context");
    verifiedContexts.set(`${role}/${pair.slug}`, context);
  }
}
