import { test, expectLowContrastC4ProductScore } from "./reference-geometry-browser-controls";

export function registerLowContrastCases(): void {
  test.describe("low-contrast C4 color changes pass the paint-aligned actual PNG gate", () => {
    test("keeps RGB below 99 while actual PNG shape passes", ({ lowContrastC4 }) => {
      const { root, pair, projection } = lowContrastC4;
      expectLowContrastC4ProductScore(root, pair, projection);
    });
  });
}
