import { z } from "zod";
import { isNeutralGeometryTargetSlug } from "./reference_svg_geometry";
import {
  contextSchema,
  inventorySchema,
  nativeProductFailureSchema,
  paintProjectedReferenceEvidenceSchema,
  scoreRowSchema,
} from "./managed-full-compare-results-schemas";
import type { ScoreEvidenceExpectation } from "./managed-full-compare-results-schemas";
import { validateProjectedManifest } from "./managed-full-compare-results-projected-validation";
import { isAcceptedScoreSet } from "./managed-full-compare-results-score-set-validation";

export interface LanguageScoreAcceptance {
  fixtureCount: number;
  minimumScore: number;
  accepted: boolean;
  scores: Array<z.infer<typeof scoreRowSchema>>;
  failures: Array<{
    slug: string;
    reason: string;
    official: { width: number; height: number };
    actual: { width: number; height: number };
  }>;
}

export type PaintProjectedReferenceEvidence = z.infer<typeof paintProjectedReferenceEvidenceSchema>;

export function parsePaintProjectedReferenceEvidence(
  value: unknown,
): PaintProjectedReferenceEvidence {
  return paintProjectedReferenceEvidenceSchema.parse(value);
}

export interface FullScoreAcceptance {
  language: "en" | "ja";
  fixtureCount: number;
  minimumScore: number;
  accepted: boolean;
}

export interface FullScoreFailure {
  kind: "failure";
  language: "en" | "ja";
  error: string;
  accepted: false;
}

export type FullScoreResult = FullScoreAcceptance | FullScoreFailure;

export function requireFullScoreAcceptance(languages: FullScoreResult[]): void {
  const expected = [
    { language: "en", fixtureCount: 59 },
    { language: "ja", fixtureCount: 58 },
  ];
  if (
    languages.length !== expected.length ||
    expected.some((row, index) => {
      const actual = languages[index];
      if (!actual || "kind" in actual) {
        return true;
      }
      return (
        actual.language !== row.language ||
        actual.fixtureCount !== row.fixtureCount ||
        !Number.isFinite(actual.minimumScore) ||
        actual.minimumScore < 99 ||
        actual.accepted !== true
      );
    })
  ) {
    throw new Error("Full Mermaid comparison requires EN59 and JA58 with every score at least 99");
  }
}

export function validateLanguageScoreEvidence(
  language: "en" | "ja",
  expectedSlugs: string[],
  scoresValue: unknown,
  inventoryValue: unknown,
  contextValue: unknown,
  paintProjectedReferenceEvidenceValue?: unknown,
  expectation: ScoreEvidenceExpectation = { role: "reference" },
  knownFailures: LanguageScoreAcceptance["failures"] = [],
): LanguageScoreAcceptance {
  const expectedRole = expectation.role,
    expectedNativePngSha256 =
      expectation.role === "native-product" ? expectation.pngSha256BySlug : undefined;
  const expectedCount = language === "en" ? 59 : 58;
  if (knownFailures.length > 0 && expectedRole !== "native-product") {
    throw new Error(`${language} reference score cannot contain native product failures`);
  }
  const failures = z.array(nativeProductFailureSchema).parse(knownFailures);
  validateExpectedSlugSet(language, expectedSlugs, expectedCount);
  const scores = z.array(scoreRowSchema).parse(scoresValue);
  const inventory = inventorySchema.parse(inventoryValue);
  const context = contextSchema.parse(contextValue);
  const geometrySlugs = expectedSlugs.filter(isNeutralGeometryTargetSlug);
  validateScoreContext(language, context, geometrySlugs, expectedRole, expectedNativePngSha256);
  const projectedEvidence =
    geometrySlugs.length > 0
      ? parsePaintProjectedReferenceEvidence(paintProjectedReferenceEvidenceValue)
      : null;
  if (projectedEvidence !== null) {
    if (projectedEvidence.browser.captureViewportPolicy === undefined) {
      throw new Error("Formal comparison requires current raw viewport projection evidence");
    }
    validateProjectedManifest(projectedEvidence, geometrySlugs);
  }
  if (
    !isAcceptedScoreSet(
      scores,
      inventory,
      expectedSlugs,
      expectedCount,
      projectedEvidence,
      context,
      expectedRole,
      expectedNativePngSha256,
      failures,
    )
  ) {
    throw new Error(`${language} comparison did not score the exact strict inventory`);
  }
  return {
    fixtureCount: scores.length + failures.length,
    minimumScore: failures.length === 0 ? Math.min(...scores.map((row) => row.score)) : 0,
    accepted: failures.length === 0 && scores.every((row) => row.score >= 99 && row.passed),
    scores,
    failures,
  };
}

function validateExpectedSlugSet(
  language: "en" | "ja",
  expectedSlugs: string[],
  expectedCount: number,
): void {
  if (expectedSlugs.length !== expectedCount || new Set(expectedSlugs).size !== expectedCount) {
    throw new Error(`${language} expected fixture inventory is not the fixed complete inventory`);
  }
}

function validateScoreContext(
  language: "en" | "ja",
  context: z.infer<typeof contextSchema>,
  geometrySlugs: string[],
  expectedRole: "reference" | "native-product",
  expectedNativePngSha256: ReadonlyMap<string, string> | undefined,
): void {
  if (
    (expectedRole === "native-product" && context.comparisonRole !== "native-product") ||
    (expectedRole === "reference" && context.comparisonRole === "native-product")
  ) {
    throw new Error(`${language} comparison role does not match its trusted caller`);
  }
  if (
    expectedRole === "native-product" &&
    geometrySlugs.some((slug) => expectedNativePngSha256?.has(slug) !== true)
  ) {
    throw new Error(`${language} native PNG pins are incomplete for geometry acceptance`);
  }
  const expectedSemantics =
    geometrySlugs.length === 0
      ? "rgb-v1"
      : expectedRole === "native-product"
        ? "actual-png-paint-aligned-rgb-channel-edge-support-v2+paint-projected-reference-v1"
        : "rgb-v1+paint-projected-reference-v1";
  if (
    context.scoreSemantics !== expectedSemantics ||
    (geometrySlugs.length === 0) === (context.paintProjectedReferenceEvidence !== undefined)
  ) {
    throw new Error(`${language} comparison score semantics are incomplete`);
  }
}
