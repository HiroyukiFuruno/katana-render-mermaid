import type { MermaidThemeName, MermaidThemeVariables } from "./diagram_theme";
import type { MermaidZenumlBrowserGlobals } from "./official-renderer-browser-globals.d.ts";
export type {
  BrowserHandle,
  BrowserIdentityCDPSession,
  BrowserLauncher,
  FontReadyDocument,
  LocatorHandle,
  PageHandle,
  PlaywrightModule,
} from "katana-render-validation/browser/browser-types";

export interface MermaidConfig {
  startOnLoad: boolean;
  securityLevel: "loose";
  htmlLabels: boolean;
  theme: MermaidThemeName;
  flowchart: { htmlLabels: boolean; useMaxWidth: boolean };
  sequence: { useMaxWidth: boolean };
  themeVariables: MermaidThemeVariables;
}

export interface MermaidRenderResult {
  svg: string;
  diagramType: string;
}

export interface MermaidSvgStages {
  diagramType: string;
  rawSvg: string;
  restoredSvg: string;
  normalizedSvg: string;
  originalSource: string;
  preprocessedSource: string;
  renderSource: string;
  replacements: MermaidI18nReplacement[];
  mermaidVersion: string | null;
}

export interface MermaidGlobal {
  version?: string;
  initialize(config: MermaidConfig): void;
  registerExternalDiagrams(diagrams: object[]): Promise<void>;
  detectType(source: string): string;
  render(id: string, source: string): Promise<MermaidRenderResult>;
}

export interface MermaidWindow extends Window {
  mermaid?: MermaidGlobal;
}

export interface MermaidI18nReplacement {
  placeholder: string;
  text: string;
}

export interface MermaidI18nNormalizeResult {
  source: string;
  replacements: MermaidI18nReplacement[];
}

export interface MermaidI18nWindow extends MermaidWindow, MermaidZenumlBrowserGlobals {
  __katanaOfficialReference?: boolean;
  __katanaTransformSvgBox?: (
    transform: string,
    x: number,
    y: number,
    width: number,
    height: number,
  ) => { x: number; y: number; width: number; height: number };
  katanaMermaidDiagramType?: (source: string) => string;
  katanaNormalizeMermaidSourceI18n?: (source: string) => MermaidI18nNormalizeResult;
  katanaRestoreMermaidI18nText?: (svg: string, replacements: MermaidI18nReplacement[]) => string;
  katanaNormalizeMermaidSvg?: (
    svg: string,
    request: {
      theme: "dark" | "default";
      text: string;
      fill: string;
      stroke: string;
      arrow: string;
      source: string;
      background: string;
    },
  ) => string;
}
