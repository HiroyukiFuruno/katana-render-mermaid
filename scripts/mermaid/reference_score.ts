import {
  ReferenceScorer as SharedReferenceScorer,
} from "katana-render-validation/reference-score/reference_score";
import type { MagickOps } from "./reference_image_ops";
import { type ReferenceScoreBaseline, ReferenceScorePolicy } from "./reference_score_policy";
import { isNeutralGeometryTargetSlug } from "./reference_svg_geometry";

export {
  ReferenceScores,
  type PaintProjectedReferenceScore,
  type ReferenceScoreRow,
} from "katana-render-validation/reference-score/reference_score";

export class ReferenceScorer extends SharedReferenceScorer {
  constructor(magick: MagickOps, minScore: number, baselines: ReferenceScoreBaseline[] = []) {
    super(magick, new ReferenceScorePolicy(minScore, undefined, baselines), isNeutralGeometryTargetSlug);
  }
}
