import { z } from "zod";
import { paintProjectedReferenceEvidenceSchema, inventorySchema, contextSchema } from "./managed-full-compare-results-schemas";
import type { NativeProductFailure, ScoreRow } from "./managed-full-compare-results-schemas";
import { sameStrings } from "./managed-full-compare-results-projected-validation";
import { scoreRowIsInvalid } from "./managed-full-compare-results-score-row-validation";

export function isAcceptedScoreSet(
  scores: ScoreRow[],
  inventory: z.infer<typeof inventorySchema>,
  expectedSlugs: string[],
  expectedCount: number,
  projectedEvidence: z.infer<typeof paintProjectedReferenceEvidenceSchema> | null,
  context: z.infer<typeof contextSchema>,
  expectedRole: "reference" | "native-product",
  expectedNativePngSha256: ReadonlyMap<string, string> | undefined,
  knownFailures: NativeProductFailure[],
): boolean {
  if (
    !sameStrings(inventory.expected, expectedSlugs) ||
    !sameStrings(inventory.scored, expectedSlugs) ||
    inventory.skippedEmpty.length !== 0 ||
    context.expectedSlugCount !== expectedCount ||
    scores.length + knownFailures.length !== expectedCount ||
    new Set([...scores.map((row) => row.slug), ...knownFailures.map((failure) => failure.slug)])
      .size !== expectedCount ||
    !sameStrings(
      [...scores.map((row) => row.slug), ...knownFailures.map((failure) => failure.slug)].sort(),
      [...expectedSlugs].sort(),
    )
  ) {
    return false;
  }
  return !scores.some((row) =>
    scoreRowIsInvalid(row, projectedEvidence, context, expectedRole, expectedNativePngSha256),
  );
}
