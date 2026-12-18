import path from "node:path";
import { verifyHistoricalOfficialReuseInputs } from "./historical-official-reuse";
import { sha256 } from "./mermaid-pair-manifest";
import type { ReferencePairRepositoryState } from "./reference_pair_repository_types";

export function readHistoricalOfficialPair(state: ReferencePairRepositoryState, slug: string) {
  const binding = state.rasterBinding;
  const fixturesDir = state.options.fixturesDir;
  if (binding === null || !binding.isHistoricalOfficial() || fixturesDir === undefined) {
    throw new Error("Historical official pair requires pinned binding and fixtures");
  }
  const fixture = binding.readObservedFile(path.join(fixturesDir, `${slug}.md`));
  return verifyHistoricalOfficialReuseInputs({
    directory: state.options.officialDir,
    slug,
    trustedRow: binding.historicalOfficialRow(slug),
    fixtureSha256: sha256(fixture),
    ...binding.officialJsDigests(),
  });
}
