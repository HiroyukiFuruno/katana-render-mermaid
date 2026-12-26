import { z } from "zod";
import {
  PAINT_PROJECTED_REFERENCE_TARGET_SLUGS,
} from "./reference_svg_geometry";

export const NATIVE_FRAME_EVIDENCE_SCHEMA = "krr-mermaid-native-frame-evidence-v1" as const;
export const NATIVE_FRAME_TARGETS = PAINT_PROJECTED_REFERENCE_TARGET_SLUGS;

const digest = z.string().regex(/^[a-f0-9]{64}$/);
const filePin = z.object({ path: z.string().min(1), sha256: digest }).strict();
export const frame = z
  .object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    scale: z.number().positive(),
    scrollY: z.number().finite().nonnegative(),
  })
  .strict();

export const rowSchema = z
  .object({
    slug: z.string().min(1),
    inputSvg: filePin,
    sourcePng: filePin,
    wrapperHtml: filePin,
    png: filePin,
    stdout: filePin,
    stderr: filePin,
    exitEvidence: filePin,
    outputDirectory: z.string().min(1),
    frame,
    argv: z.array(z.string().min(1)).min(1),
    exitCode: z.literal(0),
  })
  .strict();

export const nativeFrameEvidenceSchema = z
  .object({
    schema: z.literal(NATIVE_FRAME_EVIDENCE_SCHEMA),
    language: z.enum(["en", "ja"]),
    probeBinary: filePin,
    runtime: filePin,
    sourceManifest: filePin,
    config: filePin,
    fontContext: filePin,
    rows: z.array(rowSchema),
  })
  .strict();

export type NativeFrameEvidence = z.infer<typeof nativeFrameEvidenceSchema>;
export type NativeFrameScoreInput = Pick<NativeFrameEvidence, "language"> & {
  rows: Array<Pick<NativeFrameEvidence["rows"][number], "slug" | "inputSvg" | "sourcePng" | "png">>;
};

export interface NativeFrameCaptureOptions {
  language: "en" | "ja";
  sourceSvgDirectory: string;
  sourcePngDirectory: string;
  outputDirectory: string;
  probeBinary: { path: string; sha256: string };
  runtime: { path: string; sha256: string };
  sourceManifest: { path: string; sha256: string };
  config: { path: string; sha256: string };
  fontContext: { path: string; sha256: string };
  root: string;
  scale: number;
  scrollY: number;
  slugs?: readonly string[];
}
