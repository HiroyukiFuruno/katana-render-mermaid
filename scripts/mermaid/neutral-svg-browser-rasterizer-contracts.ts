import type { BrowserHandle } from "./official-renderer-types";


export interface NeutralRasterInput {
  slug: string;
  role: "official" | "candidate";
  svgPath: string;
  svg: string;
  svgSha256: string;
  sourcePngPath: string;
  sourcePngSha256: string;
  outputSvgPath: string;
  outputPngPath: string;
}

export interface NeutralRasterRecord {
  slug: string;
  role: "official" | "candidate";
  svgPath: string;
  svgSha256: string;
  sourcePngPath: string;
  sourcePngSha256: string;
  neutralSvgPath: string;
  neutralSvgSha256: string;
  neutralPngPath: string;
  neutralPngSha256: string;
  width: number;
  height: number;
  graphicsElementCount: number;
  paintVisibilitySha256: string;
}

export interface NeutralRasterBatch {
  policy: "browser-neutral-paint-v2";
  browserVersion: string;
  browserExecutablePath: string;
  browserExecutableSha256: string;
  viewport: { width: number; height: number; deviceScaleFactor: number };
  records: NeutralRasterRecord[];
}

export interface PaintProjectedReferenceInput {
  slug: string;
  officialSvgPath: string;
  officialSvg: string;
  officialSvgSha256: string;
  officialPngPath: string;
  officialPngSha256: string;
  candidateSvgPath: string;
  candidateSvg: string;
  candidateSvgSha256: string;
  candidatePngPath: string;
  candidatePngSha256: string;
  outputSvgPath: string;
  outputPngPath: string;
}

export interface PaintProjectedReferenceRecord {
  slug: string;
  officialSvgPath: string;
  officialSvgSha256: string;
  officialPngPath: string;
  officialPngSha256: string;
  candidateSvgPath: string;
  candidateSvgSha256: string;
  candidatePngPath: string;
  candidatePngSha256: string;
  projectedReferenceSvgPath: string;
  projectedReferenceSvgSha256: string;
  projectedReferencePngPath: string;
  projectedReferencePngSha256: string;
  width: number;
  height: number;
  candidateCaptureViewport: { width: number; height: number; deviceScaleFactor: 1 };
  officialCaptureViewport: { width: number; height: number; deviceScaleFactor: 1 };
  graphicsElementCount: number;
  officialPaintVisibilitySha256: string;
  paintVisibilitySha256: string;
}

export interface PaintProjectedReferenceBatch {
  policy: "browser-candidate-paint-projected-onto-official-geometry-raw-viewport-v2";
  browserVersion: string;
  browserExecutablePath: string;
  browserExecutableSha256: string;
  initialViewport: { width: number; height: number; deviceScaleFactor: 1 };
  records: PaintProjectedReferenceRecord[];
}

export interface PaintElementSnapshot {
  localName: string;
  id: string;
  fill: string;
  stroke: string;
  color: string;
  stopColor: string;
  floodColor: string;
  lightingColor: string;
}

export interface CandidatePaintSnapshot {
  elements: PaintElementSnapshot[];
  visibility: string;
}

export type PaintProjectionPageRequest =
  | { operation: "capture" }
  | { operation: "apply"; candidate: CandidatePaintSnapshot };

export type PaintProjectionPageResult =
  | CandidatePaintSnapshot
  | { svg: string; graphicsElementCount: number; paintVisibility: string };

export interface HeadlessBrowserServer {
  process(): { spawnfile?: string };
  wsEndpoint(): string;
  close(): Promise<void>;
}

export interface HeadlessBrowserLauncher {
  launchServer(options: { headless: boolean }): Promise<HeadlessBrowserServer>;
  connect(options: { wsEndpoint: string }): Promise<BrowserHandle>;
}

export interface CandidatePaintCapture {
  paint: CandidatePaintSnapshot;
  viewport: { width: number; height: number; deviceScaleFactor: 1 };
}
