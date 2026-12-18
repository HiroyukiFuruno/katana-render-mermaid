import path from "node:path";
import { z } from "zod";
import { comparisonRoleConfig } from "./raster-comparison-builder";
import { readPhysicalFile } from "./raster-comparison-file";
import type { RasterFileIdentity } from "./raster-production-binding";
import { routeOfficialLayers } from "./layered-official-routing";

const absolute = z.string().refine((value) => path.isAbsolute(value) && path.resolve(value) === value);
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const roleSchema = z.object({
  pairDirectory: absolute,
  receiptPath: absolute,
  receiptSha256: digest,
  processEvidencePath: absolute,
  processEvidenceSha256: digest,
}).strict();
const layerSchema = z.object({
  role: roleSchema,
  inventory: z.array(z.string()).min(1),
}).strict();
export const layeredOfficialPlanSchema = z.object({
  base: layerSchema,
  fresh: layerSchema.nullable(),
  reuse: z.array(z.string()),
  generate: z.array(z.string()),
}).strict();

export type LayeredOfficialPlanInput = z.infer<typeof layeredOfficialPlanSchema>;

export function readPinnedLayeredOfficialPlan(file: string, sha256: string): LayeredOfficialPlanInput {
  const pin = readPhysicalFile(file);
  if (pin.identity.canonical !== file || pin.identity.sha256 !== sha256) {
    throw new Error("Layered official plan differs from the external pin");
  }
  return layeredOfficialPlanSchema.parse(JSON.parse(pin.bytes.toString("utf8")));
}

export function buildLayeredOfficialRole(
  input: LayeredOfficialPlanInput,
  inventory: string[],
  root: string,
  pins: Map<string, RasterFileIdentity>,
) {
  const { base, fresh, reuse, generate } = layeredOfficialPlanSchema.parse(input);
  routeOfficialLayers(inventory, { reuse, generate }, base.inventory, fresh?.inventory ?? []);
  const build = (layer: typeof base) => ({
    directory: layer.role.pairDirectory,
    role: comparisonRoleConfig("official", layer.role, layer.inventory, root, pins),
  });
  return { base: build(base), fresh: fresh === null ? null : build(fresh), reuse, generate };
}
