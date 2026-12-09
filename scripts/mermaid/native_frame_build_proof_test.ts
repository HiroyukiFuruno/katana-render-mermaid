import { describe, expect, test } from "bun:test";
import {
  nativeFrameBuildProofArgv,
  requireNativeFrameBuildFacts,
} from "./native-frame-build-proof";

const capture = {
  probeBinary: { path: "/proof/candidate", sha256: "a".repeat(64) },
  buildProof: {
    bundleManifest: { path: "/proof/bundle.json", sha256: "b".repeat(64) },
    artifactPath: "builds/candidate/build-artifact.json",
    artifactSha256: "c".repeat(64),
    htmlOwnerRoot: "/html-owner",
    htmlValidator: {
      relativePath: "scripts/release/verify_html_performance_evidence.py" as const,
      path: "/html-owner/scripts/release/verify_html_performance_evidence.py",
      sha256: "1".repeat(64),
      before: {
        path: "/html-owner/scripts/release/verify_html_performance_evidence.py",
        canonical: "/html-owner/scripts/release/verify_html_performance_evidence.py",
        sha256: "1".repeat(64),
        size: 1,
        dev: "1",
        ino: "1",
        mode: 33188,
      },
      end: {
        path: "/html-owner/scripts/release/verify_html_performance_evidence.py",
        canonical: "/html-owner/scripts/release/verify_html_performance_evidence.py",
        sha256: "1".repeat(64),
        size: 1,
        dev: "1",
        ino: "1",
        mode: 33188,
      },
    },
    sourceHead: "d".repeat(40),
  },
};
const facts = {
  binarySha256: capture.probeBinary.sha256,
  sourceHead: "d".repeat(40),
  sourceSnapshotSha256: "e".repeat(64),
  lockSha256: "f".repeat(64),
  buildArtifactSha256: capture.buildProof.artifactSha256,
  cargoExecutableSha256: "0".repeat(64),
};

describe("managed native frame build proof", () => {
  test("passes only the build-only verifier route and pinned artifact arguments", () => {
    expect(nativeFrameBuildProofArgv("/tools/python3", "/html-owner", capture)).toEqual([
      "/tools/python3",
      "scripts/release/verify_html_performance_evidence.py",
      "--evidence-dir",
      "/proof",
      "--bundle-manifest-sha256",
      capture.buildProof.bundleManifest.sha256,
      "--repo",
      "/html-owner",
      "--candidate-build-proof",
      "builds/candidate/build-artifact.json",
      "--build-artifact-sha256",
      capture.buildProof.artifactSha256,
    ]);
  });

  test("rejects a verifier route outside the fixed owner-relative path", () => {
    expect(() =>
      nativeFrameBuildProofArgv("/tools/python3", "/html-owner", {
        ...capture,
        buildProof: {
          ...capture.buildProof,
          htmlValidator: { ...capture.buildProof.htmlValidator, path: "/other/verifier.py" },
        },
      }),
    ).toThrow("owner-relative validator");
  });

  test("rejects a different physical validator even when it has the same bytes", () => {
    const validator = capture.buildProof.htmlValidator;
    expect(() =>
      nativeFrameBuildProofArgv("/tools/python3", "/html-owner", {
        ...capture,
        buildProof: {
          ...capture.buildProof,
          htmlValidator: { ...validator, end: { ...validator.end, ino: "2" } },
        },
      }),
    ).toThrow("same physical identity");
  });

  test("accepts matching facts without interpreting them as rendering acceptance", () => {
    expect(() =>
      requireNativeFrameBuildFacts(facts, capture, facts.cargoExecutableSha256),
    ).not.toThrow();
  });

  test.each(["binarySha256", "buildArtifactSha256", "cargoExecutableSha256"] as const)(
    "rejects a different %s",
    (key) => {
      expect(() =>
        requireNativeFrameBuildFacts(
          { ...facts, [key]: "1".repeat(64) },
          capture,
          facts.cargoExecutableSha256,
        ),
      ).toThrow("managed binary/artifact/tool pins");
    },
  );

  test.each([
    { ...facts, accepted: true },
    { ...facts, sourceHead: "not-a-commit" },
    { ...facts, lockSha256: "short" },
    { ...facts, sourceSnapshotSha256: null },
  ])("rejects non-build or malformed facts %#", (changed) => {
    expect(() =>
      requireNativeFrameBuildFacts(changed, capture, facts.cargoExecutableSha256),
    ).toThrow();
  });

  test("rejects a validator source head that differs from the owner pin", () => {
    expect(() =>
      requireNativeFrameBuildFacts({ ...facts, sourceHead: "2".repeat(40) }, capture, facts.cargoExecutableSha256),
    ).toThrow();
  });
});
