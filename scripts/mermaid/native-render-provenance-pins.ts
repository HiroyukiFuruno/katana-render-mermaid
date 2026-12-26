import fs from "node:fs";
import path from "node:path";
import { officialRendererSources } from "./official-renderer-sources";
import { fileSha256 } from "./mermaid-pair-manifest";
import { canonicalRegularFile, type FileRecord } from "./native-build-receipt";
import { sharedStrictSvgExternalImagesPaths } from "./strict-svg-external-images-provenance";

const CODE_PIN_RELATIVE_PATHS = [
  "Justfile",
  "scripts/mermaid/native-render-provenance.ts",
  "scripts/mermaid/native_render_provenance_options.ts",
  "scripts/mermaid/native-cli-process.ts",
  "scripts/mermaid/native-classic-capture.ts",
  "scripts/mermaid/native-build-receipt.ts",
  "scripts/mermaid/diagram_update_fixtures.ts",
  "scripts/mermaid/mermaid-pair-manifest.ts",
  "scripts/mermaid/mermaid-pair-files.ts",
  "scripts/mermaid/mermaid-pair-image.ts",
  "scripts/mermaid/mermaid-pair-json.ts",
  "scripts/mermaid/mermaid-pair-runtime-assets.ts",
  "scripts/mermaid/mermaid-pair-storage.ts",
  "scripts/mermaid/mermaid-pair-types.ts",
  ...officialRendererSources.map((name) => `scripts/mermaid/${name}`),
  "scripts/mermaid/official-renderer-provenance.ts",
  "scripts/mermaid/official-renderer-provenance-shared.ts",
  "scripts/mermaid/rasterize-svg-dir.ts",
  "scripts/mermaid/raster-comparison-binding.ts",
  "scripts/mermaid/raster-comparison-builder.ts",
  "scripts/mermaid/raster-comparison-config.ts",
  "scripts/mermaid/raster-comparison-file.ts",
  "scripts/mermaid/raster-comparison-physical-file.ts",
  "scripts/mermaid/raster-comparison-roles.ts",
  "scripts/mermaid/raster-comparison-role-endpoints.ts",
  "scripts/mermaid/raster-comparison-verification.ts",
  "scripts/mermaid/raster-production-binding.ts",
  "scripts/mermaid/raster-production-types.ts",
  "scripts/mermaid/raster-production-values.ts",
  "scripts/mermaid/raster-production-row.ts",
  "scripts/mermaid/raster-production-receipt.ts",
  "scripts/mermaid/reference-compare.ts",
  "scripts/mermaid/reference_pair_repository.ts",
  "scripts/mermaid/reference_pair_repository_binding.ts",
  "scripts/mermaid/reference_pair_repository_historical.ts",
  "scripts/mermaid/reference_pair_inventory_files.ts",
  "scripts/mermaid/reference_pair_repository_inventory.ts",
  "scripts/mermaid/reference_pair_repository_pair.ts",
  "scripts/mermaid/reference_pair_repository_provenance.ts",
  "scripts/mermaid/reference_pair_repository_raster.ts",
  "scripts/mermaid/reference_pair_repository_types.ts",
  "scripts/mermaid/reference_pair_repository_values.ts",
  "scripts/mermaid/rasterize-svg-browser-lifecycle.ts",
  "scripts/mermaid/rasterize-svg-capture.ts",
  "scripts/mermaid/rasterize-svg-cli.ts",
  "scripts/mermaid/rasterize-svg-core.ts",
  "scripts/mermaid/rasterize-svg-pair-config.ts",
  "scripts/mermaid/rasterize-svg-runtime-assets.ts",
  "scripts/mermaid/svg-fixture-repository.ts",
  "scripts/mermaid/normalize-comparison.ts",
  "scripts/mermaid/normalize-parallel.ts",
  "scripts/mermaid/normalize-worker.ts",
  "scripts/mermaid/native-render-provenance-attestation.ts",
  "scripts/mermaid/native-render-provenance-common.ts",
  "scripts/mermaid/native-render-provenance-files.ts",
  "scripts/mermaid/native-render-provenance-inventory.ts",
  "scripts/mermaid/native-render-provenance-pins.ts",
  "scripts/mermaid/native-render-provenance-receipt.ts",
  "scripts/mermaid/native-render-provenance-render.ts",
  "scripts/mermaid/native-render-provenance-row.ts",
  "scripts/mermaid/native-render-provenance-run.ts",
  "scripts/mermaid/native-render-provenance-types.ts",
  "scripts/mermaid/historical-official-reuse.ts",
  "scripts/mermaid/historical-official-plan.ts",
  "scripts/mermaid/layered-official-routing.ts",
  "scripts/mermaid/historical-official-admission.ts",
  "scripts/mermaid/historical-official-preflight.ts",
  "scripts/mermaid/historical-official-raster-binding.ts",
  ...sharedStrictSvgExternalImagesPaths(),
  "scripts/mermaid/svg-viewbox-size.ts",
];

export function captureCodePins(): FileRecord[] {
  return CODE_PIN_RELATIVE_PATHS.map((relativePath) =>
    currentFileRecord(path.resolve(relativePath)),
  );
}

function currentFileRecord(filePath: string): FileRecord {
  const canonicalPath = canonicalRegularFile(filePath, "current source pin");
  return {
    path: canonicalPath,
    sha256: fileSha256(canonicalPath),
    size: fs.statSync(canonicalPath).size,
  };
}
