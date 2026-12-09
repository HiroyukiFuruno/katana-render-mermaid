import capacityReference from "../build/capacity-reference.json" with { type: "json" };
import cliOwner from "./owner-profile.json" with { type: "json" };

export const mermaidOwnerProfile = {
  ...cliOwner,
  capacityReferenceId: capacityReference.id,
} as const;

export const mermaidRustFactsHostProfile = {
  packageName: "katana-mermaid-rust-facts",
  manifestPath: "crates/katana-mermaid-rust-facts/Cargo.toml",
  authorityFiles: [
    "Cargo.toml",
    "Cargo.lock",
    "Justfile",
    "package.json",
    "bun.lock",
    "scripts/build/capacity-reference.json",
    "scripts/mermaid/owner-profile.ts",
    "scripts/mermaid/owner-profile.json",
    "crates/katana-mermaid-rust-facts/owner-inputs.json",
    "scripts/mermaid/native-cli-rust-facts-host.ts",
    "scripts/mermaid/rust-facts-owner-sources.ts",
    "scripts/mermaid/rust-classic-facts.ts",
    "scripts/mermaid/native-cli-managed-control-inputs.json",
    "scripts/mermaid/native-cli-managed-build.ts",
    "scripts/mermaid/native-cli-managed-inputs.ts",
    "scripts/mermaid/native-cli-managed-cargo.ts",
  ],
  pythonSourceDirectories: ["scripts/build", "scripts/mermaid"],
} as const;

export const managedBuildInputProfile = {
  packageName: mermaidOwnerProfile.packageName,
  targetName: mermaidOwnerProfile.targetName,
  capacityPolicy: {
    metric: capacityReference.metric,
    metric_version: capacityReference.metric_version,
    baseline_bytes: capacityReference.baseline_bytes,
    factor: capacityReference.factor,
  },
} as const;
