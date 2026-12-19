import path from "node:path";
import { validateLanguageScoreEvidence } from "./managed-full-compare-results";
import { scoreNativeFramePaintProjection } from "./native-frame-evidence";
import { MagickOps } from "./reference_image_ops";
import type { ReferencePair } from "./reference_pair_repository";
import { createEmptyDirectory, filePin, readJson } from "./managed-full-compare-language-files";
import { writeNativeProductScores } from "./managed-full-compare-language-product";
import type { PreparedManagedLanguage } from "./managed-full-compare-language-types";

export async function scoreNativeProduct(
  prepared: PreparedManagedLanguage,
): Promise<{
  score: ReturnType<typeof validateLanguageScoreEvidence>;
  accepted: boolean;
  comparison?: ReturnType<typeof filePin>;
  productComparison?: ReturnType<typeof filePin>;
  productFailures?: ReturnType<typeof filePin>;
} | undefined> {
  const evidence = prepared.nativeEvidenceValue;
  if (evidence === undefined) return undefined;
  const pairs: ReferencePair[] = prepared.slugs.map((slug) => ({
    slug,
    officialPath: path.join(prepared.input.officialPairDirectory, `${slug}.png`),
    katanaPath: path.join(prepared.paths.rasterPairs, `${slug}.png`),
    officialSvgPath: path.join(prepared.input.officialPairDirectory, `${slug}.svg`),
    katanaSvgPath: path.join(prepared.paths.svgDirectory, `${slug}.svg`),
  }));
  const projectionDirectory = path.join(
    prepared.paths.comparisonDirectory,
    "native-frame-paint-projection",
  );
  createEmptyDirectory(projectionDirectory);
  const nativeComparison = await scoreNativeFramePaintProjection(
    pairs,
    evidence,
    projectionDirectory,
    "dark",
    new MagickOps(
      path.join(prepared.paths.comparisonDirectory, "native-frame-paint-magick"),
      null,
      "dark",
    ),
  );
  const accepted = [...nativeComparison.scores.values()].every(
    (row) => row.score >= 99 && row.structuralIntegrityAccepted,
  );
  const score = writeNativeProductScores(
    prepared.language,
    prepared.slugs,
    pairs,
    evidence.rows,
    nativeComparison,
    prepared.paths.comparisonDirectory,
    readJson(
      path.join(prepared.paths.comparisonDirectory, "fixture-inventory.json"),
    ),
  );
  return {
    score,
    accepted,
    comparison: filePin(nativeComparison.evidencePath),
    productComparison: filePin(
      path.join(
        prepared.paths.comparisonDirectory,
        "native-product-comparison",
        "scores.json",
      ),
    ),
    productFailures: filePin(
      path.join(
        prepared.paths.comparisonDirectory,
        "native-product-comparison",
        "failures.json",
      ),
    ),
  };
}
