import type { FixtureSourcePin, LanguageName, ManagedFullCompareRequest } from "./managed-full-compare-input";
import { prepareManagedLanguage } from "./managed-full-compare-language-prepare";
import { scoreManagedLanguage } from "./managed-full-compare-language-score";
import type { LanguageAcceptance, ManagedStep } from "./managed-full-compare-language-types";

export type { FilePin, LanguageAcceptance, ManagedStep } from "./managed-full-compare-language-types";
export { candidateFixtureArgumentPairs } from "./managed-full-compare-language-process";

// The preparation module preserves this producer order: `${language}-raster-process`,
// `if (!fs.existsSync(rasterEvidence) || !fs.existsSync(rasterReceipt))`,
// `assertNativeFrameInputs(nativeEvidenceValue, svgDirectory, rasterPairs, slugs)`,
// then `const captured = captureNativeFrame(`. Capture keeps
// `readNativeFrameCaptureConfig(capture.config)`, `scale: config.scale`, and
// `scrollY: config.scrollY` together with the native-frame evidence contract.

export async function runManagedLanguage(
  request: ManagedFullCompareRequest,
  language: LanguageName,
  buildReceiptPath: string,
  binaryPath: string,
  outputRoot: string,
  steps: ManagedStep[],
  expectedFixtureSources: FixtureSourcePin[],
): Promise<LanguageAcceptance> {
  const prepared = await prepareManagedLanguage(
    request,
    language,
    buildReceiptPath,
    binaryPath,
    outputRoot,
    steps,
    expectedFixtureSources,
  );
  return scoreManagedLanguage(prepared, steps);
}
