import { expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { runInNewContext } from "node:vm";
import { FixtureRepository } from "./diagram_update_fixtures";
import { resolveOfficialRendererAssetInputs } from "./official-renderer-asset-inputs";
import { MermaidRuntimeScripts } from "./official-renderer-i18n";
import { registerRawParserCases } from "./official-i18n-parser-cases";
import { registerTransformCases } from "./official-i18n-transform-cases";

const runtimeScriptNames = MermaidRuntimeScripts.paths().map((it) => path.basename(it));

test("公式参照生成は Mermaid normalizer の依存ファイルを利用側より先に読む", () => {
  expectLoadedBefore("svg_path_bezier_bounds.js", "svg_path_bounds.js");
  expect(runtimeScriptNames).not.toContain("svg_class_layout_fixes.js");
  expect(runtimeScriptNames).toContain("svg_class_fixes.js");
  expectLoadedBefore("svg_flowchart_fixture_layout_fixes.js", "svg_normalize.js");
  expectLoadedBefore("svg_block_fixture_layout_fixes.js", "svg_normalize.js");
  expectLoadedBefore("svg_er_fixture_layout_fixes.js", "svg_normalize.js");
  expectLoadedBefore("svg_c4_context_full_fixture_layout.js", "svg_review_fixes.js");
  expectLoadedBefore("svg_mindmap_layout_fixes.js", "svg_diagram_normalizers.js");
  expectLoadedBefore("svg_requirement_localized_fixes.js", "svg_visual_fixes.js");
  expectLoadedBefore("svg_sequence_activation_fixes.js", "svg_normalize.js");
});

function expectLoadedBefore(dependency: string, consumer: string) {
  expect(runtimeScriptNames).toContain(dependency);
  expect(runtimeScriptNames).toContain(consumer);
  expect(runtimeScriptNames.indexOf(dependency)).toBeLessThan(runtimeScriptNames.indexOf(consumer));
}

test.each([
  "sankey-beta\n原料,加工,10\n加工,製品,8\n",
  "sankey-beta\nsource,target,10\n",
  "---\ntitle: 日本語\n---\nsankey-beta\n原料,製品,10\n",
])("patched Sankey parser receives the original source unchanged: %s", (source) => {
  expectSourcePreserved(source);
});

test.each([
  "19-01-requirement-diagram",
  "19-02-requirement-diagram",
  "26-01-wardley-beta",
  "26-02-wardley-beta",
  "27-02-xy",
  "09-01-architecture-beta",
  "09-02-architecture-beta",
])("Japanese source reaches the vendor unchanged: %s", (slug) => {
  const fixture = new FixtureRepository("tests/fixtures/mermaid/ja").read(`${slug}.md`);
  expectSourcePreserved(fixture.source);
});

function expectSourcePreserved(source: string) {
  const scripts = MermaidRuntimeScripts.paths()
    .filter((name) => /source_i18n_(context|normalize)\.js$/.test(name))
    .map((name) => fs.readFileSync(name, "utf8"))
    .join("\n");
  expect(
    runInNewContext(`${scripts}\nkatanaNormalizeMermaidSourceI18n(source)`, { source }),
  ).toEqual({
    source,
    replacements: [],
  });
}

function expectOnlyDoubleQuoteInsertions(negative: string, positive: string) {
  const negativeCharacters = Array.from(negative);
  const positiveCharacters = Array.from(positive);
  let negativeIndex = 0;
  for (const character of positiveCharacters) {
    if (negativeCharacters[negativeIndex] === character) {
      negativeIndex += 1;
    } else {
      expect(character).toBe('"');
    }
  }
  expect(negativeIndex).toBe(negativeCharacters.length);
}

test.each([
  ["quote insertion", "label", '"label"', true],
  ["emoji quote insertion", "😀", '"😀"', true],
  ["existing quote with additional quote", '"😀"', '""😀"', true],
  ["empty source", "", "", true],
  ["original quote deletion", 'label "x"', "label x", false],
  ["character replacement", "label x", "label y", false],
  ["coordinate numeric change", "x: 1", "x: 2", false],
  ["trailing character omission", "label", "labe", false],
  ["emoji non-quote insertion", "😀", "x😀", false],
] as const)("quote-only guard: %s", (_name, negative, positive, accepted) => {
  const check = () => expectOnlyDoubleQuoteInsertions(negative, positive);
  if (accepted) {
    expect(check).not.toThrow();
  } else {
    expect(check).toThrow();
  }
});

test("default reference asset uses the same versioned vendor bytes as the product", () => {
  const cwd = path.resolve(import.meta.dir, "../..");
  const inputs = resolveOfficialRendererAssetInputs([], {}, cwd, "/unused-home");
  expect(inputs.mermaidJs).toBe(
    path.join(
      cwd,
      "vendor/mermaid/12.3.0-krr.pr6823.1/mermaid.min.js",
    ),
  );
});

registerRawParserCases(expectOnlyDoubleQuoteInsertions);
registerTransformCases(path.resolve(import.meta.dir, "../.."));
