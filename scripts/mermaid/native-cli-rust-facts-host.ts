import { runRustFactsHostCli } from "katana-render-validation/native-build/rust-facts-host";

runRustFactsHostCli({
  packageName: "katana-mermaid-rust-facts",
  manifestPath: "crates/katana-mermaid-rust-facts/Cargo.toml",
  authorityFiles: [
    "Cargo.toml",
    "Cargo.lock",
    "Justfile",
    "package.json",
    "bun.lock",
    "crates/katana-mermaid-rust-facts/owner-inputs.json",
    "scripts/build/capacity-reference.json",
    "scripts/mermaid/native-cli-rust-facts-host.ts",
    "scripts/mermaid/rust-classic-facts.ts",
    "scripts/mermaid/rust-facts-owner-sources.ts",
  ],
  pythonSourceDirectories: ["scripts/build", "scripts/mermaid"],
});
