import type { OfficialReferencePlan } from "./historical-official-plan";

export type OfficialLayer = "base" | "fresh";

function slugSet(values: readonly string[], label: string): Set<string> {
  const result = new Set<string>();
  for (const slug of values) {
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(slug) || result.has(slug)) {
      throw new Error(`Invalid or duplicate ${label} slug`);
    }
    result.add(slug);
  }
  return result;
}

// receiptごとの独立検証は呼出側で行い、ここでは現在の採用先だけを決める。
export function routeOfficialLayers(
  desired: readonly string[],
  plan: OfficialReferencePlan,
  baseInventory: readonly string[],
  freshInventory: readonly string[],
): Map<string, OfficialLayer> {
  const wanted = slugSet(desired, "desired");
  const reuse = slugSet(plan.reuse, "reuse");
  const generate = slugSet(plan.generate, "generate");
  const base = slugSet(baseInventory, "base");
  const fresh = slugSet(freshInventory, "fresh");
  if (
    wanted.size === 0 ||
    reuse.size + generate.size !== wanted.size ||
    [...reuse].some((slug) => !wanted.has(slug) || generate.has(slug) || !base.has(slug)) ||
    [...generate].some((slug) => !wanted.has(slug) || !fresh.has(slug)) ||
    fresh.size !== generate.size
  ) {
    throw new Error("Official layer inventory does not match the reuse plan");
  }
  return new Map<string, OfficialLayer>(
    desired.map((slug): [string, OfficialLayer] => [slug, reuse.has(slug) ? "base" : "fresh"]),
  );
}
