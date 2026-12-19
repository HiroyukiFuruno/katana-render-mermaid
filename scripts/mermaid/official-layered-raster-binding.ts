import { isDeepStrictEqual } from "node:util";
import type { JsonInput } from "./raster-json-input";
import { absolute, keys, object, text } from "./raster-comparison-file";
import { readHistoricalOfficialRole, type RoleBinding } from "./raster-comparison-roles";
import type { RasterPairObservation, RasterBindingRow, rasterCaptureContext } from "./raster-production-binding";
import { historicalOfficialIdentity } from "./historical-official-reuse";
import { parsePairManifest } from "./mermaid-pair-json";
import { parseRasterProductionReceipt } from "./raster-production-binding";
import { type OfficialLayer, routeOfficialLayers } from "./layered-official-routing";
import { verifyOriginalOfficialRasterLayer, type OfficialLayerReads } from "./official-layer-verified-observations";
import path from "node:path";

export const LAYERED_OFFICIAL_RASTER_SCHEMA = "katana-mermaid-layered-official-raster-comparison-v3";

type CaptureContext = ReturnType<typeof rasterCaptureContext>;
type SelectedRow = { binding: RoleBinding; row: RasterBindingRow; observation: RasterPairObservation; context: CaptureContext };

function orderedStrings(value: JsonInput): string[] {
  if (!Array.isArray(value)) throw new Error("Invalid layered official inventory");
  return value.map((entry) => text(entry));
}

export function readLayeredOfficialBinding(
  context: OfficialLayerReads,
  value: JsonInput,
  inventory: string[],
) {
  const input = object(value, "layered official raster binding");
  keys(input, ["base", "fresh", "reuse", "generate"]);
  const reuse = orderedStrings(input.reuse);
  const generate = orderedStrings(input.generate);
  const base = readLayer(input.base);
  const fresh = input.fresh === null ? null : readLayer(input.fresh);
  if (fresh !== null && (fresh.directory === base.directory ||
      fresh.binding.receiptBytes.equals(base.binding.receiptBytes))) {
    throw new Error("Layered official receipts must be independent");
  }
  const routing = routeOfficialLayers(inventory, { reuse, generate }, base.inventory, fresh?.inventory ?? []);
  const opened = new Map<OfficialLayer, ReturnType<typeof verifyOriginalOfficialRasterLayer>>();
  if (reuse.length > 0 || base.inventory.length > 0) {
    opened.set("base", verifyOriginalOfficialRasterLayer(context, base));
  }
  if (fresh !== null) opened.set("fresh", verifyOriginalOfficialRasterLayer(context, fresh));

  const selected = new Map<string, SelectedRow>();
  for (const [slug, route] of routing) {
    const group = opened.get(route);
    const producer = route === "base" ? base : fresh;
    const row = group?.rows.get(slug);
    const observation = group?.observations.get(slug);
    const knownContext = group?.contexts.get(`official/${slug}`);
    if (!producer || !row || !observation || !knownContext) {
      throw new Error(`Missing selected official layer observation: ${slug}`);
    }
    const original = context.readObservedFile(path.join(producer.directory, `${slug}.pair.json`));
    const identity = historicalOfficialIdentity(parsePairManifest(original.toString("utf8")));
    const endpointFor = (name: string) => producer.binding.endpoints.find((endpoint) =>
      endpoint.name === name && endpoint.kind === "runtime")?.end.sha256;
    if (endpointFor("runtime-mermaid") !== identity.mermaidJsSha256 ||
        endpointFor("runtime-zenuml") !== identity.mermaidZenumlJsSha256) {
      throw new Error(`Official layer runtime differs from its producer: ${slug}`);
    }
    selected.set(slug, { binding: producer.binding, row, observation, context: knownContext });
  }
  return {
    get(slug: string): SelectedRow {
      const row = selected.get(slug);
      if (!row) throw new Error(`Missing selected official raster row: ${slug}`);
      return row;
    },
    verify(pairs: RasterPairObservation[], contexts: Map<string, CaptureContext>): void {
      if (!isDeepStrictEqual(pairs.map(({ slug }) => slug), inventory)) {
        throw new Error("Selected official raster inventory differs");
      }
      for (const pair of pairs) {
        const row = selected.get(pair.slug);
        if (!row || !isDeepStrictEqual(pair, row.observation)) {
          throw new Error(`Selected official raster bytes differ: ${pair.slug}`);
        }
      }
      for (const [slug, row] of selected) contexts.set(`official/${slug}`, row.context);
    },
  };

  function readLayer(layerInput: JsonInput) {
    const layer = object(layerInput, "independent official layer");
    keys(layer, ["directory", "role"]);
    const role = object(layer.role, "independent official role");
    const originalInventory = orderedStrings(role.inventory);
    const directory = absolute(layer.directory);
    const binding = readHistoricalOfficialRole(context, "official", role, originalInventory);
    if (parseRasterProductionReceipt(binding.receiptBytes).role !== "official") {
      throw new Error("Layered producer is not an independent official run");
    }
    return { inventory: originalInventory, directory, binding };
  }
}
