import { test } from "bun:test";
import { type Element as XmlElement } from "@xmldom/xmldom";
import {
  elements,
  group,
  mutate,
  rejects,
} from "./class_reference_integrity_contract_support";

for (const target of ["ancestor", "shape"] as const) {
  for (const style of ["display:none", "visibility:hidden", "opacity:0"]) {
    test(`outerbox ${target} ${style} をrejectする`, () => {
      rejects(
        mutate((root) => {
          const outer = elements(root, "g").find((element) =>
            group(element, "outer-path"),
          ) as XmlElement;
          const shape = Array.from(outer.childNodes).find(
            (child) => child.nodeType === 1,
          ) as XmlElement;
          (target === "ancestor" ? outer : shape).setAttribute("style", style);
        }),
        "invalid:element-invisible",
      );
    });
  }
}

for (const property of ["clip-path", "mask", "mask-image"] as const) {
  test(`outerbox ${property}による消失は未対応としてrejectする`, () => {
    rejects(
      mutate((root) => {
        const outer = elements(root, "g").find((element) =>
          group(element, "outer-path"),
        ) as XmlElement;
        const document = root.ownerDocument;
        if (!document) throw new Error("SVG document missing");
        const effect = document.createElementNS(
          "http://www.w3.org/2000/svg",
          property === "mask" ? "mask" : "clipPath",
        );
        effect.setAttribute("id", "empty-box-effect");
        root.appendChild(effect);
        outer.setAttribute("style", `${property}:url(#empty-box-effect)`);
      }),
      `unsupported:svg-tag:${property === "mask" ? "mask" : "clipPath"}`,
    );
  });
}

for (const style of [
  "stroke:none!important",
  "stroke:transparent!important",
  "stroke:rgba(20,30,40,0)!important",
  "stroke-width:0!important",
  "stroke-opacity:0!important",
]) {
  test(`inheritance edge ${style} は不可視としてrejectする`, () => {
    rejects(
      mutate((root) => {
        const edge = elements(root, "path").find(
          (element) => element.getAttribute("data-edge") === "true",
        ) as XmlElement;
        edge.setAttribute("style", style);
      }),
      "invalid:edge-invisible-stroke",
    );
  });
}

test("inheritance edge祖先が非表示ならrejectする", () => {
  rejects(
    mutate((root) => {
      const edge = elements(root, "path").find(
        (element) => element.getAttribute("data-edge") === "true",
      ) as XmlElement;
      (edge.parentNode as XmlElement).setAttribute("style", "display:none");
    }),
    "invalid:element-invisible",
  );
});

test("outerbox fillとstrokeが両方noneならgeometryが残ってもrejectする", () => {
  rejects(
    mutate((root) => {
      const outer = elements(root, "g").find((element) =>
        group(element, "outer-path"),
      ) as XmlElement;
      const shape = Array.from(outer.childNodes).find(
        (child) => child.nodeType === 1,
      ) as XmlElement;
      shape.setAttribute("style", "fill:none!important;stroke:none!important");
    }),
    "invalid:outer-box-invisible-paint",
  );
});

test("未知paint serverは可視と仮定しない", () => {
  rejects(
    mutate((root) => {
      const edge = elements(root, "path").find(
        (element) => element.getAttribute("data-edge") === "true",
      ) as XmlElement;
      edge.setAttribute("style", "stroke:url(#unsupported-paint)!important");
    }),
    "unsupported:paint",
  );
});

test("inheritance edgeにstroke指定がなければrejectする", () => {
  rejects(
    mutate((root) => {
      for (const style of elements(root, "style"))
        style.textContent = (style.textContent ?? "").replace(/(?<![\w-])stroke:[^;{}]*;?/g, "");
    }),
    "invalid:edge-invisible-stroke",
  );
});
