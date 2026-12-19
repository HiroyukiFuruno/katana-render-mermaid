import {
  type ManagedFullCompareRequest,
  type PinnedInputs,
  validateLanguageInventory,
} from "./managed-full-compare-input";
import { type LanguageAcceptance, runManagedLanguage } from "./managed-full-compare-language";
import type { ManagedStep } from "./managed-full-compare-language";
import type { FullScoreFailure } from "./managed-full-compare-results";
import type { LanguageResult } from "./managed-full-compare-types";
import { validateOfficialRequestLayers } from "./managed-full-official-layers";
import { validateHistoricalOfficialAdmission } from "./historical-official-admission";
import { traceFailure } from "./score-diagnostics";

export async function runLanguageComparisons(
  runLanguage: (language: "en" | "ja") => Promise<LanguageAcceptance>,
  verifyAfterFailure: () => void,
  onResult?: (result: LanguageResult) => void,
): Promise<LanguageResult[]> {
  const results: LanguageResult[] = [];
  for (const language of ["en", "ja"] as const) {
    try {
      const result = await runLanguage(language);
      results.push(result);
      onResult?.(result);
    } catch (error) {
      traceFailure(language, error);
      const result: FullScoreFailure = {
        kind: "failure",
        language,
        error: error instanceof Error ? error.message : String(error),
        accepted: false,
      };
      results.push(result);
      onResult?.(result);
      verifyAfterFailure();
    }
  }
  return results;
}

export function validateOfficialBaselines(
  request: ManagedFullCompareRequest,
  pins: PinnedInputs,
): void {
  for (const language of ["en", "ja"] as const) {
    const input = request.languages[language];
    const inventory = validateLanguageInventory(request, language, pins.fixtureSources[language]);
    const keys = {
      fixtureDigests: new Map(
        pins.fixtureSources[language]
          .filter((fixture) => !fixture.empty)
          .map((fixture) => [fixture.slug, fixture.markdownSha256] as const),
      ),
      mermaidJsSha256: request.tools.mermaidJs.sha256,
      mermaidZenumlJsSha256: request.tools.mermaidZenUmlJs.sha256,
    };
    if (!validateOfficialRequestLayers(request, input, inventory.slugs, keys)) {
      validateHistoricalOfficialAdmission(
        request.repositoryRoot,
        {
          receiptPath: input.officialReceipt.path,
          receiptSha256: input.officialReceipt.sha256,
          processEvidencePath: input.officialProcessEvidence.path,
          processEvidenceSha256: input.officialProcessEvidence.sha256,
          pairDirectory: input.officialPairDirectory,
        },
        inventory.slugs,
        keys,
      );
    }
  }
}

export function managedLanguageRunner(
  request: ManagedFullCompareRequest,
  buildReceiptPath: string,
  binaryPath: string,
  steps: ManagedStep[],
  pins: PinnedInputs,
): (language: "en" | "ja") => Promise<LanguageAcceptance> {
  return (language) =>
    runManagedLanguage(
      request,
      language,
      buildReceiptPath,
      binaryPath,
      request.outputRoot,
      steps,
      pins.fixtureSources[language],
    );
}
