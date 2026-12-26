import type { Element as XmlElement } from "@xmldom/xmldom";
import { fail, classes, parent } from "./class-reference-geometry";

export function selectorTokens(selector: string): string[] {
  const tokens = selector.match(/(?:\[[^\]]*\]|[^\s])+/g) ?? [];
  if (!tokens.length) return fail("unsupported:empty-selector");
  return tokens;
}

export function simpleSelector(selector: string): { tag: string | null; parts: RegExpMatchArray[] } {
  let rest = selector;
  const tag = rest.match(/^(\*|[a-zA-Z][\w-]*)/);
  if (tag) rest = rest.slice(tag[0].length);
  const parts: RegExpMatchArray[] = [];
  while (rest) {
    const match = rest.match(
      /^(?:#([\w\u0080-\uFFFF-]+)|\.([\w-]+)|\[([\w-]+)(?:([*$^]?=)"([^"\\]*)")?\]|(:root))/u,
    );
    if (!match) return fail(`unsupported:css-selector:${selector}`);
    parts.push(match);
    rest = rest.slice(match[0].length);
  }
  if (!tag && !parts.length) return fail("unsupported:empty-selector");
  return { tag: tag?.[0] ?? null, parts };
}

function matchesSimple(element: XmlElement, selector: string): boolean {
  const parsed = simpleSelector(selector);
  if (parsed.tag && parsed.tag !== "*" && parsed.tag !== element.localName) return false;
  return parsed.parts.every((part) => matchesSelectorPart(element, part));
}

function matchesSelectorPart(element: XmlElement, match: RegExpMatchArray): boolean {
  if (match[1]) return element.getAttribute("id") === match[1];
  if (match[2]) return classes(element).includes(match[2]);
  if (match[6]) return parent(element) === null;
  const value = element.getAttribute(match[3] ?? "");
  if (value === null) return false;
  return matchesAttribute(value, match[4] ?? "", match[5] ?? "");
}

function matchesAttribute(value: string, operation: string, expected: string): boolean {
  switch (operation) {
    case "=":
      return value === expected;
    case "$=":
      return value.endsWith(expected);
    case "^=":
      return value.startsWith(expected);
    case "*=":
      return value.includes(expected);
    case "":
      return true;
    default:
      return fail("unsupported:css-attribute-operation");
  }
}

function matchingAncestor(element: XmlElement, token: string): XmlElement | null {
  let current = parent(element);
  while (current && !matchesSimple(current, token)) current = parent(current);
  return current;
}

export function matches(element: XmlElement, selector: string): boolean {
  // 属性の空白を保持し、子結合子など未対応の構文は推測しない。
  const tokens = selectorTokens(selector);
  let current = element;
  if (!matchesSimple(current, tokens.pop() ?? "")) return false;
  for (const token of tokens.reverse()) {
    const ancestor = matchingAncestor(current, token);
    if (!ancestor) return false;
    current = ancestor;
  }
  return true;
}
