import path from "node:path";
import { sessionAbsolute } from "./raster-session-config";
import type { RasterProductionSessionOptions } from "./raster-session-active";

export function currentRasterSessionTemplate(
  repositoryRoot: string,
  observerPython: string,
  mermaidJs: string,
  mermaidZenUmlJs: string,
): Pick<RasterProductionSessionOptions, "observerPython" | "endpoints"> {
  const root = sessionAbsolute(repositoryRoot);
  const endpoint = (
    name: string,
    kind: RasterProductionSessionOptions["endpoints"][number]["kind"],
    file: string,
  ) => ({ name, kind, version: "owner-pinned-input", path: sessionAbsolute(file) });
  return {
    observerPython: sessionAbsolute(observerPython),
    endpoints: [
      endpoint("producer", "producer", path.join(root, "scripts/mermaid/rasterize-svg-dir.ts")),
      endpoint("playwright", "playwright", path.join(root, "node_modules/playwright/package.json")),
      endpoint("lock", "lock", path.join(root, "bun.lock")),
      endpoint("runtime-mermaid", "runtime", mermaidJs),
      endpoint("runtime-zenuml", "runtime", mermaidZenUmlJs),
      endpoint("font", "font", path.join(root, "scripts/mermaid/diagram_theme.ts")),
      endpoint("config", "config", path.join(root, "package.json")),
    ],
  };
}
