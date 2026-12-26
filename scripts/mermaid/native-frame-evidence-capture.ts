import { pngDimensions, pngName } from "./native-frame-evidence-png";
import { PAINT_PROJECTED_REFERENCE_TARGET_SLUGS_JA } from "./reference_svg_geometry";
import fs from "node:fs";
import path from "node:path";
import { captureFontEnvironment } from "katana-render-validation/native-build/font-environment";
import { fileSha256 } from "./mermaid-pair-manifest";
import {
  assertNativeFrameFontContext,
  readNativeFrameCaptureConfig,
} from "./native-frame-capture-context";
import { nativeFrameCaptureWrapper } from "./native-frame-browser";
import {
  NATIVE_FRAME_EVIDENCE_SCHEMA,
  NATIVE_FRAME_TARGETS,
} from "./native-frame-evidence-schema";
import type { NativeFrameCaptureOptions, NativeFrameEvidence } from "./native-frame-evidence-schema";
import { verifyNativeFrameEvidence } from "./native-frame-evidence-verify";

export function captureNativeFrameEvidence(
  options: NativeFrameCaptureOptions,
): NativeFrameEvidence {
  const normalized = {
    ...options,
    sourceSvgDirectory: path.resolve(options.sourceSvgDirectory),
    sourcePngDirectory: path.resolve(options.sourcePngDirectory),
    outputDirectory: path.resolve(options.outputDirectory),
    root: path.resolve(options.root),
  };
  const config = readNativeFrameCaptureConfig(options.config);
  if (config.scale !== options.scale || config.scrollY !== options.scrollY) {
    throw new Error("Native frame capture arguments differ from the pinned config");
  }
  assertNativeFrameFontContext(options.fontContext, captureFontEnvironment(normalized.root));
  fs.mkdirSync(normalized.outputDirectory, { recursive: true, mode: 0o700 });
  const targets = requestedFrameTargets(normalized),
    evidence = buildNativeFrameEvidence(normalized, targets);
  verifyNativeFrameEvidence(evidence, normalized.language, targets);
  assertNativeFrameFontContext(options.fontContext, captureFontEnvironment(normalized.root));
  const evidencePath = path.join(options.outputDirectory, "native-frame-evidence.json");
  fs.writeFileSync(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`, {
    flag: "wx",
    mode: 0o600,
  });
  return evidence;
}

function requestedFrameTargets(options: NativeFrameCaptureOptions): readonly string[] {
  const languageTargets =
    options.language === "ja" ? PAINT_PROJECTED_REFERENCE_TARGET_SLUGS_JA : NATIVE_FRAME_TARGETS;
  return options.slugs ?? languageTargets;
}

function buildNativeFrameEvidence(
  options: NativeFrameCaptureOptions,
  targets: readonly string[],
): NativeFrameEvidence {
  return {
    schema: NATIVE_FRAME_EVIDENCE_SCHEMA,
    language: options.language,
    probeBinary: options.probeBinary,
    runtime: options.runtime,
    sourceManifest: options.sourceManifest,
    config: options.config,
    fontContext: options.fontContext,
    rows: targets.map((slug) => captureRow(options, slug)),
  };
}

function captureRow(
  options: NativeFrameCaptureOptions,
  slug: string,
): NativeFrameEvidence["rows"][number] {
  const svgPath = path.join(options.sourceSvgDirectory, `${slug}.svg`),
    sourcePngPath = path.join(options.sourcePngDirectory, `${slug}.png`),
    svg = fs.readFileSync(svgPath, "utf8"),
    frame = pngDimensions(sourcePngPath),
    rowDirectory = path.join(options.outputDirectory, slug),
    outputDirectory = path.join(rowDirectory, "frames"),
    wrapperPath = path.join(rowDirectory, "input.html");
  fs.mkdirSync(rowDirectory, { recursive: true, mode: 0o700 });
  fs.mkdirSync(outputDirectory, { recursive: true, mode: 0o700 });
  fs.writeFileSync(wrapperPath, nativeFrameCaptureWrapper(svg, frame), {
    flag: "wx",
    mode: 0o600,
  });
  const argv = [
    options.probeBinary.path,
    "--input",
    wrapperPath,
    "--output",
    outputDirectory,
    "--width",
    String(frame.width),
    "--height",
    String(frame.height),
    "--scale",
    String(options.scale),
    "--scroll-y",
    String(options.scrollY),
  ];
  const result = Bun.spawnSync(argv, {
    cwd: options.root,
    env: process.env,
  });
  const stdoutPath = path.join(rowDirectory, "probe.stdout.raw"),
    stderrPath = path.join(rowDirectory, "probe.stderr.raw"),
    exitPath = path.join(rowDirectory, "probe.exit.json");
  fs.writeFileSync(stdoutPath, result.stdout ?? "", { flag: "wx", mode: 0o600 });
  fs.writeFileSync(stderrPath, result.stderr ?? "", { flag: "wx", mode: 0o600 });
  fs.writeFileSync(
    exitPath,
    `${JSON.stringify({ exitCode: result.exitCode, signal: result.signalCode ?? null, error: null })}\n`,
    { flag: "wx", mode: 0o600 },
  );
  if (result.exitCode !== 0 || result.signalCode !== undefined) {
    throw new Error(`Native frame probe failed: ${slug}`);
  }
  const pngPath = path.join(outputDirectory, pngName(frame));
  return {
    slug,
    inputSvg: pin(svgPath),
    sourcePng: pin(sourcePngPath),
    wrapperHtml: pin(wrapperPath),
    png: pin(pngPath),
    stdout: pin(stdoutPath),
    stderr: pin(stderrPath),
    exitEvidence: pin(exitPath),
    outputDirectory,
    frame,
    argv,
    exitCode: 0,
  };
}

function pin(filePath: string): { path: string; sha256: string } {
  return { path: path.resolve(filePath), sha256: fileSha256(filePath) };
}
