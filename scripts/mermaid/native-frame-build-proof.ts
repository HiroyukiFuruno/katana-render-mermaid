import path from "node:path";
import { z } from "zod";
import type { ManagedFullCompareRequest } from "./managed-full-compare-input";
import { physicalFileIdentity } from "./raster-comparison-binding";
import { sameRasterFileIdentity, type RasterFileIdentity } from "./raster-production-binding";

const sha256 = z.string().regex(/^[a-f0-9]{64}$/);
const buildFacts = z
  .object({
    binarySha256: sha256,
    sourceHead: z.string().regex(/^[a-f0-9]{40}$/),
    sourceSnapshotSha256: sha256,
    lockSha256: sha256,
    buildArtifactSha256: sha256,
    cargoExecutableSha256: sha256,
  })
  .strict();

type Capture = Pick<
  NonNullable<ManagedFullCompareRequest["languages"]["en"]["nativeFrameCapture"]>,
  "probeBinary" | "buildProof"
>;

type ValidatorPhase = "before" | "end";

function validatorPath(capture: Capture): string {
  const validator = capture.buildProof.htmlValidator;
  const expected = path.resolve(
    capture.buildProof.htmlOwnerRoot,
    validator.relativePath,
  );
  if (validator.path !== expected) {
    throw new Error("HTML verifier path is not the fixed owner-relative validator");
  }
  if (!sameRasterFileIdentity(validator.before, validator.end)) {
    throw new Error("HTML verifier must retain the same physical identity");
  }
  return expected;
}

export function assertNativeFrameHtmlValidator(
  capture: Capture,
  phase: ValidatorPhase,
): RasterFileIdentity {
  const actual = physicalFileIdentity(validatorPath(capture));
  const expected = capture.buildProof.htmlValidator[phase];
  if (
    !sameRasterFileIdentity(actual, expected) ||
    actual.sha256 !== capture.buildProof.htmlValidator.sha256
  ) {
    throw new Error(`HTML verifier physical identity differs at ${phase}`);
  }
  return actual;
}

export function nativeFrameBuildProofArgv(
  pythonPath: string,
  root: string,
  capture: Capture,
): string[] {
  if (root !== capture.buildProof.htmlOwnerRoot) {
    throw new Error("HTML verifier owner root differs from the managed repository route");
  }
  validatorPath(capture);
  return [
    pythonPath,
    "scripts/release/verify_html_performance_evidence.py",
    "--evidence-dir",
    path.dirname(capture.buildProof.bundleManifest.path),
    "--bundle-manifest-sha256",
    capture.buildProof.bundleManifest.sha256,
    "--repo",
    root,
    "--candidate-build-proof",
    capture.buildProof.artifactPath,
    "--build-artifact-sha256",
    capture.buildProof.artifactSha256,
  ];
}

export function requireNativeFrameBuildFacts(
  value: unknown,
  capture: Capture,
  cargoSha256: string,
): void {
  const facts = buildFacts.parse(value);
  if (
    facts.binarySha256 !== capture.probeBinary.sha256 ||
    facts.buildArtifactSha256 !== capture.buildProof.artifactSha256 ||
    facts.cargoExecutableSha256 !== cargoSha256 ||
    facts.sourceHead !== capture.buildProof.sourceHead
  ) {
    throw new Error("Native frame build facts differ from the managed binary/artifact/tool pins");
  }
}
