import { ReferenceScorePolicy } from "./reference_score_policy";

export function slugs(count: number): string[] {
  const values = Array.from(
    { length: count },
    (_, index) => `fixture-${String(index + 1).padStart(2, "0")}`,
  );
  values[0] = "20-02-sankey-beta";
  return values;
}

export function nativePngPins(expected: string[]): Map<string, string> {
  return new Map(expected.map((slug) => [slug, "f".repeat(64)]));
}

export function validEvidence(expected: string[]) {
  const policy = new ReferenceScorePolicy(99);
  return {
    scores: expected.map((slug) => {
      const threshold = policy.thresholdFor(slug);
      return {
        slug,
        score: Math.max(99, threshold.minScore),
        rgbScore: Math.max(99, threshold.minScore),
        scoreSemantics: "rgb-v1" as const,
        canvasRmseScore: Math.max(99, threshold.minScore),
        canvasMaeScore: Math.max(99, threshold.minScore),
        contentRmseScore: Math.max(99, threshold.minScore),
        contentMaeScore: Math.max(99, threshold.minScore),
        minScore: threshold.minScore,
        exceptionReason: threshold.reason,
        passed: true,
      };
    }),
    inventory: {
      contract: "explicit-fixture-directory-and-glob",
      expected,
      scored: expected,
      skippedEmpty: [],
    },
    context: {
      mode: "strictVendorOriginal",
      scope: "formal",
      expectedSlugCount: expected.length,
      emptySlugCount: 0,
      scoreThreshold: 99,
      formalAccepted: false,
      independentGold: false,
      scoreSemantics: "rgb-v1",
    },
  };
}
