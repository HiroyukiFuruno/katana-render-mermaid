import fs from "node:fs";
import path from "node:path";
import type { LanguageName } from "./managed-full-compare-input";
import {
  type PaintProjectedReferenceEvidence,
  parsePaintProjectedReferenceEvidence,
  validateLanguageScoreEvidence,
} from "./managed-full-compare-results";
import { fileSha256 } from "./mermaid-pair-manifest";
import type { NativeFrameEvidence } from "./managed-full-compare-language-native";
import { assertPaintProjectedReferenceFilePins, filePin, readJson } from "./managed-full-compare-language-files";
import type { FilePin } from "./managed-full-compare-language-types";
import {
  type NativeProductDimensionFailure,
  type NativeProductPaintReference,
  scoreNativeProductRows,
} from "./native-product-score";
import type { ReferencePair } from "./reference_pair_repository";
import { MagickOps } from "./reference_image_ops";

export function writeNativeProductScores(
  language: LanguageName,
  slugs: readonly string[],
  pairs: ReferencePair[],
  frames: NativeFrameEvidence["rows"],
  projected: Awaited<ReturnType<typeof import("./native-frame-evidence").scoreNativeFramePaintProjection>>,
  comparisonDirectory: string,
  inventory: unknown,
): ReturnType<typeof validateLanguageScoreEvidence> {
  const output = buildNativeProductComparison(pairs, frames, projected, comparisonDirectory, slugs.length, inventory);
  return validateLanguageScoreEvidence(
    language,
    [...slugs],
    output.scores,
    inventory,
    output.context,
    parsePaintProjectedReferenceEvidence(readJson(output.evidencePath)),
    {
      role: "native-product",
      pngSha256BySlug: new Map(frames.map((frame) => [frame.slug, frame.png.sha256])),
    },
    output.failures,
  );
}

export function requireNativeProductScoreEvidence(
  score: ReturnType<typeof validateLanguageScoreEvidence> | undefined,
): ReturnType<typeof validateLanguageScoreEvidence> {
  if (score === undefined) throw new Error("Formal Mermaid comparison requires native product score evidence");
  return score;
}

function buildNativeProductComparison(
  pairs: ReferencePair[],
  frames: NativeFrameEvidence["rows"],
  projected: Awaited<ReturnType<typeof import("./native-frame-evidence").scoreNativeFramePaintProjection>>,
  comparisonDirectory: string,
  expectedSlugCount: number,
  inventory: unknown,
) {
  const directory = path.join(comparisonDirectory, "native-product-comparison");
  fs.mkdirSync(directory, { mode: 0o700 });
  if (fileSha256(projected.evidencePath) !== projected.evidenceSha256) {
    throw new Error("Native projected reference evidence differs from its score pin");
  }
  const projectedEvidence = parsePaintProjectedReferenceEvidence(readJson(projected.evidencePath));
  const nativePngBySlug = new Map(frames.map((frame) => [frame.slug, frame.png]));
  assertPaintProjectedReferenceFilePins(
    projectedEvidence,
    directory,
    path.dirname(pairs[0]?.officialPath ?? directory),
    path.dirname(pairs[0]?.katanaPath ?? directory),
    path.dirname(pairs[0]?.katanaSvgPath ?? directory),
    path.dirname(projected.evidencePath),
    nativePngBySlug,
  );
  const projectedReferences = buildNativePaintReferences(projectedEvidence, frames, projected.evidenceSha256);
  const magickDirectory = path.join(directory, "magick");
  const scoreBatch = scoreNativeProductRows(
    pairs,
    frames,
    projected.scores,
    projectedReferences,
    new MagickOps(magickDirectory, null, "dark"),
    magickDirectory,
  );
  const evidencePath = path.join(directory, "paint-projected-reference-evidence.json");
  const context = nativeProductContext(expectedSlugCount, evidencePath, projected.evidenceSha256);
  fs.copyFileSync(projected.evidencePath, evidencePath, fs.constants.COPYFILE_EXCL);
  writeNativeProductFiles(directory, scoreBatch.scores, scoreBatch.failures, inventory, context);
  return { scores: scoreBatch.scores, failures: scoreBatch.failures, evidencePath, context };
}

function buildNativePaintReferences(
  evidence: PaintProjectedReferenceEvidence,
  frames: NativeFrameEvidence["rows"],
  evidenceSha256: string,
): ReadonlyMap<string, NativeProductPaintReference> {
  const framesBySlug = new Map(frames.map((frame) => [frame.slug, frame]));
  return new Map(evidence.pairs.map((pair) => {
    const frame = framesBySlug.get(pair.slug);
    if (frame === undefined) {
      throw new Error(`Missing native frame for projected reference: ${pair.slug}`);
    }
    if (
      path.resolve(pair.candidate.sourcePngPath) !== path.resolve(frame.png.path) ||
      pair.candidate.sourcePngSha256 !== frame.png.sha256
    ) {
      throw new Error(`Projected candidate PNG is not the native frame: ${pair.slug}`);
    }
    return [
      pair.slug,
      {
        projectedPng: {
          path: pair.projectedReference.pngPath,
          sha256: pair.projectedReference.pngSha256,
        },
        officialPngSha256: pair.official.sourcePngSha256,
        actualPngSha256: frame.png.sha256,
        evidenceSha256,
      },
    ] as const;
  }));
}

function nativeProductContext(
  expectedSlugCount: number,
  evidencePath: string,
  evidenceSha256: string,
) {
  return {
    mode: "strictVendorOriginal" as const,
    scope: "formal" as const,
    expectedSlugCount,
    emptySlugCount: 0 as const,
    scoreThreshold: 99 as const,
    formalAccepted: false as const,
    independentGold: false as const,
    comparisonRole: "native-product" as const,
    scoreSemantics:
      "actual-png-paint-aligned-rgb-channel-edge-support-v2+paint-projected-reference-v1" as const,
    paintProjectedReferenceEvidence: {
      path: path.basename(evidencePath),
      sha256: evidenceSha256,
    },
  };
}

function writeNativeProductFiles(
  directory: string,
  scores: ReturnType<typeof scoreNativeProductRows>["scores"],
  failures: NativeProductDimensionFailure[],
  inventory: unknown,
  context: ReturnType<typeof nativeProductContext>,
): void {
  const files = [
    ["scores.json", scores],
    ["failures.json", failures],
    ["fixture-inventory.json", inventory],
    ["reference-context.json", context],
  ] as const;
  for (const [name, value] of files) {
    fs.writeFileSync(
      path.join(directory, name),
      `${JSON.stringify(value, null, 2)}\n`,
      { flag: "wx", mode: 0o600 },
    );
  }
}
