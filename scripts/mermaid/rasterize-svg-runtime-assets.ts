import path from "node:path";
import { officialRendererSources } from "./official-renderer-sources";
import { fileURLToPath } from "node:url";
import { sharedStrictSvgExternalImagesRuntimePaths } from "./strict-svg-external-images-provenance";

export function svgRasterizerRuntimeAssetPaths(): string[] {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  return [
    "rasterize-svg-dir.ts",
    "rasterize-svg-core.ts",
    "rasterize-svg-capture.ts",
    "rasterize-svg-browser.ts",
    "rasterize-svg-browser-lifecycle.ts",
    "rasterize-svg-cli.ts",
    "raster-capture-observation.ts",
    "raster-production-session.ts",
    "mermaid-pair-manifest.ts",
    "mermaid-pair-types.ts",
    "mermaid-pair-runtime-assets.ts",
    "mermaid-pair-image.ts",
    "mermaid-pair-json.ts",
    "mermaid-pair-storage.ts",
    "mermaid-pair-files.ts",
    "rasterize-svg-pair-config.ts",
    "rasterize-svg-runtime-assets.ts",
    "svg-fixture-repository.ts",
    "rasterize_svg_input.ts",
    "rasterize_svg_fonts.ts",
    "diagram_theme.ts",
    ...officialRendererSources,
    "official-reference-mode.ts",
    ...sharedStrictSvgExternalImagesRuntimePaths(),
    "native-render-provenance.ts",
    "native-render-provenance-attestation.ts",
    "native-render-provenance-common.ts",
    "native-render-provenance-files.ts",
    "native-render-provenance-inventory.ts",
    "native-render-provenance-pins.ts",
    "native-render-provenance-receipt.ts",
    "native-render-provenance-render.ts",
    "native-render-provenance-row.ts",
    "native-render-provenance-run.ts",
    "native-render-provenance-types.ts",
    "diagram_update_fixtures.ts",
  ].map((name) => (path.isAbsolute(name) ? name : path.join(dir, name)));
}
