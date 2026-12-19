import type { LanguageName, ManagedFullCompareRequest } from "./managed-full-compare-input";
import type { FixtureSourcePin } from "./managed-full-compare-input";
import type { NativeFrameEvidence } from "./managed-full-compare-language-native";

export interface ManagedStep {
  label: string;
  argv: string[];
  cwd: string;
  stdoutPath: string;
  stderrPath: string;
  exitPath: string;
  actualExitCode: number | null;
  signal: NodeJS.Signals | null;
  spawnError: string | null;
}

export interface FilePin {
  path: string;
  sha256: string;
  size: number;
}

export interface LanguageAcceptance {
  language: LanguageName;
  fixtureCount: number;
  minimumScore: number;
  accepted: boolean;
  failedScores: Array<{ slug: string; score: number; minScore: number }>;
  failures: Array<{
    slug: string;
    reason: string;
    official: { width: number; height: number };
    actual: { width: number; height: number };
  }>;
  fixtureSources: FixtureSourcePin[];
  buildReceipt: string;
  nativeBindings: FilePin;
  rasterReceipt: FilePin;
  rasterProcessEvidence: FilePin;
  comparison: FilePin;
  bindingConfig: FilePin;
  nativeFrameEvidence?: FilePin;
  nativeFrameComparison?: FilePin;
  nativeProductComparison?: FilePin;
  nativeProductFailures?: FilePin;
  nativeFrameBuildProof: FilePin;
}

export interface ManagedLanguagePaths {
  workspace: string;
  svgDirectory: string;
  candidateFixtures: string;
  rasterAttempt: string;
  rasterPairs: string;
  sessionConfig: string;
  rasterEvidence: string;
  rasterReceipt: string;
  bindingConfig: string;
  comparisonDirectory: string;
}

export interface PreparedManagedLanguage {
  request: ManagedFullCompareRequest;
  language: LanguageName;
  input: ManagedFullCompareRequest["languages"]["en"];
  buildReceiptPath: string;
  paths: ManagedLanguagePaths;
  slugs: string[];
  fixtureSources: FixtureSourcePin[];
  nativeFrameEvidence?: FilePin;
  nativeEvidenceValue?: NativeFrameEvidence;
  buildProof: {
    stdoutPath: string;
  };
  bindingSha256: string;
}
