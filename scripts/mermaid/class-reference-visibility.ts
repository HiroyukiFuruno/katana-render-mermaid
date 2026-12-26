import type { Element as XmlElement } from "@xmldom/xmldom";
import { type Rule } from "./class-reference-types";
import { NUMBER, fail, parent, numeric } from "./class-reference-geometry";
import { declarations } from "./class-reference-css-parser";
import { matches } from "./class-reference-selectors";
import { computed } from "./class-reference-style";
import { paintValuePresent } from "./class-reference-paint";

const PAINT_PROPERTIES = new Set(
  "color fill fill-opacity stroke stroke-opacity stroke-width stroke-dasharray stroke-dashoffset stroke-linecap stroke-linejoin stroke-miterlimit marker marker-start marker-mid marker-end display visibility opacity filter clip clip-path mask mask-image overflow".split(
    " ",
  ),
);
const TEXT_METADATA_PROPERTIES = new Set(
  "font-family font-size font-weight font-style text-anchor line-height text-align vertical-align cursor background background-color margin".split(
    " ",
  ),
);

function appliedProperties(element: XmlElement, css: Rule[]): Set<string> {
  const applied = new Set(declarations(element.getAttribute("style") ?? "").keys());
  for (const rule of css)
    if (matches(element, rule.selector))
      for (const property of rule.values.keys()) applied.add(property);
  return applied;
}

function assertPropertyEffect(element: XmlElement, css: Rule[], property: string) {
  if (property.startsWith("--") || TEXT_METADATA_PROPERTIES.has(property)) return;
  if (property === "max-width") {
    const value = computed(element, property, css, "none").trim();
    if (
      element.localName !== "svg" ||
      !new RegExp(`^${NUMBER}px$`).test(value) ||
      numeric(value.slice(0, -2)) <= 0
    )
      return fail("unsupported:viewport-max-width");
    return;
  }
  if (property.startsWith("animation") || property.startsWith("transition")) {
    const value = computed(element, property, css, "none").trim().toLowerCase();
    if (
      ["animation", "animation-name", "transition", "transition-property"].includes(property) &&
      value === "none"
    )
      return;
    return fail(`unsupported:active-css-effect:${property}`);
  }
  if (!PAINT_PROPERTIES.has(property)) return fail(`unsupported:css-property-effect:${property}`);
}

function assertDeclarationSchema(element: XmlElement, css: Rule[]) {
  for (const property of appliedProperties(element, css))
    assertPropertyEffect(element, css, property);
  const overflow = computed(element, "overflow", css, "visible").trim().toLowerCase();
  if (overflow !== "visible") return fail("unsupported:visibility-effect:overflow");
  const cap = computed(element, "stroke-linecap", css, "butt").trim().toLowerCase();
  if (!["butt", "round", "square"].includes(cap)) return fail("unsupported:stroke-linecap");
  const join = computed(element, "stroke-linejoin", css, "miter").trim().toLowerCase();
  if (!["miter", "round", "bevel"].includes(join)) return fail("unsupported:stroke-linejoin");
}

function assertSourcePreservingFilter(element: XmlElement, css: Rule[]) {
  const value = computed(element, "filter", css, "none").trim().toLowerCase();
  if (value === "none") return;
  const shadow = value.match(/^drop-shadow\(\s*(.+?)\s*\)$/)?.[1];
  if (!shadow) return fail("unsupported:visibility-effect:filter");
  const unit = `${NUMBER}(?:px)?`;
  const match = shadow.match(new RegExp(`^(${unit})\\s+(${unit})(?:\\s+(${unit}))?(?:\\s+(.+))?$`));
  if (!match) return fail("unsupported:filter-drop-shadow-schema");
  for (const lengthValue of match.slice(1, 4).filter((part) => part !== undefined)) {
    const amount = numeric(lengthValue.replace(/px$/, ""));
    if (amount !== 0 && !lengthValue.endsWith("px"))
      return fail("unsupported:filter-drop-shadow-unit");
  }
  if (match[3] !== undefined && numeric(match[3].replace(/px$/, "")) < 0)
    return fail("unsupported:filter-drop-shadow-blur");
  let color = match[4];
  if (color === "currentcolor")
    color = computed(element, "color", css, "black").trim().toLowerCase();
  if (color !== undefined) {
    if (color === "none") return fail("unsupported:filter-drop-shadow-color");
    paintValuePresent(color);
  }
}

export function assertVisible(element: XmlElement, css: Rule[]) {
  assertDeclarationSchema(element, css);
  assertSourcePreservingFilter(element, css);
  for (const property of ["clip-path", "mask", "mask-image", "clip"]) {
    const value = computed(element, property, css, "none").trim().toLowerCase();
    const defaults = property === "clip" ? ["none", "auto"] : ["none"];
    if (!defaults.includes(value)) return fail(`unsupported:visibility-effect:${property}`);
  }
  const display = computed(element, "display", css, "inline").trim().toLowerCase();
  const displayKeywords = ["none", "inline", "block", "inline-block"];
  if (!displayKeywords.includes(display)) return fail("unsupported:display-value");
  if (
    numeric(computed(element, "opacity", css, "1")) <= 0 ||
    display === "none" ||
    computed(element, "visibility", css, "visible").trim().toLowerCase() !== "visible"
  )
    return fail("invalid:element-invisible");
}

export function assertVisibleTree(element: XmlElement, css: Rule[]) {
  for (let current: XmlElement | null = element; current; current = parent(current))
    assertVisible(current, css);
}
