import { expect, test } from "bun:test";
import { type Element as XmlElement } from "@xmldom/xmldom";
import { inspectClassReference } from "./class-reference-integrity";
import { elements, group, mutate, nodeCascadeSvg, rejects } from "./class_reference_integrity_contract_support";

for (const importance of ["", "!important"]) {
  test(`ID非表示は11classの後置表示より強い ${importance}`, () => {
    rejects(
      nodeCascadeSvg(
        (id) =>
          `#${id}{display:none${importance}}${".node".repeat(11)}{display:inline${importance}}`,
      ),
      "invalid:element-invisible",
    );
  });
}

test("inline重要非表示は多数IDの重要表示より強い", () => {
  rejects(
    nodeCascadeSvg(
      (id) => `${`#${id}`.repeat(11)}{display:inline!important}`,
      "display:none!important",
    ),
    "invalid:element-invisible",
  );
});

test("stylesheet重要非表示はinline通常表示より強い", () => {
  rejects(
    nodeCascadeSvg((id) => `#${id}{display:none!important}`, "display:inline"),
    "invalid:element-invisible",
  );
});

test("属性value内のIDとclass記号は詳細度へ加算しない", () => {
  rejects(
    nodeCascadeSvg(
      (id) =>
        `#${id}{display:none!important}[data-cascade="#.#.#.#.#.#.#.#.#.#.#."]{display:inline!important}`,
    ),
    "invalid:element-invisible",
  );
});

test("class非表示は多数tagの表示より強い", () => {
  rejects(
    mutate((root) => {
      const node = elements(root, "g").find((element) => group(element, "node")) as XmlElement;
      const document = root.ownerDocument;
      if (!document) throw new Error("test-svg-document");
      node.setAttribute("class", `${node.getAttribute("class") ?? ""} cascade-node`);
      for (let index = 0; index < 11; index += 1) {
        const wrapper = document.createElementNS(root.namespaceURI, "g");
        node.parentNode?.insertBefore(wrapper, node);
        wrapper.appendChild(node);
      }
      const style = elements(root, "style")[0] as XmlElement;
      style.textContent = `${style.textContent ?? ""} .cascade-node{display:none!important}${"g ".repeat(11)}g{display:inline!important}`;
    }),
    "invalid:element-invisible",
  );
});

for (const importance of ["", "!important"]) {
  test(`同じ詳細度では後置非表示が勝つ ${importance}`, () => {
    rejects(
      nodeCascadeSvg(
        (id) => `#${id}{display:inline${importance}}#${id}{display:none${importance}}`,
      ),
      "invalid:element-invisible",
    );
  });
  test(`同じ詳細度では後置表示が勝つ ${importance}`, () => {
    const result = inspectClassReference(
      nodeCascadeSvg(
        (id) => `#${id}{display:none${importance}}#${id}{display:inline${importance}}`,
      ),
      "en",
    );
    expect(result.reasons).toEqual([]);
    expect(result.accepted).toBe(true);
  });
}

test("inline通常表示は多数IDの通常非表示より強い", () => {
  const result = inspectClassReference(
    nodeCascadeSvg((id) => `${`#${id}`.repeat(11)}{display:none}`, "display:inline"),
    "en",
  );
  expect(result.reasons).toEqual([]);
  expect(result.accepted).toBe(true);
});

test("root疑似class非表示はtagの後置表示より強い", () => {
  rejects(
    mutate((root) => {
      const style = elements(root, "style")[0] as XmlElement;
      style.textContent = `${style.textContent ?? ""} :root{display:none!important}svg{display:inline!important}`;
    }),
    "invalid:element-invisible",
  );
});
