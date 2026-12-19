import {
  resolveParallelism,
  systemParallelismInputs,
} from "katana-render-validation/reference-score/parallel-budget";
import { normalizeReferencePairs } from "./normalize-parallel";
import type { CliParsedOptions } from "./reference_compare_options";
import type { ReferencePair } from "./reference_pair_repository";

export async function normalizeForComparison(pairs: ReferencePair[], options: CliParsedOptions) {
  if (pairs.length === 0) return [];
  const groups = Number(process.env.MERMAID_ACTIVE_GROUPS ?? "1");
  const requested = process.env.MERMAID_SCORE_JOBS ?? "auto";
  const workers = resolveParallelism(
    requested,
    pairs.length,
    systemParallelismInputs(pairs.length, groups),
  );
  console.error(
    `Mermaid normalization: pairs=${pairs.length} parallel=${workers} mode=${requested}`,
  );
  return normalizeReferencePairs({
    pairs,
    outputDir: options.outputDir,
    crop: options.katanaCrop,
    theme: options.theme,
    workers,
  });
}
