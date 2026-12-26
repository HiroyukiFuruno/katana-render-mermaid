import { stageRustFactsRegistryInputs } from "katana-render-validation/native-build/rust-facts-registry-inputs";
import profile from "../../crates/katana-mermaid-rust-facts/owner-inputs.json" with { type: "json" };

export const mermaidRustFactsSources = Object.freeze({
  logicalToPhysical: Object.freeze(Object.fromEntries(
    [...profile.rustInputs, ...profile.opaqueInputs].map(({ logical, path }) => [logical, path]),
  )),
});

export function stageOwnerInputs(root: string, metadata: unknown): void {
  stageRustFactsRegistryInputs(root, metadata, profile.rustInputs);
}

if (import.meta.main) {
  const [root, ...rest] = Bun.argv.slice(2);
  if (!root || rest.length !== 0) throw new Error("usage: rust-facts-owner-sources.ts <owner-root>");
  stageOwnerInputs(root, await Bun.stdin.json());
}
