import type { DiagramThemeName, MermaidThemeName } from "./diagram_theme";
import type { OfficialReferenceMode } from "./official-reference-mode";
import type { RasterProductionSession } from "./raster-production-session";

export interface RenderFixture {
  slug: string;
  source: string;
  title: string;
  originalFenceSource?: string;
  canonicalSource?: string;
  fenceLanguage?: "mermaid" | "zenuml";
  markdown?: string;
}

export interface MermaidNormalizationRequest {
  theme: MermaidThemeName;
  text: string;
  fill: string;
  stroke: string;
  arrow: string;
  source: string;
  background: string;
}

export interface RendererOptions {
  outputDir: string;
  mermaidJs: string;
  mermaidZenumlJs: string;
  theme: DiagramThemeName;
  referenceMode: OfficialReferenceMode;
  referenceScope: "formal" | "diagnostic";
  rasterSession?: RasterProductionSession;
  rasterSessionConfigPath?: string;
  rasterSessionConfigSha256?: string;
}
