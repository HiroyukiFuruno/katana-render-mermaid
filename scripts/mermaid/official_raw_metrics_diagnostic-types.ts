import type { MermaidConfig } from "./official-renderer-types";
import type { DiagramThemeName } from "./diagram_theme";
import type { OfficialReferenceMode } from "./official-reference-mode";

export interface RawMetricsDiagnosticOptions {
  manifestPath: string;
  outputDir: string;
}

export interface BBoxObservation {
  callIndex: number;
  tagName: string;
  id: string | null;
  className: string | null;
  transform: string | null;
  text: string | null;
  finalClassName: string | null;
  finalTransform: string | null;
  finalText: string | null;
  fontFamily: string;
  fontSize: string;
  fontWeight: string;
  localBox: { x: number; y: number; width: number; height: number } | null;
  error: string | null;
  textGeometry: SvgTextGeometryObservation[];
  textGeometryError: string | null;
}

export interface SvgLengthListObservation {
  attribute: string | null;
  items: Array<{
    value: number | null;
    valueInSpecifiedUnits: number | null;
    unitType: number | null;
  }>;
  diagnosticError: string | null;
}

export interface SvgTextGeometryObservation {
  tagName: string;
  id: string | null;
  className: string | null;
  text: string | null;
  x: SvgLengthListObservation;
  y: SvgLengthListObservation;
  dx: SvgLengthListObservation;
  dy: SvgLengthListObservation;
  startPosition: { x: number; y: number } | null;
  startPositionDiagnosticError: string | null;
  diagnosticError: string | null;
}

export interface CanvasMeasureTextObservation {
  callIndex: number;
  text: string;
  font: string;
  textAlign: string;
  textBaseline: string;
  width: number;
  actualBoundingBoxLeft: number | null;
  actualBoundingBoxRight: number | null;
  actualBoundingBoxAscent: number | null;
  actualBoundingBoxDescent: number | null;
}

export interface RawMetricsDiagnosticReceipt {
  schema: "katana-mermaid-raw-metrics-diagnostic-v1";
  diagnosticOnly: true;
  accepted: false;
  slug: string;
  sourceManifestSha256: string;
  canonicalSourceSha256: string;
  expectedPrimarySvgSha256: string;
  actualRawSvgSha256: string;
  usableForDiagnosis: boolean;
  output: {
    svg: string;
    bbox: string;
    canvas: string;
  };
  bboxCallCount: number;
  canvasMeasureTextCallCount: number;
}

export interface DiagnosticManifest {
  manifestPath: string;
  slug: string;
  canonicalSource: string;
  mermaidConfig: MermaidConfig;
  theme: DiagramThemeName;
  referenceMode: OfficialReferenceMode;
  mermaidJs: string;
  mermaidZenumlJs: string;
  primarySvgSha256: string;
}

export interface RawMetricsSnapshot {
  bboxCalls: BBoxObservation[];
  canvasMeasureTextCalls: CanvasMeasureTextObservation[];
}

export interface BrowserBBoxObservation extends BBoxObservation {
  node: SVGGraphicsElement;
}

export interface BrowserRawMetricsSnapshot {
  bboxCalls: BrowserBBoxObservation[];
  canvasMeasureTextCalls: CanvasMeasureTextObservation[];
}

export interface RenderedRawSvg {
  svg: string;
  diagramType: string;
}

export type RawMetricsWindow = Window & {
  __katanaRawMetrics?: BrowserRawMetricsSnapshot;
};
