import { expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { assertCallerSourceBinding, type LanguageResult, runLanguageComparisons } from "./managed-full-compare";
import type { LanguageAcceptance } from "./managed-full-compare-language";
import { candidateFixtureArgumentPairs } from "./managed-full-compare-language";
import { type FullScoreAcceptance, requireFullScoreAcceptance, validateLanguageScoreEvidence } from "./managed-full-compare-results";
import { digestFileRecords } from "./native-build-receipt";
import { typedLanguageAcceptance } from "./managed-full-compare-test-common";
import { slugs, validEvidence } from "./managed-full-compare-test-score-fixtures";

test("managed full aggregation requires exactly EN59 and JA58 strict scores at least 99", () => {
  for (const [language, count] of [
    ["en", 59],
    ["ja", 58],
  ] as const) {
    const expected = slugs(count);
    const evidence = validEvidence(expected);
    const result = validateLanguageScoreEvidence(
      language,
      expected,
      evidence.scores,
      evidence.inventory,
      evidence.context,
    );
    expect(result.fixtureCount).toBe(count);
    expect(result.minimumScore).toBe(99);
  }
});

test("language failure is recorded before the next language runs and keeps acceptance false", async () => {
  const calls: string[] = [],
    verifications: string[] = [];
  const results = await runLanguageComparisons(
    async (language): Promise<LanguageAcceptance> => {
      calls.push(language);
      if (language === "en") throw new Error("EN native PNG dimensions differ");
      return typedLanguageAcceptance(language);
    },
    () => {
      verifications.push("verified");
    },
  );
  expect(calls).toEqual(["en", "ja"]);
  expect(verifications).toEqual(["verified"]);
  expect(results[0]).toEqual({
    kind: "failure",
    language: "en",
    error: "EN native PNG dimensions differ",
    accepted: false,
  });
  expect(results[0]).toBeDefined();
  expect(results[0]?.accepted).toBe(false);
});

test("shared state failure after a language error stops the next language", async () => {
  const calls: string[] = [];
  await expect(
    runLanguageComparisons(
      async (language): Promise<LanguageAcceptance> => {
        calls.push(language);
        throw new Error("language-local failure");
      },
      () => {
        throw new Error("source or build state changed");
      },
    ),
  ).rejects.toThrow("source or build state changed");
  expect(calls).toEqual(["en"]);
});

test("shared state failure after a later language error preserves prior results", async () => {
  const calls: string[] = [],
    retained: LanguageResult[] = [];
  await expect(
    runLanguageComparisons(
      async (language): Promise<LanguageAcceptance> => {
        calls.push(language);
        if (language === "ja") throw new Error("JA native comparison failed");
        return typedLanguageAcceptance(language);
      },
      () => {
        throw new Error("source or build state changed");
      },
      (result) => retained.push(result),
    ),
  ).rejects.toThrow("source or build state changed");
  expect(calls).toEqual(["en", "ja"]);
  expect(retained).toHaveLength(2);
  expect(retained[0]).toMatchObject({ language: "en", accepted: true });
  expect(retained[1]).toEqual({
    kind: "failure",
    language: "ja",
    error: "JA native comparison failed",
    accepted: false,
  });
});

test("managed build binds source records and digest, not source-manifest serialization", () => {
  const sourceFiles = [
    { path: "/repo/crates/one.rs", sha256: "a".repeat(64), size: 10 },
    { path: "/repo/crates/two.rs", sha256: "b".repeat(64), size: 20 },
  ];
  const sourceDigest = digestFileRecords(sourceFiles);
  const callerManifestSha256 = "c".repeat(64);
  const summary = {
    sourceManifestSha256: "d".repeat(64),
    sourceDigest,
    sourceFiles,
  };

  expect(summary.sourceManifestSha256).not.toBe(callerManifestSha256);
  expect(() => assertCallerSourceBinding(summary, sourceDigest, sourceFiles)).not.toThrow();

  const [firstSourceFile, secondSourceFile] = sourceFiles;
  if (firstSourceFile === undefined || secondSourceFile === undefined) {
    throw new Error("Test source fixture is incomplete");
  }
  const changedFiles = [{ ...firstSourceFile, sha256: "e".repeat(64) }, secondSourceFile];
  const rejected = [
    { ...summary, sourceDigest: digestFileRecords(changedFiles), sourceFiles: changedFiles },
    { ...summary, sourceDigest: "f".repeat(64) },
    { ...summary, sourceFiles: changedFiles },
  ];
  for (const value of rejected) {
    expect(() => assertCallerSourceBinding(value, sourceDigest, sourceFiles)).toThrow();
  }
});

test("managed native render and raster use the same copied nonempty fixtures", () => {
  const candidateFixtures = path.resolve(
    process.cwd(),
    "tmp/managed-language-test/canonical-nonempty-fixtures",
  );
  const argumentsByProducer = candidateFixtureArgumentPairs(candidateFixtures);

  expect(argumentsByProducer.nativeRender).toEqual(["--fixtures-dir", candidateFixtures]);
  expect(argumentsByProducer.rasterProcess).toEqual(["--fixtures", candidateFixtures]);
  expect(argumentsByProducer.nativeRender[1]).toBe(argumentsByProducer.rasterProcess[1]);
});

test("managed native frame verification and capture follow raster PNG production", () => {
  const source = fs.readFileSync(
      path.join(process.cwd(), "scripts/mermaid/managed-full-compare-language.ts"),
      "utf8",
    ),
    rasterProcess = source.indexOf("-raster-process`"),
    rasterOutputValidation = source.indexOf(
      "if (!fs.existsSync(rasterEvidence) || !fs.existsSync(rasterReceipt))",
    ),
    sidecarValidation = source.indexOf(
      "assertNativeFrameInputs(nativeEvidenceValue, svgDirectory, rasterPairs, slugs)",
    ),
    frameCapture = source.indexOf("const captured = captureNativeFrame(");

  expect(rasterProcess).toBeGreaterThanOrEqual(0);
  expect(rasterOutputValidation).toBeGreaterThan(rasterProcess);
  expect(sidecarValidation).toBeGreaterThan(rasterOutputValidation);
  expect(frameCapture).toBeGreaterThan(rasterOutputValidation);
  expect(source).toContain("readNativeFrameCaptureConfig(capture.config)");
  expect(source).toContain("scale: config.scale");
  expect(source).toContain("scrollY: config.scrollY");
});

test("managed full acceptance rejects partial inventory or any score below 99", () => {
  const en: FullScoreAcceptance = {
    language: "en",
    fixtureCount: 59,
    minimumScore: 99,
    accepted: true,
  };
  const ja: FullScoreAcceptance = {
    language: "ja",
    fixtureCount: 58,
    minimumScore: 99,
    accepted: true,
  };
  expect(() => requireFullScoreAcceptance([en, ja])).not.toThrow();
  expect(() => requireFullScoreAcceptance([{ ...en, fixtureCount: 55 }, ja])).toThrow();
  expect(() => requireFullScoreAcceptance([en, { ...ja, minimumScore: 98.999 }])).toThrow();
  expect(() => requireFullScoreAcceptance([en, { ...ja, accepted: false }])).toThrow();
  expect(() => requireFullScoreAcceptance([ja, en])).toThrow();
});
