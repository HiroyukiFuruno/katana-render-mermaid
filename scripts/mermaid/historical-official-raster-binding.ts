import { absolute, digest, keys, object, physicalFileIdentity } from "./raster-comparison-file";
import {
  parseRasterFileIdentity,
  parseRasterProductionReceipt,
  sameRasterFileIdentity,
  type RasterBindingRow,
  type RasterFileIdentity,
} from "./raster-production-binding";
import type { JsonInput } from "./raster-json-input";

export const HISTORICAL_OFFICIAL_SCHEMA =
  "katana-mermaid-historical-official-raster-comparison-v2";

export interface HistoricalOfficialJsAssetInput {
  mermaidJs: string;
  mermaidZenumlJs: string;
}

export interface HistoricalOfficialJsDigests {
  mermaidJsSha256: string;
  mermaidZenumlJsSha256: string;
}

export interface HistoricalOfficialReadContext {
  readObservedFile(filePath: string): Buffer;
}

export class HistoricalOfficialBindingState {
  private enabled = false;
  private rows = new Map<string, RasterBindingRow>();
  private digests: HistoricalOfficialJsDigests | null = null;

  load(context: HistoricalOfficialReadContext, receiptBytes: Buffer, assets: JsonInput): void {
    this.rows = new Map(
      parseRasterProductionReceipt(receiptBytes).rows.map((row) => [row.slug, row]),
    );
    this.digests = readHistoricalOfficialJsAssets(context, assets);
    this.enabled = true;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  row(slug: string): RasterBindingRow {
    if (!this.enabled) throw new Error("Historical official binding is not enabled");
    const row = this.rows.get(slug);
    if (row === undefined) throw new Error(`Missing historical official receipt row: ${slug}`);
    return row;
  }

  jsDigests(): HistoricalOfficialJsDigests {
    if (this.digests === null) throw new Error("Historical official JS assets are not enabled");
    return this.digests;
  }
}

export function pinHistoricalOfficialJsAssets(
  input: HistoricalOfficialJsAssetInput,
  pins: Map<string, RasterFileIdentity>,
): Record<keyof HistoricalOfficialJsAssetInput, RasterFileIdentity> {
  const assets = {
    mermaidJs: pinAsset(input.mermaidJs, pins),
    mermaidZenumlJs: pinAsset(input.mermaidZenumlJs, pins),
  };
  if (assets.mermaidJs.path === assets.mermaidZenumlJs.path)
    throw new Error("Historical official renderer assets must be distinct");
  return assets;
}

export function readHistoricalOfficialJsAssets(
  context: HistoricalOfficialReadContext,
  value: JsonInput,
): HistoricalOfficialJsDigests {
  const input = object(value, "historical official renderer assets");
  keys(input, ["mermaidJs", "mermaidZenumlJs"]);
  const mermaidJs = readAsset(context, input.mermaidJs);
  const mermaidZenumlJs = readAsset(context, input.mermaidZenumlJs);
  if (mermaidJs.path === mermaidZenumlJs.path)
    throw new Error("Historical official renderer assets must be distinct");
  return {
    mermaidJsSha256: mermaidJs.sha256,
    mermaidZenumlJsSha256: mermaidZenumlJs.sha256,
  };
}

function pinAsset(file: string, pins: Map<string, RasterFileIdentity>): RasterFileIdentity {
  const identity = physicalFileIdentity(absolute(file));
  const previous = pins.get(identity.path);
  if (previous !== undefined && !sameRasterFileIdentity(previous, identity))
    throw new Error(`Historical official renderer asset changed: ${identity.path}`);
  pins.set(identity.path, identity);
  return identity;
}

function readAsset(
  context: HistoricalOfficialReadContext,
  value: JsonInput,
): RasterFileIdentity {
  const declared = parseRasterFileIdentity(value);
  context.readObservedFile(declared.path);
  const actual = physicalFileIdentity(declared.path);
  if (!sameRasterFileIdentity(actual, declared))
    throw new Error(`Historical official renderer asset pin differs: ${declared.path}`);
  digest(declared.sha256);
  return actual;
}
