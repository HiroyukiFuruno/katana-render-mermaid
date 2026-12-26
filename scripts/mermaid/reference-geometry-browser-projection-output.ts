import fs from "node:fs";
import path from "node:path";
import { fileSha256 } from "./mermaid-pair-manifest";
import { NATIVE_FRAME_TARGETS, type NativeFrameScoreInput } from "./native-frame-evidence";
import { type PaintProjectedReferenceInput } from "./neutral-svg-browser-rasterizer";
import { MagickOps } from "./reference_image_ops";
import { type ReferencePair } from "./reference_pair_repository";
import { type PaintProjectionFixture, createPaintProjectionInput, paintProjectionSvgWithIds } from "./reference-geometry-browser-projection-fixture";

export function createNativeShapeBridgeFixture(fixture: PaintProjectionFixture): {
  evidence: NativeFrameScoreInput;
  pairs: ReferencePair[];
  alteredPngs: ReadonlyMap<string, string>;
} {
  const svgPath = fixture.input.candidateSvgPath;
  const sourcePngPath = fixture.input.candidatePngPath;
  const alteredPngs = new Map<string, string>([
    [NATIVE_FRAME_TARGETS[1], fixture.missingLabelPngPath],
    [NATIVE_FRAME_TARGETS[2], fixture.missingEdgePngPath],
  ]);
  const rows = NATIVE_FRAME_TARGETS.map((slug) => {
    const png = alteredPngs.get(slug) ?? sourcePngPath;
    return {
      slug,
      inputSvg: { path: svgPath, sha256: fixture.input.candidateSvgSha256 },
      sourcePng: { path: sourcePngPath, sha256: fixture.input.candidatePngSha256 },
      png: { path: png, sha256: fileSha256(png) },
    };
  });
  return {
    alteredPngs,
    evidence: {
      language: "en",
      rows,
    },
    pairs: NATIVE_FRAME_TARGETS.map((slug) => ({
      slug,
      officialPath: fixture.input.officialPngPath,
      katanaPath: fixture.input.candidatePngPath,
      officialSvgPath: fixture.input.officialSvgPath,
      katanaSvgPath: svgPath,
    })),
  };
}

export interface PaintProjectionObservation {
  fixture: PaintProjectionFixture;
  projectedBrowser: { path: string; sha256: string };
  neutralBrowser: { path: string; sha256: string };
  projectedReferencePngPath: string;
  neutralOfficialPngPath: string;
  neutralCandidatePngPath: string;
  magick: MagickOps;
  projectedDirectory: string;
  neutralDirectory: string;
}

export function requirePaintProjectionObservation(
  observation: PaintProjectionObservation | undefined,
): PaintProjectionObservation {
  if (observation === undefined) throw new Error("Paint projection fixture was not initialized");
  return observation;
}

export function projectionOutput(
  input: PaintProjectedReferenceInput,
  output: string,
  slug: string,
): PaintProjectedReferenceInput {
  return {
    ...input,
    slug,
    outputSvgPath: path.join(output, `${slug}-reference.svg`),
    outputPngPath: path.join(output, `${slug}-reference.png`),
  };
}

export function invalidProjectionInput(root: string, output: string, slug: string) {
  const source = path.join(root, `${slug}-source`);
  fs.mkdirSync(source, { mode: 0o700 });
  const input = createPaintProjectionInput(
    source,
    paintProjectionSvgWithIds(["official-root", "target-a", "target-b"], "#444444"),
    paintProjectionSvgWithIds(["candidate-root", "shared", "shared"], "#4682d8"),
  );
  return projectionOutput(input, output, slug);
}
