import fs from "node:fs";
import path from "node:path";
import { FixtureRepository } from "./diagram_update_fixtures";
import { requireNativeRenderInventory } from "./native-render-provenance";
import type { CliParsedOptions } from "./reference_compare_options";
import type {
  MermaidFixtureInventory,
  ReferencePair,
  ReferencePairRepositoryState,
} from "./reference_pair_repository_types";
export { assertExactPairInventory } from "./reference_pair_inventory_files";

export function buildPair(
  options: CliParsedOptions,
  fileName: string,
): ReferencePair {
  const slug = path.basename(fileName, ".png");
  return {
    slug,
    officialPath: path.join(options.officialDir, fileName),
    katanaPath: path.join(options.katanaDir, fileName),
    officialSvgPath: path.join(options.officialDir, `${slug}.svg`),
    katanaSvgPath: path.join(
      options.katanaSvgDir ?? options.katanaDir,
      `${slug}.svg`,
    ),
  };
}

export function inventory(options: CliParsedOptions): MermaidFixtureInventory {
  if (
    options.referenceMode === "strictVendorOriginal" &&
    (options.fixturesDir === undefined || options.fixtureGlob === undefined)
  ) {
    throw new Error(
      "Strict formal comparison requires explicit fixture directory and glob",
    );
  }
  if (options.fixturesDir !== undefined && options.fixtureGlob !== undefined) {
    const fixtures = new FixtureRepository(options.fixturesDir)
      .list()
      .filter((fixture) =>
        matchesGlob(fixture.fileName, options.fixtureGlob as string),
      );
    if (fixtures.length === 0) {
      throw new Error(
        "Mermaid fixture inventory is empty for the supplied directory and glob",
      );
    }
    const skippedEmpty = fixtures
      .filter((fixture) => isEmptyFixture(fixture.originalFenceSource ?? ""))
      .map((fixture) => ({
        slug: fixture.slug,
        reason: "empty Mermaid source",
      }));
    const expected = fixtures
      .filter((fixture) => !isEmptyFixture(fixture.originalFenceSource ?? ""))
      .map((fixture) => fixture.slug)
      .sort();
    return {
      contract: "explicit-fixture-directory-and-glob",
      expected,
      scored: expected,
      skippedEmpty,
    };
  }
  if (options.fixturesDir !== undefined || options.fixtureGlob !== undefined) {
    throw new Error(
      "Mermaid full inventory requires both --fixtures-dir and --fixture-glob",
    );
  }
  const expected = fs
    .readdirSync(options.officialDir)
    .filter((fileName) => fileName.endsWith(".png"))
    .map((fileName) => path.basename(fileName, ".png"))
    .sort();
  return {
    contract: "observed-official-png-subset",
    expected,
    scored: expected,
    skippedEmpty: [],
  };
}

export function loadNativeBindings(
  state: ReferencePairRepositoryState,
  expected: string[],
) {
  const { options } = state;
  if (options.fixturesDir === undefined || options.fixtureGlob === undefined) {
    throw new Error(
      "Strict native render binding requires explicit fixture inventory",
    );
  }
  const fixtureRepository = new FixtureRepository(options.fixturesDir);
  const fixtures = fixtureRepository
    .list()
    .filter((fixture) =>
      matchesGlob(fixture.fileName, options.fixtureGlob ?? ""),
    );
  const expectedFromSource = fixtures
    .filter((fixture) => !isEmptyFixture(fixture.originalFenceSource ?? ""))
    .map((fixture) => fixture.slug)
    .sort();
  if (
    JSON.stringify(expectedFromSource) !== JSON.stringify([...expected].sort())
  ) {
    throw new Error(
      "Strict native render inventory differs from the source fixture inventory",
    );
  }
  const svgDirectory = options.katanaSvgDir ?? options.katanaDir;
  state.nativeBindings = requireNativeRenderInventory(
    path.join(svgDirectory, "render-bindings.json"),
    fixtures,
    svgDirectory,
  );
}

export function isEmptyFixture(source: string): boolean {
  return source.trim().length === 0;
}

function matchesGlob(fileName: string, glob: string): boolean {
  const escaped = glob
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*")
    .replace(/\?/g, ".");
  return new RegExp(`^${escaped}$`).test(fileName);
}
