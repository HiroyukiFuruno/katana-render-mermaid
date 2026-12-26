import path from "node:path";
import { fileSha256 } from "./mermaid-pair-manifest";
import type { ReferencePair } from "./reference_pair_repository";
import {
  isPaintProjectedReferenceTargetSlug,
  PAINT_PROJECTED_REFERENCE_TARGET_SLUGS_JA,
} from "./reference_svg_geometry";
import {
  type PaintProjectedReferenceRun,
  scorePaintProjectedReferenceTargets,
} from "./reference_svg_geometry_scoring";
import { MagickOps } from "./reference_image_ops";
import { NATIVE_FRAME_TARGETS } from "./native-frame-evidence-schema";
import type { NativeFrameScoreInput } from "./native-frame-evidence-schema";

export async function scoreNativeFramePaintProjection(
  pairs: readonly ReferencePair[],
  evidence: NativeFrameScoreInput,
  comparisonDirectory: string,
  theme: "dark" | "light",
  magick: MagickOps,
): Promise<PaintProjectedReferenceRun> {
  const rows = new Map(evidence.rows.map((row) => [row.slug, row]));
  const nativePairs = pairs
    .filter((pair) => isPaintProjectedReferenceTargetSlug(pair.slug))
    .map((pair) => {
      const row = rows.get(pair.slug);
      if (row === undefined) throw new Error(`Missing native frame row: ${pair.slug}`);
      if (
        path.resolve(row.inputSvg.path) !== path.resolve(pair.katanaSvgPath) ||
        row.inputSvg.sha256 !== fileSha256(pair.katanaSvgPath)
      ) {
        throw new Error(`Native frame input SVG is not the current candidate: ${pair.slug}`);
      }
      if (
        path.resolve(row.sourcePng.path) !== path.resolve(pair.katanaPath) ||
        row.sourcePng.sha256 !== fileSha256(pair.katanaPath)
      ) {
        throw new Error(`Native frame source PNG is not the current candidate: ${pair.slug}`);
      }
      return { ...pair, katanaPath: row.png.path };
    });
  const expectedCount =
    evidence.language === "ja"
      ? PAINT_PROJECTED_REFERENCE_TARGET_SLUGS_JA.length
      : NATIVE_FRAME_TARGETS.length;
  if (nativePairs.length !== expectedCount) {
    throw new Error("Native frame scoring does not contain the exact target inventory");
  }
  magick.prepare();
  return scorePaintProjectedReferenceTargets(nativePairs, comparisonDirectory, theme, magick);
}
