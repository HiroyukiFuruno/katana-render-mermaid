import { expect, test } from "bun:test";
import { htmlParserResult } from "./svg_normalizer_general_contract_support";

export function registerHtmlParserContractTests(): void {
  test("HTML parsing decodes equivalent NBSP references once for every diagram", () => {
    for (const diagramType of ["block", "classDiagram", "c4", "flowchart"]) {
      for (const input of ["&nbsp;", "&#160;", "&#xA0;", "&#XA0;", "\u00A0"]) {
        expect(htmlParserResult("parseInnerHtml(input)[0].textContent", input, diagramType)).toBe(
          "\u00A0",
        );
      }
    }
  });

  test("HTML parsing preserves escaped references after a single decode", () => {
    for (const input of ["&amp;nbsp;", "&#38;nbsp;", "&#x26;nbsp;"]) {
      expect(htmlParserResult("parseInnerHtml(input)[0].textContent", input)).toBe("&nbsp;");
    }
    expect(htmlParserResult("parseInnerHtml(input)[0].textContent", "&amp;amp;nbsp;")).toBe(
      "&amp;nbsp;",
    );
    expect(htmlParserResult("decodeHtmlEntities(input)", "&lt;&gt;&amp;&quot;&#39;&#xa;&#10;")).toBe(
      "<>&\"'\n\n",
    );
    expect(htmlParserResult("parseInnerHtml(input)[0].textContent", "&missing; &#x110000;")).toBe(
      "&missing; &#x110000;",
    );
  });

  test("HTML attributes decode once while direct text nodes preserve literal input", () => {
    for (const reference of ["&nbsp;", "&#160;", "&#xA0;", "\u00A0"]) {
      const input = `<span data-value="${reference}">value</span>`;
      expect(htmlParserResult('parseInnerHtml(input)[0].getAttribute("data-value")', input)).toBe(
        "\u00A0",
      );
    }
    for (const reference of ["&amp;nbsp;", "&#38;nbsp;", "&#x26;nbsp;"]) {
      const input = `<span data-value="${reference}">value</span>`;
      expect(htmlParserResult('parseInnerHtml(input)[0].getAttribute("data-value")', input)).toBe(
        "&nbsp;",
      );
    }
    for (const input of ["&nbsp;", "&#160;", "&#xA0;", "&amp;nbsp;", "\u00A0"]) {
      expect(htmlParserResult("new KatanaTextNode(input).textContent", input)).toBe(input);
    }
  });

  test("HTML parsing preserves special prototype property names as literal text and attributes", () => {
    for (const diagramType of ["block", "classDiagram", "c4", "flowchart"]) {
      for (const input of ["&constructor;", "&toString;", "&valueOf;", "&__proto__;"]) {
        expect(htmlParserResult("parseInnerHtml(input)[0].textContent", input, diagramType)).toBe(
          input,
        );
        const markup = `<span data-value="${input}">value</span>`;
        expect(
          htmlParserResult(
            'parseInnerHtml(input)[0].getAttribute("data-value")',
            markup,
            diagramType,
          ),
        ).toBe(input);
      }
    }
  });
}
