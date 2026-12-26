import { pngDimensions, pngName } from "./native-frame-evidence-png";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { assertExactlyOneReportedInputSha } from "./native-frame-reference-capture";
import { fileSha256 } from "./mermaid-pair-manifest";
import {
  readNativeFrameCaptureConfig,
  readNativeFrameFontContext,
} from "./native-frame-capture-context";
import { nativeFrameCaptureWrapper } from "./native-frame-browser";
import { MagickOps } from "./reference_image_ops";
import {
  isPaintProjectedReferenceTargetSlug,
  PAINT_PROJECTED_REFERENCE_TARGET_SLUGS_JA,
} from "./reference_svg_geometry";
import {
  NATIVE_FRAME_TARGETS,
  nativeFrameEvidenceSchema,
  rowSchema,
} from "./native-frame-evidence-schema";
import type { NativeFrameEvidence } from "./native-frame-evidence-schema";

export function parseNativeFrameEvidence(value: unknown): NativeFrameEvidence {
  return nativeFrameEvidenceSchema.parse(value);
}

export function verifyNativeFrameEvidence(
  value: unknown,
  expectedLanguage: "en" | "ja",
  expectedSlugs?: readonly string[],
): NativeFrameEvidence {
  const evidence = parseNativeFrameEvidence(value);
  if (evidence.language !== expectedLanguage) throw new Error("Native frame language differs");
  verifyRequestedFrameInventory(evidence, expectedLanguage, expectedSlugs);
  verifyPin(evidence.probeBinary, "native frame probe binary");
  verifyPin(evidence.runtime, "native frame runtime");
  verifyPin(evidence.sourceManifest, "native frame source manifest");
  const config = readNativeFrameCaptureConfig(evidence.config);
  readNativeFrameFontContext(evidence.fontContext);
  if (
    evidence.rows.some(
      (row) => row.frame.scale !== config.scale || row.frame.scrollY !== config.scrollY,
    )
  ) {
    throw new Error("Native frame rows differ from the pinned capture config");
  }
  const decoder = new MagickOps(
    path.join(process.cwd(), "tmp", "native-frame-image-validation"),
    null,
    "dark",
  );
  for (const row of evidence.rows) verifyRow(row, evidence.probeBinary.path, decoder);
  return evidence;
}

function verifyRequestedFrameInventory(
  evidence: NativeFrameEvidence,
  language: "en" | "ja",
  requestedSlugs?: readonly string[],
): void {
  const languageTargets =
      language === "ja" ? PAINT_PROJECTED_REFERENCE_TARGET_SLUGS_JA : NATIVE_FRAME_TARGETS,
    targets = requestedSlugs ?? languageTargets,
    geometryTargets = targets.filter(isPaintProjectedReferenceTargetSlug),
    actual = evidence.rows.map((row) => row.slug);
  if (
    geometryTargets.length !== languageTargets.length ||
    languageTargets.some((slug) => !geometryTargets.includes(slug)) ||
    new Set(targets).size !== targets.length
  ) {
    throw new Error("Native frame inventory must contain the exact C4/Tree target set");
  }
  if (
    actual.length !== targets.length ||
    new Set(actual).size !== actual.length ||
    JSON.stringify(actual) !== JSON.stringify(targets)
  ) {
    throw new Error("Native frame inventory differs from the exact requested fixture set");
  }
}

function verifyRow(row: z.infer<typeof rowSchema>, probePath: string, decoder: MagickOps): void {
  verifyPin(row.inputSvg, `${row.slug} input SVG`);
  verifyPin(row.sourcePng, `${row.slug} source PNG`);
  verifyPin(row.wrapperHtml, `${row.slug} wrapper HTML`);
  verifyPin(row.png, `${row.slug} native PNG`);
  verifyPin(row.stdout, `${row.slug} probe stdout`);
  verifyPin(row.stderr, `${row.slug} probe stderr`);
  verifyPin(row.exitEvidence, `${row.slug} probe exit`);
  verifyWrapper(row);
  verifyProbe(row, probePath);
  verifyDecodedImages(row, decoder);
}

