import { expect, test } from "bun:test";
import { ReferenceScorer } from "katana-render-validation/reference-score/reference_score";
import { ReferenceScorePolicy } from "./reference_score_policy";
import { isNeutralGeometryTargetSlug } from "./reference_svg_geometry";

const pair = (slug: string) => ({
  pair: { slug },
  officialCanvasPath: "official-canvas.png",
  katanaCanvasPath: "katana-canvas.png",
  officialContentPath: "official-content.png",
  katanaContentPath: "katana-content.png",
  pairImagePath: "pair.png",
});

test("Mermaid injects its floor policy and neutral geometry adapter into the shared scorer", () => {
  const scorer = new ReferenceScorer(
    { compareNormalizedError: () => 0 },
    new ReferenceScorePolicy(99, undefined, []),
    isNeutralGeometryTargetSlug,
  );
  const [score] = scorer.score([pair("28-zen-uml")]);
  expect(score?.minScore).toBe(99);
  expect(score?.passed).toBe(true);
  expect(isNeutralGeometryTargetSlug("08-01-c4-context-simple")).toBe(true);
});

test("Mermaid neutral geometry still requires paint-projected evidence", () => {
  const scorer = new ReferenceScorer(
    { compareNormalizedError: () => 0 },
    new ReferenceScorePolicy(99, undefined, []),
    isNeutralGeometryTargetSlug,
  );
  expect(() => scorer.score([pair("08-01-c4-context-simple")], new Map(), true)).toThrow(
    "Paint-projected reference evidence is required for 08-01-c4-context-simple",
  );
});
