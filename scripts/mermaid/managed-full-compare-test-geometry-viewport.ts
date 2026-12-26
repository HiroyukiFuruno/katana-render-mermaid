import { expect, test } from "bun:test";
import { parsePaintProjectedReferenceEvidence } from "./managed-full-compare-results";
import { slugs } from "./managed-full-compare-test-score-fixtures";
import {
  validGeometryEvidence,
  validateNativeGeometryEvidence,
} from "./managed-full-compare-test-geometry-fixtures";

test("projected raster evidence preserves fixed-viewport history and requires current raw viewport pins", () => {
  const expected = slugs(59);
  expected[0] = "08-04-c4-component";
  const evidence = validGeometryEvidence(expected);
  const legacy = {
    ...evidence.geometry,
    browser: {
      version: "Chromium 156",
      executablePath: "/repo/chromium",
      executableSha256: "a".repeat(64),
      viewport: { width: 1520, height: 845, deviceScaleFactor: 1 },
    },
    pairs: evidence.geometry.pairs.map((pair) => ({
      ...pair,
      projectedReference: {
        svgPath: pair.projectedReference.svgPath,
        svgSha256: pair.projectedReference.svgSha256,
        pngPath: pair.projectedReference.pngPath,
        pngSha256: pair.projectedReference.pngSha256,
        width: pair.projectedReference.width,
        height: pair.projectedReference.height,
        graphicsElementCount: pair.projectedReference.graphicsElementCount,
        paintVisibilitySha256: pair.projectedReference.paintVisibilitySha256,
      },
    })),
  };
  expect(() => parsePaintProjectedReferenceEvidence(legacy)).not.toThrow();
  expect(() => validateNativeGeometryEvidence(expected, evidence, { geometry: legacy })).toThrow(
    "Formal comparison requires current raw viewport projection evidence",
  );
  const current = {
    ...legacy,
    browser: {
      version: "Chromium 156",
      executablePath: "/repo/chromium",
      executableSha256: "a".repeat(64),
      captureViewportPolicy:
        "browser-candidate-paint-projected-onto-official-geometry-raw-viewport-v2" as const,
      initialViewport: { width: 1520, height: 845, deviceScaleFactor: 1 },
    },
    pairs: legacy.pairs.map((pair) => ({
      ...pair,
      projectedReference: {
        ...pair.projectedReference,
        candidateCaptureViewport: { width: 320, height: 220, deviceScaleFactor: 1 as const },
        officialCaptureViewport: { width: 320, height: 220, deviceScaleFactor: 1 as const },
      },
    })),
  };
  expect(() => parsePaintProjectedReferenceEvidence(current)).not.toThrow();
  const mismatchedOfficial = {
    ...current,
    pairs: current.pairs.map((pair) => ({
      ...pair,
      projectedReference: {
        ...pair.projectedReference,
        officialCaptureViewport: { width: 319, height: 220, deviceScaleFactor: 1 as const },
      },
    })),
  };
  expect(() => parsePaintProjectedReferenceEvidence(mismatchedOfficial)).toThrow(
    "Official capture viewport differs from projected PNG dimensions",
  );
});
