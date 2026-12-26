import path from "node:path";
import type { PaintProjectedReferenceScore, ReferenceScoreRow } from "katana-render-validation/reference-score/reference_score";
import { type MagickOps, PaintProjectedRasterDimensionsError } from "katana-render-validation/reference-score/reference_image_ops";
import type { ReferencePair } from "./reference_pair_repository";
import { ReferenceScorePolicy } from "./reference_score_policy";
import { indexFrames, scoreNativeProductRow } from "./native-product-score-calculation";
import type { NativeProductDimensionFailure, NativeProductFrame, NativeProductPaintReference, NativeProductScoreBatch } from "./native-product-score-types";

export type { NativeProductDimensionFailure, NativeProductFrame, NativeProductPaintReference, NativeProductScoreBatch } from "./native-product-score-types";

export function scoreNativeProductRows(
  pairs: readonly ReferencePair[],
  frames: readonly NativeProductFrame[],
  projectedScores: ReadonlyMap<string, PaintProjectedReferenceScore>,
  projectedReferences: ReadonlyMap<string, NativeProductPaintReference>,
  magick: MagickOps,
  outputDirectory: string,
): NativeProductScoreBatch {
  const framesBySlug = indexFrames(pairs, frames);
  magick.prepare();
  const policy = new ReferenceScorePolicy(99),
    workDirectory = path.join(outputDirectory, "work");
  const scores: ReferenceScoreRow[] = [],
    failures: NativeProductDimensionFailure[] = [];
  for (const pair of pairs) {
    try {
      scores.push(
        scoreNativeProductRow(
          pair,
          framesBySlug.get(pair.slug),
          projectedScores,
          projectedReferences,
          magick,
          workDirectory,
          policy,
        ),
      );
    } catch (error) {
      if (!(error instanceof PaintProjectedRasterDimensionsError)) {
        throw error;
      }
      failures.push({
        slug: error.slug,
        reason: "paint-projected-raster-dimensions-differ",
        official: error.referenceSize,
        actual: error.actualSize,
      });
    }
  }
  return { scores, failures };
}
