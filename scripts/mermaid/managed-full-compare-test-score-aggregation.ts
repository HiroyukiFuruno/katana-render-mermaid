import { expect, test } from "bun:test";
import { validateLanguageScoreEvidence } from "./managed-full-compare-results";
import { slugs, validEvidence } from "./managed-full-compare-test-score-fixtures";

test("managed full aggregation rejects missing, duplicate, weak, and nonformal score evidence", () => {
  const expected = slugs(59);
  const valid = validEvidence(expected);
  const invalidCases = [
    { scores: valid.scores.slice(1), inventory: valid.inventory, context: valid.context },
    {
      scores: [valid.scores[0], ...valid.scores.slice(1, -1), valid.scores[0]],
      inventory: valid.inventory,
      context: valid.context,
    },
    {
      scores: valid.scores.map((row, index) => (index === 0 ? { ...row, score: 98.999 } : row)),
      inventory: valid.inventory,
      context: valid.context,
    },
    {
      scores: valid.scores.map((row, index) =>
        index === 0 ? { ...row, contentRmseScore: 80 } : row,
      ),
      inventory: valid.inventory,
      context: valid.context,
    },
    {
      scores: valid.scores,
      inventory: { ...valid.inventory, skippedEmpty: [{ slug: "skipped", reason: "empty" }] },
      context: valid.context,
    },
    {
      scores: valid.scores,
      inventory: valid.inventory,
      context: { ...valid.context, formalAccepted: true },
    },
  ];
  for (const value of invalidCases) {
    expect(() =>
      validateLanguageScoreEvidence("en", expected, value.scores, value.inventory, value.context),
    ).toThrow();
  }
  const belowGate = valid.scores.map((row, index) =>
    index === 0
      ? {
          ...row,
          score: 98.999,
          rgbScore: 98.999,
          canvasRmseScore: 98.999,
          canvasMaeScore: 98.999,
          contentRmseScore: 98.999,
          contentMaeScore: 98.999,
          passed: false,
        }
      : row,
  );
  const miss = validateLanguageScoreEvidence(
    "en",
    expected,
    belowGate,
    valid.inventory,
    valid.context,
  );
  expect(miss.accepted).toBe(false);
  expect(miss.minimumScore).toBe(98.999);
  expect(miss.scores[0]?.passed).toBe(false);
});

test("managed full aggregation rejects incomplete inventories and lowered score thresholds", () => {
  const expected = slugs(59);
  const valid = validEvidence(expected);
  expect(() =>
    validateLanguageScoreEvidence(
      "en",
      expected.slice(0, -1),
      valid.scores,
      valid.inventory,
      valid.context,
    ),
  ).toThrow();
  expect(() =>
    validateLanguageScoreEvidence(
      "en",
      expected,
      valid.scores.map((row) => ({ ...row, minScore: 98 })),
      valid.inventory,
      valid.context,
    ),
  ).toThrow();
});
