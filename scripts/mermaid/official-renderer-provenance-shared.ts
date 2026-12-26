import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { MermaidThemeVariables } from "./diagram_theme";
import type { OfficialReferenceMode } from "./official-reference-mode";
import type { MermaidConfig, MermaidSvgStages } from "./official-renderer-types";

export interface RenderFixture {
  slug: string;
  source: string;
  canonicalSource?: string;
  title: string;
  originalFenceSource?: string;
  fenceLanguage?: "mermaid" | "zenuml";
  markdown?: string;
}

interface NormalizationRequest {
  theme: string;
  text: string;
  fill: string;
  stroke: string;
  arrow: string;
  source: string;
  background: string;
}

export interface OfficialRendererProvenanceInput {
  outputDir: string;
  fixture: RenderFixture;
  stages: MermaidSvgStages;
  themeName: string;
  themeVariables: MermaidThemeVariables;
  mermaidConfig: MermaidConfig;
  normalizationRequest: NormalizationRequest;
  mermaidJs: string;
  mermaidZenumlJs: string;
  runtimeScripts: string[];
  configSourceFiles: string[];
  referenceMode: OfficialReferenceMode;
  referenceScope: "formal" | "diagnostic";
}

interface FileProvenance {
  path: string;
  sha256: string;
  bytes: number;
  declaredVersion: string | null;
}

export const Stage = {
  raw: "raw-mermaid.svg",
  restored: "i18n-restored.svg",
  normalized: "normalized.svg",
} as const;

export function fileProvenance(filePath: string): FileProvenance {
  const absolutePath = path.resolve(filePath);
  const bytes = fs.readFileSync(absolutePath);
  const versionMatch = absolutePath.match(/(?:^|[\\/])(\d+\.\d+\.\d+)(?=[\\/])/);
  return {
    path: absolutePath,
    sha256: sha256(bytes),
    bytes: bytes.byteLength,
    declaredVersion: versionMatch?.[1] ?? null,
  };
}

export function writeStage(directory: string, fileName: string, svg: string) {
  const bytes = Buffer.from(svg, "utf8");
  fs.writeFileSync(path.join(directory, fileName), bytes, { flag: "wx" });
  return { path: fileName, sha256: sha256(bytes), bytes: bytes.byteLength };
}

export function sha256(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}
