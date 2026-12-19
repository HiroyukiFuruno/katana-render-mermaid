import { validatePair } from "./reference_pair_repository_pair";
import {
  assertExactPairInventory,
  buildPair,
  inventory,
  loadNativeBindings,
} from "./reference_pair_repository_inventory";
import {
  assertRasterInputsUnchanged,
  validateRasterProduction,
} from "./reference_pair_repository_raster";
import { initializeRasterProduction } from "./reference_pair_repository_binding";
import type { CliParsedOptions } from "./reference_compare_options";
import type {
  MermaidFixtureInventory,
  ReferencePair,
  ReferencePairRepositoryState,
} from "./reference_pair_repository_types";

export type {
  MermaidFixtureInventory,
  ReferencePair,
} from "./reference_pair_repository_types";
export {
  validateStrictCaptureContext,
  validateStrictOfficialSourceProvenance,
} from "./reference_pair_repository_provenance";

export class ReferencePairRepository {
  private state: ReferencePairRepositoryState;

  constructor(options: CliParsedOptions) {
    this.state = {
      options,
      nativeBindings: new Map(),
      rasterBinding: null,
      rasterInventory: [],
    };
  }

  list(inventoryResult = this.inventory()): ReferencePair[] {
    this.state.rasterBinding = null;
    this.state.rasterInventory = [];
    try {
      return this.loadPairs(inventoryResult);
    } catch (error) {
      this.state.rasterBinding = null;
      this.state.rasterInventory = [];
      throw error;
    }
  }

  private loadPairs(inventoryResult: MermaidFixtureInventory): ReferencePair[] {
    const { options } = this.state;
    if (options.referenceMode === "strictVendorOriginal") {
      assertExactPairInventory(
        options.officialDir,
        inventoryResult.expected,
        "official",
      );
      assertExactPairInventory(
        options.katanaDir,
        inventoryResult.expected,
        "candidate",
      );
      loadNativeBindings(this.state, inventoryResult.expected);
      initializeRasterProduction(this.state, inventoryResult.expected);
    }
    const pairs = inventoryResult.expected.map((slug) =>
      buildPair(options, `${slug}.png`),
    );
    const verified = pairs.map((pair) => validatePair(this.state, pair));
    if (options.referenceMode === "strictVendorOriginal") {
      validateRasterProduction(this.state, inventoryResult.expected, verified);
    }
    if (pairs.length === 0)
      throw new Error("Mermaid comparison has no expected nonempty fixtures");
    return pairs;
  }

  assertRasterInputsUnchanged() {
    assertRasterInputsUnchanged(this.state);
  }

  inventory(): MermaidFixtureInventory {
    return inventory(this.state.options);
  }
}
