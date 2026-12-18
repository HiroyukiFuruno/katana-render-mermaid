import fs from "node:fs";
import path from "node:path";
import type { LanguageName, ManagedFullCompareRequest } from "./managed-full-compare-input";
import { fileSha256 } from "./mermaid-pair-manifest";
import {
  captureNativeFrameEvidence,
  verifyNativeFrameEvidence,
} from "./native-frame-evidence";
import { readNativeFrameCaptureConfig } from "./native-frame-capture-context";
import type { FilePin } from "./managed-full-compare-language-types";

export type NativeFrameEvidence = ReturnType<typeof verifyNativeFrameEvidence>;

export function assertNativeFrameInputMode(
  input: ManagedFullCompareRequest["languages"]["en"],
): void {
  if (input.nativeFrameEvidence === undefined && input.nativeFrameCapture === undefined) {
    throw new Error("Formal Mermaid comparison requires a native frame sidecar or capture pin");
  }
  if (input.nativeFrameEvidence !== undefined && input.nativeFrameCapture === undefined) {
    throw new Error("Native frame evidence requires the managed probe/config/font pins");
  }
}

export function assertNativeFramePins(
  evidence: NativeFrameEvidence,
  capture:
    | NonNullable<ManagedFullCompareRequest["languages"]["en"]["nativeFrameCapture"]>
    | undefined,
): void {
  if (capture === undefined) throw new Error("Native frame managed pins are missing");
  for (const [actual, expected, label] of [
    [evidence.probeBinary, capture.probeBinary, "probe"],
    [evidence.config, capture.config, "config"],
    [evidence.fontContext, capture.fontContext, "font context"],
  ] as const) {
    if (actual.path !== expected.path || actual.sha256 !== expected.sha256) {
      throw new Error(`Native frame ${label} pin differs from the managed request`);
    }
  }
}

export function loadNativeFrameEvidence(
  request: ManagedFullCompareRequest,
  input: ManagedFullCompareRequest["languages"]["en"],
  language: LanguageName,
  slugs: readonly string[],
): { evidence: NativeFrameEvidence; pin: FilePin } | undefined {
  if (input.nativeFrameEvidence === undefined) return undefined;
  const evidence = verifyNativeFrameEvidence(
    readJson(input.nativeFrameEvidence.path),
    language,
    slugs,
  );
  if (
    evidence.sourceManifest.path !== request.sourceManifest.path ||
    evidence.sourceManifest.sha256 !== request.sourceManifest.sha256
  ) {
    throw new Error(`${language} native frame evidence has a different source manifest`);
  }
  assertNativeFramePins(evidence, input.nativeFrameCapture);
  const stat = fs.statSync(input.nativeFrameEvidence.path);
  return {
    evidence,
    pin: { path: input.nativeFrameEvidence.path, sha256: fileSha256(input.nativeFrameEvidence.path), size: stat.size },
  };
}

export function captureNativeFrame(
  request: ManagedFullCompareRequest,
  language: LanguageName,
  capture: NonNullable<ManagedFullCompareRequest["languages"]["en"]["nativeFrameCapture"]>,
  svgDirectory: string,
  rasterDirectory: string,
  workspace: string,
  slugs: readonly string[],
): { evidence: NativeFrameEvidence; pin: FilePin } {
  const config = readNativeFrameCaptureConfig(capture.config);
  const captureDirectory = path.join(workspace, "native-frame");
  const evidence = captureNativeFrameEvidence({
    language,
    sourceSvgDirectory: svgDirectory,
    sourcePngDirectory: rasterDirectory,
    outputDirectory: captureDirectory,
    probeBinary: capture.probeBinary,
    runtime: request.runtime,
    sourceManifest: request.sourceManifest,
    config: capture.config,
    fontContext: capture.fontContext,
    root: request.repositoryRoot,
    scale: config.scale,
    scrollY: config.scrollY,
    slugs,
  });
  const evidencePath = path.join(captureDirectory, "native-frame-evidence.json");
  const stat = fs.statSync(evidencePath);
  return { evidence, pin: { path: evidencePath, sha256: fileSha256(evidencePath), size: stat.size } };
}

export function assertNativeFrameInputs(
  evidence: NativeFrameEvidence,
  svgDirectory: string,
  rasterDirectory: string,
  slugs: readonly string[],
): void {
  if (evidence.rows.length !== slugs.length) throw new Error("Native frame input inventory differs");
  for (const slug of slugs) {
    const row = evidence.rows.find((value) => value.slug === slug);
    if (row === undefined) throw new Error(`Missing native frame input: ${slug}`);
    const expectedSvg = path.resolve(svgDirectory, `${slug}.svg`);
    const expectedPng = path.resolve(rasterDirectory, `${slug}.png`);
    if (row.inputSvg.path !== expectedSvg || fileSha256(expectedSvg) !== row.inputSvg.sha256) {
      throw new Error(`Native frame input differs from current candidate SVG: ${slug}`);
    }
    if (row.sourcePng.path !== expectedPng || fileSha256(expectedPng) !== row.sourcePng.sha256) {
      throw new Error(`Native frame source differs from current raster candidate: ${slug}`);
    }
  }
}

function readJson(filePath: string): unknown {
  return JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
}
