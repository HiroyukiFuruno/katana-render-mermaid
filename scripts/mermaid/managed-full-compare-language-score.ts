import path from "node:path";
import { traceScore } from "./score-diagnostics";
import {
  parsePaintProjectedReferenceEvidence,
  validateLanguageScoreEvidence,
} from "./managed-full-compare-results";
import {
  assertPaintProjectedReferenceFilePins,
  assertProjectedEvidenceEnvelope,
  expectedGeometrySlugs,
  filePin,
  readJson,
} from "./managed-full-compare-language-files";
import { requireNativeProductScoreEvidence } from "./managed-full-compare-language-product";
import { scoreNativeProduct } from "./managed-full-compare-language-native-score";
import { runScoringStep } from "./managed-full-compare-language-process";
import type {
  LanguageAcceptance,
  ManagedStep,
  PreparedManagedLanguage,
} from "./managed-full-compare-language-types";
import { requireScoreProcessOutcome } from "./managed-full-compare-process";

export async function scoreManagedLanguage(
  prepared: PreparedManagedLanguage,
  steps: ManagedStep[],
): Promise<LanguageAcceptance> {
  const { request, language, input, paths, slugs } = prepared;
  const scoring = runScoringStep(
    request,
    path.dirname(paths.workspace),
    steps,
    `${language}-strict-score`,
    scoringArgv(prepared),
  );
  const contextPath = path.join(paths.comparisonDirectory, "reference-context.json");
  const projectedEvidencePath = path.join(
    paths.comparisonDirectory,
    "paint-projected-reference-evidence.json",
  );
  const contextValue = readJson(contextPath);
  const projectedEvidence =
    expectedGeometrySlugs(slugs).length > 0
      ? parsePaintProjectedReferenceEvidence(readJson(projectedEvidencePath))
      : undefined;
  if (projectedEvidence !== undefined) {
    assertProjectedEvidenceEnvelope(contextValue, projectedEvidencePath);
    assertPaintProjectedReferenceFilePins(
      projectedEvidence,
      paths.comparisonDirectory,
      input.officialPairDirectory,
      paths.rasterPairs,
      paths.svgDirectory,
    );
  }
  const score = validateLanguageScoreEvidence(
    language,
    slugs,
    readJson(path.join(paths.comparisonDirectory, "scores.json")),
    readJson(path.join(paths.comparisonDirectory, "fixture-inventory.json")),
    contextValue,
    projectedEvidence,
  );
  traceScore(language, "reference", slugs, score);
  requireScoreProcessOutcome(scoring, score.accepted);
  const nativeResult = await scoreNativeProduct(prepared);
  const requiredNativeProductScore = requireNativeProductScoreEvidence(nativeResult?.score);
  const nativeFrameAccepted = nativeResult?.accepted ?? true;
  traceScore(language, "product", slugs, requiredNativeProductScore);
  return {
    language,
    fixtureCount: score.fixtureCount,
    minimumScore: Math.min(score.minimumScore, requiredNativeProductScore.minimumScore),
    accepted: score.accepted && nativeFrameAccepted && requiredNativeProductScore.accepted,
    failedScores: [...score.scores, ...requiredNativeProductScore.scores]
      .filter((row) => !row.passed || row.score < 99)
      .map(({ slug, score: value, minScore }) => ({
        slug,
        score: value,
        minScore,
      })),
    failures: requiredNativeProductScore.failures,
    fixtureSources: prepared.fixtureSources,
    buildReceipt: prepared.buildReceiptPath,
    nativeBindings: filePin(path.join(paths.svgDirectory, "render-bindings.json")),
    rasterReceipt: filePin(paths.rasterReceipt),
    rasterProcessEvidence: filePin(paths.rasterEvidence),
    comparison: filePin(path.join(paths.comparisonDirectory, "scores.json")),
    bindingConfig: filePin(paths.bindingConfig),
    nativeFrameBuildProof: filePin(prepared.buildProof.stdoutPath),
    ...(prepared.nativeFrameEvidence === undefined
      ? {}
      : { nativeFrameEvidence: prepared.nativeFrameEvidence }),
    ...(nativeResult?.comparison === undefined
      ? {}
      : { nativeFrameComparison: nativeResult.comparison }),
    ...(nativeResult?.productComparison === undefined
      ? {}
      : { nativeProductComparison: nativeResult.productComparison }),
    ...(nativeResult?.productFailures === undefined
      ? {}
      : { nativeProductFailures: nativeResult.productFailures }),
  };
}

function scoringArgv(prepared: PreparedManagedLanguage): string[] {
  const { request, input, paths } = prepared;
  return [
    request.tools.bun.path,
    "run",
    "scripts/mermaid/reference-compare.ts",
    "--official",
    input.officialPairDirectory,
    "--katana",
    paths.rasterPairs,
    "--katana-svg-dir",
    paths.svgDirectory,
    "--fixtures-dir",
    paths.candidateFixtures,
    "--fixture-glob",
    "*.md",
    "--output",
    paths.comparisonDirectory,
    "--theme",
    "dark",
    "--min-score",
    "99",
    "--reference-mode",
    "strictVendorOriginal",
    "--reference-scope",
    "formal",
    "--raster-binding-config",
    paths.bindingConfig,
    "--raster-binding-config-sha",
    prepared.bindingSha256,
  ];
}
