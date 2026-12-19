import type { VerifiedNativeRenderBinding } from "./native-render-provenance";
import type { RasterComparisonBinding } from "./raster-comparison-binding";
import type { CliParsedOptions } from "./reference_compare_options";

export interface ReferencePair {
  slug: string;
  officialPath: string;
  katanaPath: string;
  officialSvgPath: string;
  katanaSvgPath: string;
}

export interface MermaidFixtureInventory {
  contract:
    | "explicit-fixture-directory-and-glob"
    | "observed-official-png-subset";
  expected: string[];
  scored: string[];
  skippedEmpty: Array<{ slug: string; reason: string }>;
}

export interface ReferencePairRepositoryState {
  options: CliParsedOptions;
  nativeBindings: Map<string, VerifiedNativeRenderBinding>;
  rasterBinding: RasterComparisonBinding | null;
  rasterInventory: string[];
}
