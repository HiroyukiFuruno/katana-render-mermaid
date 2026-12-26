import { expect, test } from "bun:test";
import {
  DRAWIO_SERIALIZATION_CASES,
  serializationResult,
} from "./svg_normalizer_general_contract_support";

export function registerSerializationContractTests(): void {
  test("innerHTML escapes own literal text once and preserves TextNode serialization", () => {
    for (const [input, serialized] of [
      ["a&<b> &ouml;", "a&amp;&lt;b&gt; &amp;ouml;"],
      ["<![CDATA[a & b < c]]>", "&lt;![CDATA[a &amp; b &lt; c]]&gt;"],
    ] as const) {
      const result = serializationResult(
        `(() => {
      const div = document.createElement("div"); div.textContent = input;
      const text = document.createTextNode(input);
      return JSON.stringify([div.textContent, div.innerHTML, div.outerHTML, text.outerHTML]);
    })()`,
        input,
      );
      expect(result).toBe(
        JSON.stringify([input, serialized, `<div>${serialized}</div>`, serialized]),
      );
    }
  });

  test("innerHTML retains own text before appended br and hr for all Drawio entity cases", () => {
    for (const [property, input, text, serialized] of DRAWIO_SERIALIZATION_CASES) {
      const result = serializationResult(
        `(() => {
      const div = document.createElement("div"); div.${property} = input;
      div.setAttribute("data-entity-text", div.textContent);
      div.appendChild(document.createElement("br")); div.appendChild(document.createElement("hr"));
      return JSON.stringify([div.textContent, div.innerHTML, div.outerHTML]);
    })()`,
        input,
      );
      expect(result).toBe(
        JSON.stringify([
          text,
          `${serialized}<br/><hr/>`,
          `<div data-entity-text="${serialized}">${serialized}<br/><hr/></div>`,
        ]),
      );
    }
  });

  test("innerHTML serializes own and child text in order without duplicating or double escaping", () => {
    const result = serializationResult(
      `(() => {
    const div = document.createElement("div"); div.textContent = input;
    div.appendChild(document.createTextNode(" child&"));
    const span = document.createElement("span"); span.textContent = " nested<"; div.appendChild(span);
    const before = div.innerHTML; const text = div.textContent;
    div.innerHTML = before;
    return JSON.stringify([text, before, div.textContent, div.innerHTML]);
  })()`,
      "own&ouml;",
    );
    expect(result).toBe(
      JSON.stringify([
        "own&ouml; child& nested<",
        "own&amp;ouml; child&amp;<span> nested&lt;</span>",
        "own&ouml; child& nested<",
        "own&amp;ouml; child&amp;<span> nested&lt;</span>",
      ]),
    );
  });

  test("innerHTML preserves own text and style through shallow and deep element clones", () => {
    const result = serializationResult(
      `(() => {
    const div = document.createElement("div"); div.textContent = input;
    div.style.setProperty("color", "red");
    div.appendChild(document.createElement("br")); div.appendChild(document.createElement("hr"));
    const shallow = div.cloneNode(); const deep = div.cloneNode(true);
    const style = document.createElement("style"); style.textContent = input;
    return JSON.stringify([shallow.innerHTML, deep.innerHTML, deep.outerHTML, style.outerHTML]);
  })()`,
      "a&<b>",
    );
    expect(result).toBe(
      JSON.stringify([
        "a&amp;&lt;b&gt;",
        "a&amp;&lt;b&gt;<br/><hr/>",
        '<div style="color: red;">a&amp;&lt;b&gt;<br/><hr/></div>',
        "<style>a&amp;&lt;b&gt;</style>",
      ]),
    );
  });
}
