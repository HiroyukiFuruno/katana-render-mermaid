import { expect, test } from "bun:test";
import { createNormalizer } from "./svg_normalizer_general_contract_support";

export function registerBlockNormalizationContractTest(): void {
  test("block normalization preserves literal SVG text and actual NBSP without HTML reinterpretation", () => {
    const normalize = createNormalizer();
    for (const diagramType of ["block", "flowchart", "classDiagram"]) {
      for (const text of [
        "&amp;nbsp;",
        "&amp;amp;nbsp;",
        "&#38;nbsp;",
        "&amp;#160;",
        "&amp;#xA0;",
        "&amp;ouml;",
        "&amp;amp;ouml;",
        "\u00a0",
        "&#160;",
        "&#xA0;",
      ]) {
        const input = `<svg aria-roledescription="${diagramType}" viewBox="-7 9 137 53"><text x="17" y="29">${text}</text><rect x="11" y="13" width="23" height="31"/><path d="M19,23L37,41"/></svg>`;
        expect(normalize("katanaNormalizeBlockSvg", input)).toBe(input);
        expect(
          normalize("katanaNormalizeBlockSvg", input, "block-beta\nrenamed_id[changed label]"),
        ).toBe(input);
      }
    }
  });
}
