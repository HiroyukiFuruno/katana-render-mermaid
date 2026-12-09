import { stageRustFactsGitInputs } from "katana-render-validation/native-build/rust-facts-git-inputs";
import profile from "../../crates/katana-mermaid-rust-facts/owner-inputs.json" with { type: "json" };

type OwnerInput = Readonly<{ logical: string; path: string; sha256?: string }>;

const rustInputs: readonly OwnerInput[] = profile.rustInputs;
export const mermaidRustFactsSources = Object.freeze({
  logicalToPhysical: Object.freeze(Object.fromEntries(
    [...rustInputs, ...profile.opaqueInputs].map(({ logical, path }) => [logical, path]),
  )),
});

function stageOwnerInputs(root: string, metadata: unknown): void {
  const gitSources = rustInputs.filter((entry) => entry.path.startsWith("target/rust-facts-git/"));
  const inputs = gitSources.map((entry) => {
    const [, , pkg, revision, ...source] = entry.path.split("/");
    if (!pkg || !revision || !source.length || !entry.sha256)
      throw new Error(`Rust facts Git input is unpinned: ${entry.logical}`);
    return {
      logical: entry.logical,
      package: pkg,
      repository: `https://github.com/HiroyukiFuruno/${pkg}.git`,
      revision,
      source: source.join("/"),
    };
  });
  const actual = stageRustFactsGitInputs(root, metadata, inputs);
  for (const [index, entry] of gitSources.entries()) {
    const pinned = actual[index];
    if (!pinned || pinned.logical !== entry.logical || pinned.path !== entry.path || pinned.sha256 !== entry.sha256)
      throw new Error(`Rust facts Git input differs from the owner profile: ${entry.logical}`);
  }
}

if (import.meta.main) {
  const [root, ...rest] = Bun.argv.slice(2);
  if (!root || rest.length !== 0) throw new Error("usage: rust-facts-owner-sources.ts <owner-root>");
  stageOwnerInputs(root, await Bun.stdin.json());
}
