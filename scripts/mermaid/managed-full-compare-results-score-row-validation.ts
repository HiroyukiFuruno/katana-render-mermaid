import { z } from "zod";
import { isNeutralGeometryTargetSlug } from "./reference_svg_geometry";
import { ReferenceScorePolicy } from "./reference_score_policy";
import {
  contextSchema,
  paintProjectedReferenceEvidenceSchema,
} from "./managed-full-compare-results-schemas";
import type { ScoreRow } from "./managed-full-compare-results-schemas";
import {
  expectedProjectedScore,
  isNativeGeometryScoreValid,
  isReferenceGeometryScoreValid,
} from "./managed-full-compare-results-projected-validation";

export function scoreRowIsInvalid(
  row: ScoreRow,
  projectedEvidence: z.infer<typeof paintProjectedReferenceEvidenceSchema> | null,
  context: z.infer<typeof contextSchema>,
  expectedRole: "reference" | "native-product",
  expectedNativePngSha256: ReadonlyMap<string, string> | undefined,
): boolean {
  const threshold = new ReferenceScorePolicy(99).thresholdFor(row.slug),
    geometry = isNeutralGeometryTargetSlug(row.slug),
    projected = row.paintProjectedReference,
    shape = row.actualPngShape,
    projectedScore = projected === undefined ? undefined : expectedProjectedScore(projected),
    shapeScore =
      shape === undefined ? undefined : Math.min(shape.fullCanvasScore, shape.foregroundUnionScore),
    rgbScore = Math.min(
      row.canvasRmseScore,
      row.canvasMaeScore,
      row.contentRmseScore,
      row.contentMaeScore,
    ),
    pair = projectedEvidence?.pairs.find((item) => item.slug === row.slug),
    semanticsValid = geometry
      ? expectedRole === "native-product"
        ? isNativeGeometryScoreValid(
            row,
            projected,
            shape,
            pair,
            projectedScore,
            shapeScore,
            context,
            expectedNativePngSha256,
          )
        : isReferenceGeometryScoreValid(row, projected, shape, pair, projectedScore, context)
      : row.scoreSemantics === "rgb-v1" && projected === undefined && shape === undefined;
  return (
    row.minScore !== threshold.minScore ||
    row.exceptionReason !== threshold.reason ||
    row.rgbScore !== rgbScore ||
    !semanticsValid ||
    row.score !==
      (geometry
        ? expectedRole === "native-product"
          ? Math.min(projectedScore ?? 0, shapeScore ?? 0)
          : projectedScore
        : rgbScore) ||
    row.passed !==
      (row.score >= row.minScore &&
        (projected?.structuralIntegrityAccepted ?? true) &&
        (shape === undefined || shape.score >= row.minScore))
  );
}
