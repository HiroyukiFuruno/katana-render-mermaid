import { DOMParser, type Element as XmlElement } from "@xmldom/xmldom";
import { type Rule } from "./class-reference-types";
import { fail, descendants, named } from "./class-reference-geometry";
import { declarations, rules } from "./class-reference-css-parser";
import { specified } from "./class-reference-style";

function assertSvgSchema(root: XmlElement) {
  const all = [root, ...descendants(root)];
  const nodes = [
    ...Array.from(root.ownerDocument?.childNodes ?? []),
    ...all.flatMap((element) => Array.from(element.childNodes)),
  ];
  if (nodes.some((node) => node.nodeType === 7))
    return fail("unsupported:xml-processing-instruction");
  const tags = new Set(
    "svg g defs style text tspan path rect circle polygon marker filter feDropShadow linearGradient stop".split(
      " ",
    ),
  );
  const attributes = new Set(
    "id class role aria-roledescription cx cy d dx dy fill flood-color flood-opacity font-family font-size font-style font-weight gradientUnits height marker-start marker-mid marker-end markerHeight markerUnits markerWidth offset orient points r rx ry refX refY stdDeviation stop-color stop-opacity stroke stroke-opacity stroke-dasharray stroke-dashoffset stroke-linecap stroke-linejoin stroke-miterlimit stroke-width fill-opacity display visibility opacity filter clip clip-path mask mask-image overflow style transform viewBox width x x1 x2 y y1 y2 text-anchor".split(
      " ",
    ),
  );
  for (const element of all) assertSvgElementSchema(element, tags, attributes);
}

function assertSvgElementSchema(element: XmlElement, tags: Set<string>, attributes: Set<string>) {
  if (element.namespaceURI !== "http://www.w3.org/2000/svg")
    return fail("unsupported:svg-namespace");
  if (!tags.has(element.localName ?? "")) return fail(`unsupported:svg-tag:${element.localName}`);
  for (const attribute of Array.from(element.attributes))
    assertSvgAttributeSchema(attribute.name, attribute.namespaceURI, attributes);
}

function assertSvgAttributeSchema(name: string, namespace: string | null, attributes: Set<string>) {
  if (namespace === "http://www.w3.org/2000/xmlns/") return;
  if (namespace) return fail("unsupported:svg-attribute-namespace");
  if (!attributes.has(name) && !/^(?:data-|aria-)/.test(name))
    return fail(`unsupported:svg-attribute:${name}`);
}

export function readSvg(svg: string): { root: XmlElement; css: Rule[] } {
  if (/<!DOCTYPE|<!ENTITY/i.test(svg)) return fail("unsupported:xml-external-declaration");
  const document = new DOMParser({
    onError: (_level, message) => fail(`unsupported:xml:${message}`),
  }).parseFromString(svg, "image/svg+xml");
  const root = document.documentElement;
  if (root?.localName !== "svg" || root.namespaceURI !== "http://www.w3.org/2000/svg")
    return fail("unsupported:svg-root");
  if (
    ["svg", "foreignObject", "use", "script", "animate", "animateTransform", "set"].some(
      (name) => named(root, name).length,
    )
  )
    return fail("unsupported:svg-embedded-layout");
  assertSvgSchema(root);
  const css = rules(root);
  if (
    css.some((rule) =>
      ["transform", "translate", "rotate", "scale"].some((property) => rule.values.has(property)),
    ) ||
    [root, ...descendants(root)].some((element) =>
      ["transform", "translate", "rotate", "scale"].some((property) =>
        declarations(element.getAttribute("style") ?? "").has(property),
      ),
    )
  )
    return fail("unsupported:css-transform");
  for (const element of [root, ...descendants(root)])
    for (const property of [
      "d",
      "x",
      "y",
      "dx",
      "dy",
      "width",
      "height",
      "cx",
      "cy",
      "r",
      "rx",
      "ry",
    ])
      if (specified(element, property, css, false))
        return fail(`unsupported:css-geometry:${property}`);
  return { root, css };
}
