import { expect, test } from "bun:test";
import {
  RUST_CLASSIC_INPUT_PATHS,
} from "./rust-classic-facts";
import {
  facts,
} from "./rust-classic-facts-test-support";

export function registerManifestCases() {
  test("the public Rust adapter preserves the actual four- and five-script manifests", () => {
    expect(facts.schema).toBe("kdr-linter/mermaid-classic-script-facts/v1");
    expect(facts.status).toBe("verified");
    expect(facts.facts).toHaveLength(9);
    expect(Object.keys(facts.inputSha256)).toHaveLength(RUST_CLASSIC_INPUT_PATHS.length);
    expect(facts.manifest.normal.map((script) => script.name)).toEqual([
      "mermaid-runtime.min.js",
      "mermaid.min.js",
      "mermaid-zenuml.min.js",
      "render-mermaid.js",
    ]);
    expect(facts.manifest.zenuml.map((script) => script.name)).toEqual([
      "mermaid-runtime.min.js",
      "mermaid.min.js",
      "mermaid-zenuml.min.js",
      "zenuml-runtime.min.js",
      "render-mermaid.js",
    ]);
    expect(facts.acceptedConsumerClosure).toBe(false);
  });
}
