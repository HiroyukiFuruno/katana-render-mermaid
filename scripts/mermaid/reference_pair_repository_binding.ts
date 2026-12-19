import fs from "node:fs";
import path from "node:path";
import { RasterComparisonBinding } from "./raster-comparison-binding";
import type { ReferencePairRepositoryState } from "./reference_pair_repository_types";

export function initializeRasterProduction(
  state: ReferencePairRepositoryState,
  expected: string[],
): void {
  const { options } = state;
  const configPath = options.rasterBindingConfigPath;
  const configSha256 = options.rasterBindingConfigSha256;
  if (configPath === undefined || configSha256 === undefined) {
    throw new Error("Strict comparison has no externally pinned raster production bindings");
  }
  for (const directory of [
    options.officialDir,
    options.katanaDir,
    options.katanaSvgDir ?? options.katanaDir,
  ]) {
    const relative = path.relative(fs.realpathSync(directory), fs.realpathSync(configPath));
    if (
      relative === "" ||
      (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative))
    ) {
      throw new Error("Trusted raster comparison config must be outside producer output directories");
    }
  }
  const binding = RasterComparisonBinding.read(configPath, configSha256, expected);
  binding.requireRepositoryRoot(fs.realpathSync(process.cwd()));
  const svgDirectory = options.katanaSvgDir ?? options.katanaDir;
  binding.readObservedFile(path.join(svgDirectory, "render-bindings.json"));
  state.rasterBinding = binding;
}
