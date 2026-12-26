import type { ReferenceScoreRow } from "./reference_score";
import { validateLanguageScoreEvidence } from "./managed-full-compare-results";
import { nativePngPins } from "./managed-full-compare-test-score-fixtures";
import { validEvidence } from "./managed-full-compare-test-score-fixtures";

export function validGeometryEvidence(expected: string[], accepted = true) {
  const base = validEvidence(expected),
    slug = expected[0] ?? "08-04-c4-component",
    evidenceSha256 = "b".repeat(64),
    score = 99,
    roi = { x: 10, y: 10, width: 300, height: 200 };
  const scores: ReferenceScoreRow[] = base.scores.map((row, index) =>
    index === 0
      ? {
          ...row,
          score,
          rgbScore: 80,
          scoreSemantics:
            "actual-png-paint-aligned-rgb-channel-edge-support-v2+paint-projected-reference-v1" as const,
          canvasRmseScore: 80,
          canvasMaeScore: 80,
          contentRmseScore: 80,
          contentMaeScore: 80,
          passed: accepted,
          actualPngShape: {
            policy: "paint-aligned-rgb-channel-edge-support-v2" as const,
            score,
            fullCanvasScore: 99,
            foregroundUnionScore: 99,
            officialPngSha256: "a".repeat(64),
            actualPngSha256: "f".repeat(64),
            projectedReferencePngSha256: "c".repeat(64),
            projectionEvidenceSha256: evidenceSha256,
            width: 320,
            height: 220,
            roi,
          },
          paintProjectedReference: {
            policy: "raw-svg-geometry-candidate-computed-paint-v1" as const,
            score,
            structuralIntegrityAccepted: accepted,
            reasons: accepted ? [] : ["$svg:transform"],
            maxTransformDelta: accepted ? 0 : 0.00002,
            fullCanvasRmseScore: 99,
            fullCanvasMaeScore: 99,
            contentRmseScore: 99,
            contentMaeScore: 99,
            width: 320,
            height: 220,
            evidenceSha256,
            roi,
          },
        }
      : row,
  );
  const record = (role: "official" | "candidate") => ({
    svgPath: `/repo/${role}/${slug}.svg`,
    svgSha256: "a".repeat(64),
    sourcePngPath: `/repo/${role}/${slug}.png`,
    sourcePngSha256: "a".repeat(64),
  });
  const projectedReference = {
    svgPath: `/repo/paint-projected-reference/${slug}-reference.svg`,
    svgSha256: "b".repeat(64),
    pngPath: `/repo/paint-projected-reference/${slug}-reference.png`,
    pngSha256: "c".repeat(64),
    width: 320,
    height: 220,
    candidateCaptureViewport: { width: 320, height: 220, deviceScaleFactor: 1 as const },
    officialCaptureViewport: { width: 320, height: 220, deviceScaleFactor: 1 as const },
    graphicsElementCount: 8,
    paintVisibilitySha256: "d".repeat(64),
  };
  const projectedMetrics = {
    fullCanvasRmseScore: 99,
    fullCanvasMaeScore: 99,
    contentRmseScore: 99,
    contentMaeScore: 99,
    score: 99,
    roi,
    width: 320,
    height: 220,
  };
  return {
    scores,
    inventory: base.inventory,
    context: {
      ...base.context,
      comparisonRole: "native-product",
      scoreSemantics:
        "actual-png-paint-aligned-rgb-channel-edge-support-v2+paint-projected-reference-v1",
      paintProjectedReferenceEvidence: {
        path: "paint-projected-reference-evidence.json",
        sha256: evidenceSha256,
      },
    },
    geometry: {
      schema: "krr-mermaid-paint-projected-reference-evidence-v1",
      policy: "raw-svg-geometry-candidate-computed-paint-v1",
      structuralPolicy: "ordered-svg-tree-and-nonpaint-plus-computed-paint-visibility-v2",
      renderer: "pinned-playwright-chromium-svg-capture-v1",
      host: { platform: "darwin", arch: "arm64" },
      browser: {
        version: "Chromium 156",
        executablePath: "/repo/chromium",
        executableSha256: "a".repeat(64),
        captureViewportPolicy:
          "browser-candidate-paint-projected-onto-official-geometry-raw-viewport-v2" as const,
        initialViewport: { width: 1520, height: 845, deviceScaleFactor: 1 },
      },
      pairs: [
        {
          slug,
          structuralIntegrity: {
            accepted,
            reasons: accepted ? [] : ["$svg:transform"],
            maxTransformDelta: accepted ? 0 : 0.00002,
            signatureSha256: "c".repeat(64),
          },
          official: record("official"),
          candidate: record("candidate"),
          projectedReference,
          projectedMetrics,
        },
      ],
    },
  };
}

export function validateNativeGeometryEvidence(
  expected: string[],
  evidence: ReturnType<typeof validGeometryEvidence>,
  overrides: {
    scores?: unknown;
    context?: unknown;
    geometry?: unknown;
    pins?: ReadonlyMap<string, string>;
    knownFailures?: Array<{
      slug: string;
      reason: "paint-projected-raster-dimensions-differ";
      official: { width: number; height: number };
      actual: { width: number; height: number };
    }>;
  } = {},
): ReturnType<typeof validateLanguageScoreEvidence> {
  return validateLanguageScoreEvidence(
    "en",
    expected,
    overrides.scores ?? evidence.scores,
    evidence.inventory,
    overrides.context ?? evidence.context,
    overrides.geometry ?? evidence.geometry,
    { role: "native-product", pngSha256BySlug: overrides.pins ?? nativePngPins(expected) },
    overrides.knownFailures ?? [],
  );
}
