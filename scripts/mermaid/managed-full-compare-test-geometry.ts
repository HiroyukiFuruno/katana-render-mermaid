import { expect, test } from "bun:test";
import { validateLanguageScoreEvidence } from "./managed-full-compare-results";
import { nativePngPins, slugs } from "./managed-full-compare-test-score-fixtures";
import { validGeometryEvidence, validateNativeGeometryEvidence } from "./managed-full-compare-test-geometry-fixtures";

test("managed native semantics bind actual PNG edge support and projected metrics separately from RGB", () => {
  const expected = slugs(59);
  expected[0] = "08-04-c4-component";
  const evidence = validGeometryEvidence(expected);
  const accepted = validateNativeGeometryEvidence(expected, evidence);
  expect(accepted.accepted).toBe(true);
  expect(accepted.scores[0]).toMatchObject({
    score: 99,
    rgbScore: 80,
    scoreSemantics:
      "actual-png-paint-aligned-rgb-channel-edge-support-v2+paint-projected-reference-v1",
    actualPngShape: {
      policy: "paint-aligned-rgb-channel-edge-support-v2",
      score: 99,
      officialPngSha256: "a".repeat(64),
      actualPngSha256: "f".repeat(64),
      projectedReferencePngSha256: "c".repeat(64),
      projectionEvidenceSha256: "b".repeat(64),
    },
  });

  const oldProjectedOnlyScores = evidence.scores.map((row) => {
    if (row.actualPngShape === undefined) return row;
    const { actualPngShape: _actualPngShape, ...projectedOnly } = row;
    return { ...projectedOnly, scoreSemantics: "paint-projected-reference-v1" };
  });
  const legacyNativeContext = { ...evidence.context } as Record<string, unknown>;
  delete legacyNativeContext.comparisonRole;
  legacyNativeContext.scoreSemantics = "rgb-v1+paint-projected-reference-v1";

  const referenceContext = { ...evidence.context } as Record<string, unknown>;
  delete referenceContext.comparisonRole;
  referenceContext.scoreSemantics = "rgb-v1+paint-projected-reference-v1";
  const referenceScores = evidence.scores.map((row) => {
    if (row.paintProjectedReference === undefined) return row;
    const { actualPngShape: _actualPngShape, ...projected } = row;
    return {
      ...projected,
      score: row.paintProjectedReference.score,
      passed: row.paintProjectedReference.structuralIntegrityAccepted,
      scoreSemantics: "paint-projected-reference-v1",
    };
  });

  const outOfCanvasScores = evidence.scores.map((row, index) =>
    index === 0 && row.actualPngShape !== undefined
      ? {
          ...row,
          actualPngShape: { ...row.actualPngShape, roi: { x: 319, y: 219, width: 2, height: 2 } },
        }
      : row,
  );
  const wrongMetrics = {
    ...evidence.geometry,
    pairs: evidence.geometry.pairs.map((pair) => ({
      ...pair,
      projectedMetrics: { ...pair.projectedMetrics, contentMaeScore: 80, score: 80 },
    })),
  };
  const legacyNeutralEvidence = {
    ...evidence.geometry,
    schema: "krr-mermaid-neutral-geometry-evidence-v1",
    policy: "neutral-svg-geometry-v1",
  };
  const missingNativePins = new Map<string, string>(),
    mismatchedNativePins = nativePngPins(expected);
  mismatchedNativePins.set(expected[0] ?? "", "0".repeat(64));
  const rejectedMutations: Array<{
    name: string;
    scores?: unknown | undefined;
    context?: unknown | undefined;
    geometry?: unknown | undefined;
    pins?: ReadonlyMap<string, string>;
    message?: string;
  }> = [
    { name: "shape ROI outside canvas", scores: outOfCanvasScores },
    { name: "projected-only native row", scores: oldProjectedOnlyScores },
    {
      name: "unmarked legacy native context",
      scores: oldProjectedOnlyScores,
      context: legacyNativeContext,
      message: "comparison role does not match its trusted caller",
    },
    { name: "projected metric mismatch", geometry: wrongMetrics },
    { name: "legacy neutral geometry evidence", geometry: legacyNeutralEvidence },
    { name: "missing native PNG pin", pins: missingNativePins },
    { name: "mismatched native PNG pin", pins: mismatchedNativePins },
  ];
  for (const mutation of rejectedMutations) {
    const reject = () =>
      validateNativeGeometryEvidence(expected, evidence, {
        ...(mutation.scores === undefined ? {} : { scores: mutation.scores }),
        ...(mutation.context === undefined ? {} : { context: mutation.context }),
        ...(mutation.geometry === undefined ? {} : { geometry: mutation.geometry }),
        ...(mutation.pins === undefined ? {} : { pins: mutation.pins }),
      });
    if (mutation.message === undefined) expect(reject, mutation.name).toThrow();
    else expect(reject, mutation.name).toThrow(mutation.message);
  }

  expect(
    validateLanguageScoreEvidence(
      "en",
      expected,
      referenceScores,
      evidence.inventory,
      referenceContext,
      evidence.geometry,
    ).accepted,
  ).toBe(true);

  const belowProjectedThreshold = {
    ...evidence.geometry,
    pairs: evidence.geometry.pairs.map((pair) => ({
      ...pair,
      projectedMetrics: { ...pair.projectedMetrics, contentMaeScore: 98.5, score: 98.5 },
    })),
  };
  const belowProjectedScores = evidence.scores.map((row, index) => {
    if (index !== 0) return row;
    if (
      row.scoreSemantics !==
      "actual-png-paint-aligned-rgb-channel-edge-support-v2+paint-projected-reference-v1"
    ) {
      throw new Error("Actual PNG edge support or projected reference semantics are missing");
    }
    const projected = row.paintProjectedReference;
    if (projected === undefined) throw new Error("Projected reference score is missing");
    return {
      ...row,
      score: 98.5,
      passed: false,
      paintProjectedReference: { ...projected, contentMaeScore: 98.5, score: 98.5 },
      actualPngShape: {
        ...row.actualPngShape,
        score: 99,
        fullCanvasScore: 99,
        foregroundUnionScore: 99,
      },
    };
  });
  const rejected = validateNativeGeometryEvidence(expected, evidence, {
    scores: belowProjectedScores,
    geometry: belowProjectedThreshold,
  });
  expect(rejected.accepted).toBe(false);
  expect(rejected.minimumScore).toBe(98.5);
});
