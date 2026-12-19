import type { LanguageAcceptance, ManagedStep } from "./managed-full-compare-language";
import type { FullScoreFailure } from "./managed-full-compare-results";

export type LanguageResult = LanguageAcceptance | FullScoreFailure;

export interface RunReceipt {
  schema: "krr-mermaid-managed-full-run-v1";
  status: "completed" | "failed";
  diagnosticOnly: false;
  accepted: boolean;
  request: { path: string; sha256: string };
  receiptPath: string;
  source: { path: string; sha256: string; digest: string; fileCount: number } | null;
  buildReceipt: { path: string; sha256: string } | null;
  languages: LanguageResult[];
  steps: ManagedStep[];
  acceptance: { R01: boolean; R02: boolean };
  error: string | null;
}
