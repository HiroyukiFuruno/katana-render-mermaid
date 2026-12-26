import type { PaintProjectedReferenceScore, ReferenceScoreRow } from "katana-render-validation/reference-score/reference_score";

export interface NativeProductFrame {
  slug: string;
  png: { path: string; sha256: string };
}

export interface NativeProductPaintReference {
  projectedPng: { path: string; sha256: string };
  officialPngSha256: string;
  actualPngSha256: string;
  evidenceSha256: string;
}

export type NativeProductActualPngShape = NonNullable<ReferenceScoreRow["actualPngShape"]>;

export interface NativeProductDimensionFailure {
  slug: string;
  reason: "paint-projected-raster-dimensions-differ";
  official: { width: number; height: number };
  actual: { width: number; height: number };
}

export interface NativeProductScoreBatch {
  scores: ReferenceScoreRow[];
  failures: NativeProductDimensionFailure[];
}

export type { PaintProjectedReferenceScore, ReferenceScoreRow };
