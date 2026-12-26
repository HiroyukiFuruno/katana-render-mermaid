import type { z } from "zod";
import { paintProjectedReferenceEvidenceSchema } from "./managed-full-compare-results-schemas";
import type {
  ComparisonContext,
  ProjectedPair,
  ProjectedScore,
  ScoreRow,
} from "./managed-full-compare-results-schemas";

export function isNativeGeometryScoreValid(
  row: ScoreRow,
  projected: ProjectedScore | undefined,
  shape: NonNullable<ScoreRow["actualPngShape"]> | undefined,
  pair: ProjectedPair | undefined,
  projectedScore: number | undefined,
  shapeScore: number | undefined,
  context: ComparisonContext,
  expectedNativePngSha256: ReadonlyMap<string, string> | undefined,
): boolean {
  return (
    row.scoreSemantics ===
      "actual-png-paint-aligned-rgb-channel-edge-support-v2+paint-projected-reference-v1" &&
    projected !== undefined &&
    shape !== undefined &&
    pair !== undefined &&
    context.paintProjectedReferenceEvidence?.sha256 === projected.evidenceSha256 &&
    projected.score === projectedScore &&
    shape.policy === "paint-aligned-rgb-channel-edge-support-v2" &&
    shape.score === shapeScore &&
    shape.officialPngSha256 === pair.official.sourcePngSha256 &&
    expectedNativePngSha256?.get(row.slug) === shape.actualPngSha256 &&
    shape.projectedReferencePngSha256 === pair.projectedReference.pngSha256 &&
    shape.projectionEvidenceSha256 === projected?.evidenceSha256 &&
    shape.width === pair.projectedMetrics.width &&
    shape.height === pair.projectedMetrics.height &&
    isRasterBoundsInsideCanvas(shape) &&
    projectedMatchesEvidence(projected, pair, projectedScore)
  );
}

function isRasterBoundsInsideCanvas(raster: NonNullable<ScoreRow["actualPngShape"]>): boolean {
  return (
    raster.roi.x + raster.roi.width <= raster.width &&
    raster.roi.y + raster.roi.height <= raster.height
  );
}

export function isReferenceGeometryScoreValid(
  row: ScoreRow,
  projected: ProjectedScore | undefined,
  shape: NonNullable<ScoreRow["actualPngShape"]> | undefined,
  pair: ProjectedPair | undefined,
  projectedScore: number | undefined,
  context: ComparisonContext,
): boolean {
  return (
    row.scoreSemantics === "paint-projected-reference-v1" &&
    projected !== undefined &&
    shape === undefined &&
    pair !== undefined &&
    context.paintProjectedReferenceEvidence?.sha256 === projected.evidenceSha256 &&
    projectedMatchesEvidence(projected, pair, projectedScore)
  );
}

function projectedMatchesEvidence(
  projected: ProjectedScore,
  pair: ProjectedPair,
  projectedScore: number | undefined,
): boolean {
  const metrics = pair.projectedMetrics,
    integrity = pair.structuralIntegrity;
  return (
    projected.score === projectedScore &&
    projected.structuralIntegrityAccepted === integrity.accepted &&
    sameStrings(projected.reasons, integrity.reasons) &&
    projected.maxTransformDelta === integrity.maxTransformDelta &&
    projected.fullCanvasRmseScore === metrics.fullCanvasRmseScore &&
    projected.fullCanvasMaeScore === metrics.fullCanvasMaeScore &&
    projected.contentRmseScore === metrics.contentRmseScore &&
    projected.contentMaeScore === metrics.contentMaeScore &&
    projected.width === metrics.width &&
    projected.height === metrics.height &&
    projected.roi.x === metrics.roi.x &&
    projected.roi.y === metrics.roi.y &&
    projected.roi.width === metrics.roi.width &&
    projected.roi.height === metrics.roi.height &&
    metrics.score === projectedScore
  );
}

export function validateProjectedManifest(
  evidence: z.infer<typeof paintProjectedReferenceEvidenceSchema>,
  expectedSlugs: string[],
): void {
  const actual = evidence.pairs.map((pair) => pair.slug);
  if (!sameStrings(actual, expectedSlugs))
    throw new Error("Paint-projected reference manifest inventory differs");
  for (const pair of evidence.pairs) {
    if (
      (pair.structuralIntegrity.accepted &&
        pair.projectedReference.paintVisibilitySha256.length !== 64) ||
      pair.projectedReference.graphicsElementCount < 1 ||
      pair.projectedReference.width !== pair.projectedMetrics.width ||
      pair.projectedReference.height !== pair.projectedMetrics.height ||
      pair.projectedMetrics.score !==
        Math.min(
          pair.projectedMetrics.fullCanvasRmseScore,
          pair.projectedMetrics.fullCanvasMaeScore,
          pair.projectedMetrics.contentRmseScore,
          pair.projectedMetrics.contentMaeScore,
        ) ||
      pair.projectedMetrics.roi.x + pair.projectedMetrics.roi.width >
        pair.projectedReference.width ||
      pair.projectedMetrics.roi.y + pair.projectedMetrics.roi.height >
        pair.projectedReference.height ||
      (pair.structuralIntegrity.accepted &&
        (pair.structuralIntegrity.reasons.length !== 0 ||
          pair.structuralIntegrity.maxTransformDelta > 0.00001)) ||
      (!pair.structuralIntegrity.accepted &&
        pair.structuralIntegrity.reasons.length === 0 &&
        pair.structuralIntegrity.maxTransformDelta <= 0.00001)
    ) {
      throw new Error(`Paint-projected reference manifest row is inconsistent: ${pair.slug}`);
    }
  }
}

export function expectedProjectedScore(projected: ProjectedScore): number {
  return Math.min(
    projected.fullCanvasRmseScore,
    projected.fullCanvasMaeScore,
    projected.contentRmseScore,
    projected.contentMaeScore,
  );
}

export function sameStrings(actual: string[], expected: string[]): boolean {
  return (
    actual.length === expected.length && actual.every((value, index) => value === expected[index])
  );
}
