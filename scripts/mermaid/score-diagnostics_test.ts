import { expect, test } from "bun:test";
import { scoreSummary } from "./score-diagnostics";

test("diagnostics report sorted indices without disclosing fixture text", () => {
  expect(
    scoreSummary("en", "product", ["private", "another"], {
      minimumScore: 0,
      accepted: false,
      scores: [{ slug: "private", passed: false, score: 98.5 }],
      failures: [
        {
          slug: "another",
          reason: "private",
          official: { width: 100, height: 75 },
          actual: { width: 100, height: 74 },
        },
      ],
    }),
  ).toEqual([
    "score-check en product minimum 0.000000 accepted 0",
    "score-check en product fixture 1 score 98.500000",
    "score-check en product fixture 0 dimensions 100x75 100x74",
  ]);
});