function verifyWrapper(row: z.infer<typeof rowSchema>): void {
  const svgText = fs.readFileSync(row.inputSvg.path, "utf8"),
    wrapperText = fs.readFileSync(row.wrapperHtml.path, "utf8");
  if (!wrapperText.includes(svgText))
    throw new Error(`Native frame wrapper does not contain its input SVG: ${row.slug}`);
  if (
    wrapperText !==
    nativeFrameCaptureWrapper(svgText, { width: row.frame.width, height: row.frame.height })
  ) {
    throw new Error(`Native frame wrapper differs from the managed capture template: ${row.slug}`);
  }
}

function verifyProbe(row: z.infer<typeof rowSchema>, probePath: string): void {
  const expectedOutput = path.resolve(row.outputDirectory),
    expectedArgs = [
      probePath,
      "--input",
      row.wrapperHtml.path,
      "--output",
      expectedOutput,
      "--width",
      String(row.frame.width),
      "--height",
      String(row.frame.height),
      "--scale",
      String(row.frame.scale),
      "--scroll-y",
      String(row.frame.scrollY),
    ];
  if (JSON.stringify(row.argv) !== JSON.stringify(expectedArgs) || row.exitCode !== 0)
    throw new Error(`Native frame probe binding differs: ${row.slug}`);
  if (path.resolve(row.png.path) !== path.join(expectedOutput, pngName(row.frame)))
    throw new Error(`Native frame PNG path differs: ${row.slug}`);
  const sourceFrame = pngDimensions(row.sourcePng.path);
  if (sourceFrame.width !== row.frame.width || sourceFrame.height !== row.frame.height) {
    throw new Error(`Native frame source PNG dimensions differ: ${row.slug}`);
  }
  const exit = JSON.parse(fs.readFileSync(row.exitEvidence.path, "utf8")) as unknown;
  if (
    typeof exit !== "object" ||
    exit === null ||
    JSON.stringify(exit) !== JSON.stringify({ exitCode: 0, signal: null, error: null })
  ) {
    throw new Error(`Native frame probe did not record a clean exit: ${row.slug}`);
  }
  const stdout = fs.readFileSync(row.stdout.path, "utf8");
  assertExactlyOneReportedInputSha(stdout, row.wrapperHtml.sha256);
  if (
    !stdout.includes(`width=${row.frame.width}`) ||
    !stdout.includes(`height=${row.frame.height}`) ||
    !stdout.includes(`scale=${row.frame.scale}`) ||
    !stdout.includes(`scroll_y=${row.frame.scrollY}`)
  ) {
    throw new Error(`Native frame probe output does not bind the recorded frame: ${row.slug}`);
  }
}

function verifyDecodedImages(row: z.infer<typeof rowSchema>, decoder: MagickOps): void {
  const png = fs.readFileSync(row.png.path);
  if (png.length < 24 || png[0] !== 0x89 || png.toString("ascii", 1, 4) !== "PNG")
    throw new Error(`Native frame PNG is invalid: ${row.slug}`);
  if (png.readUInt32BE(16) !== row.frame.width || png.readUInt32BE(20) !== row.frame.height)
    throw new Error(`Native frame PNG dimensions differ: ${row.slug}`);
  for (const [label, filePath] of [
    ["source", row.sourcePng.path],
    ["native", row.png.path],
  ] as const) {
    const size = decoder.imageSize(filePath);
    if (size.width !== row.frame.width || size.height !== row.frame.height) {
      throw new Error(`Decoded ${label} PNG dimensions differ: ${row.slug}`);
    }
  }
}

function verifyPin(pin: { path: string; sha256: string }, label: string): void {
  const resolved = path.resolve(pin.path);
  if (resolved !== pin.path || !fs.existsSync(resolved) || fileSha256(resolved) !== pin.sha256) {
    throw new Error(`${label} changed or is not an absolute regular file`);
  }
  if (!fs.lstatSync(resolved).isFile() || fs.lstatSync(resolved).isSymbolicLink()) {
    throw new Error(`${label} must be a regular file`);
  }
}
