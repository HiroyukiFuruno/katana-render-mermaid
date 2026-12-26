import type { Element as XmlElement } from "@xmldom/xmldom";
import { type Specificity, type Rule, type Declaration } from "./class-reference-types";
import { fail, named } from "./class-reference-geometry";
import { selectorTokens, simpleSelector } from "./class-reference-selectors";

export function declarations(value: string): Map<string, Declaration> {
  const result = new Map<string, Declaration>();
  for (const token of cssLexicalInput(value).split(";")) {
    if (!token.trim()) continue;
    const index = token.indexOf(":");
    if (index < 1) return fail(`unsupported:css-declaration:${token}`);
    const text = token.slice(index + 1).trim();
    const declaration = {
      value: text.replace(/\s*!important\s*$/i, "").trim(),
      important: /!important\s*$/i.test(text),
    };
    const name = declarationName(token.slice(0, index).trim());
    if (!result.get(name)?.important || declaration.important) result.set(name, declaration);
  }
  return result;
}

function declarationName(value: string): string {
  if (value.startsWith("--")) {
    if (!/^--[a-zA-Z0-9_-]+$/.test(value)) return fail(`unsupported:custom-property:${value}`);
    return value;
  }
  if (!/^-?[a-zA-Z][a-zA-Z0-9-]*$/.test(value)) return fail(`unsupported:css-property:${value}`);
  return value.toLowerCase();
}

function cssStringEnd(value: string, start: number): number {
  const quote = value[start];
  for (let index = start + 1; index < value.length; index += 1) {
    const character = value[index] ?? "";
    if (character === "\\") {
      if (/[\r\n\f;{}]/.test(value[index + 1] ?? "")) return fail("unsupported:css-string");
      index += 1;
      continue;
    }
    if (character === quote) return index + 1;
    if (/[\r\n\f;{}]/.test(character)) return fail("unsupported:css-string");
  }
  return fail("unsupported:css-string");
}

function cssLexicalInput(value: string): string {
  for (let index = 0; index < value.length; ) {
    const character = value[index] ?? "";
    if (character === '"' || character === "'") index = cssStringEnd(value, index);
    else {
      // コメント境界のtokenを推測すると、selectorや宣言の実効値を変えてしまう。
      if (value.startsWith("/*", index)) return fail("unsupported:css-comment");
      if (character === "\\") return fail("unsupported:css-escape");
      index += 1;
    }
  }
  return value;
}

function withoutKeyframes(value: string): string {
  return cssLexicalInput(value).replace(
    /@keyframes\s+[\w-]+\s*\{((?:\s*(?:from|to|[\d.]+%)\s*\{[^{}]*\}\s*)+)\}/g,
    (_match, body: string) => {
      for (const frame of body.matchAll(/\{([^{}]*)\}/g))
        for (const property of declarations(frame[1] ?? "").keys())
          if (property !== "stroke-dashoffset") return fail("unsupported:css-keyframe-property");
      return "";
    },
  );
}

export function rules(root: XmlElement): Rule[] {
  const result: Rule[] = [];
  for (const style of named(root, "style")) {
    const css = withoutKeyframes(style.textContent ?? "");
    let end = 0;
    for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (css.slice(end, match.index).trim()) return fail("unsupported:css-schema");
      for (const selector of (match[1] ?? "").split(","))
        result.push(cssRule(selector, match[2] ?? ""));
      end = (match.index ?? 0) + match[0].length;
    }
    if (css.slice(end).trim()) return fail("unsupported:css-schema");
  }
  return result;
}

function cssRule(selector: string, body: string): Rule {
  const specificity: Specificity = [0, 0, 0];
  for (const token of selectorTokens(selector)) {
    const parsed = simpleSelector(token);
    if (parsed.tag && parsed.tag !== "*") specificity[2] += 1;
    for (const part of parsed.parts) {
      if (part[1]) specificity[0] += 1;
      else specificity[1] += 1;
    }
  }
  return { selector: selector.trim(), values: declarations(body), specificity };
}
