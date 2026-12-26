import type { Element as XmlElement } from "@xmldom/xmldom";
import { type Rule } from "./class-reference-types";
import { NUMBER, fail, named, numeric } from "./class-reference-geometry";
import { computed, fontSize } from "./class-reference-style";
import { assertVisibleTree } from "./class-reference-visibility";

const CSS_COLOR_NAMES = new Set(
  "aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen".split(
    " ",
  ),
);

function colorArguments(body: string): {
  channels: string[];
  alpha: string | null;
  legacy: boolean;
} {
  if (body.includes(",")) {
    if (body.includes("/")) return fail("unsupported:color-mixed-separators");
    const tokens = body.split(",").map((token) => token.trim());
    if (tokens.length !== 3 && tokens.length !== 4) return fail("unsupported:color-legacy-arity");
    return { channels: tokens.slice(0, 3), alpha: tokens[3] ?? null, legacy: true };
  }
  const parts = body.trim().split("/");
  if (parts.length > 2) return fail("unsupported:color-alpha-separator");
  const channels = (parts[0] ?? "").trim().split(/\s+/);
  if (channels.length !== 3) return fail("unsupported:color-modern-arity");
  return { channels, alpha: parts[1]?.trim() ?? null, legacy: false };
}

function colorComponent(value: string, percentageRequired: boolean): number {
  const suffix = percentageRequired ? "%" : "%?";
  if (!new RegExp(`^${NUMBER}${suffix}$`).test(value))
    return fail(`unsupported:color-component:${value}`);
  return numeric(value.replace(/%$/, ""));
}

function validateColorChannels(family: string, channels: string[], legacy: boolean) {
  if (family.startsWith("hsl")) {
    const hue = channels[0] ?? "";
    if (!new RegExp(`^${NUMBER}(?:deg)?$`).test(hue)) return fail(`unsupported:color-hue:${hue}`);
    numeric(hue.replace(/deg$/, ""));
    colorComponent(channels[1] ?? "", true);
    colorComponent(channels[2] ?? "", true);
    return;
  }
  for (const channel of channels) colorComponent(channel, false);
  if (legacy && new Set(channels.map((channel) => channel.endsWith("%"))).size !== 1)
    return fail("unsupported:color-legacy-mixed-units");
}

function functionalPaint(value: string): boolean {
  const match = value.match(/^(rgba?|hsla?)\(([^()]*)\)$/);
  if (!match) return fail(`unsupported:paint:${value}`);
  const { channels, alpha, legacy } = colorArguments(match[2] ?? "");
  validateColorChannels(match[1] ?? "", channels, legacy);
  return alpha === null || colorComponent(alpha, false) > 0;
}

export function paintPresent(
  element: XmlElement,
  property: string,
  css: Rule[],
  fallback: string,
): boolean {
  let value = computed(element, property, css, fallback).trim().toLowerCase();
  if (value === "currentcolor")
    value = computed(element, "color", css, "black").trim().toLowerCase();
  return paintValuePresent(value);
}

export function paintValuePresent(value: string): boolean {
  if (["none", "transparent"].includes(value)) return false;
  if (/^#[a-f\d]{3}$|^#[a-f\d]{6}$/.test(value)) return true;
  if (/^#[a-f\d]{4}$|^#[a-f\d]{8}$/.test(value))
    return Number.parseInt(value.slice(value.length === 5 ? -1 : -2), 16) > 0;
  if (CSS_COLOR_NAMES.has(value)) return true;
  return functionalPaint(value);
}

function assertSolidStroke(element: XmlElement, css: Rule[]) {
  const value = computed(element, "stroke-dasharray", css, "none").trim().toLowerCase();
  if (value === "none") return;
  const parts = value.split(/\s*,\s*|\s+/);
  if (!parts.length || parts.some((part) => !new RegExp(`^${NUMBER}(?:px|%)?$`).test(part)))
    return fail("unsupported:stroke-dasharray-schema");
  const lengths = parts.map((part) => numeric(part.replace(/px$|%$/, "")));
  if (lengths.some((value) => value < 0)) return fail("unsupported:stroke-dasharray-negative");
  const pattern = lengths.length % 2 === 0 ? lengths : [...lengths, ...lengths];
  if (pattern.some((value, index) => index % 2 === 1 && value !== 0))
    return fail("unsupported:stroke-nonsolid-dash");
}

export function visibleStroke(element: XmlElement, css: Rule[]): boolean {
  const visible =
    paintPresent(element, "stroke", css, "none") &&
    numeric(computed(element, "stroke-width", css, "1").replace(/px$/, "")) > 0 &&
    numeric(computed(element, "stroke-opacity", css, "1")) > 0;
  if (visible) assertSolidStroke(element, css);
  return visible;
}

export function visibleFill(element: XmlElement, css: Rule[]): boolean {
  return (
    paintPresent(element, "fill", css, "black") &&
    numeric(computed(element, "fill-opacity", css, "1")) > 0
  );
}

export function assertTextVisible(text: XmlElement, css: Rule[]) {
  for (const element of [text, ...named(text, "tspan")]) {
    if (!(element.textContent ?? "").trim()) continue;
    assertVisibleTree(element, css);
    const hasDirectText = Array.from(element.childNodes).some(
      (child) => [3, 4].includes(child.nodeType) && (child.nodeValue ?? "").trim() !== "",
    );
    if (hasDirectText) fontSize(element, css);
    if (hasDirectText && !visibleFill(element, css) && !visibleStroke(element, css))
      return fail("invalid:text-invisible-paint");
  }
}
