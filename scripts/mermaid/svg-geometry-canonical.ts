import type { Element as XmlElement } from "@xmldom/xmldom";
import {
  type CssNode,
  type Declaration,
  generate,
  type List,
  type ListItem,
  parse,
  walk,
} from "css-tree";

export const PAINT_PROPERTIES = new Set([
  "color",
  "fill",
  "flood-color",
  "lighting-color",
  "stop-color",
  "stroke",
]);
const CSS_FUNCTION = /^(rgba?|hsla?)\((.*)\)$/i;

export function idAliases(root: XmlElement): Map<string, string> {
  const aliases = new Map<string, string>();
  const elements = [root, ...Array.from(root.getElementsByTagName("*"))];
  for (const [index, element] of elements.entries()) {
    const id = element.getAttribute("id");
    if (typeof id === "string" && id !== "") aliases.set(id, `krr-id-${index}`);
  }
  return aliases;
}

export function canonicalElement(element: XmlElement, ids: Map<string, string>): unknown {
  const attributes = Array.from(element.attributes)
    .map(
      (attribute) =>
        [attribute.name, canonicalAttribute(attribute.name, attribute.value, ids)] as const,
    )
    .sort(([left], [right]) => left.localeCompare(right));
  const children = Array.from(element.childNodes).flatMap((child) => {
    if (child.nodeType === 1) return [canonicalElement(child as XmlElement, ids)];
    if (child.nodeType !== 3 && child.nodeType !== 4) return [];
    const text = child.nodeValue ?? "";
    if (text.trim() === "" && !textBearing(element)) return [];
    return [element.localName === "style" ? canonicalCss(text, "stylesheet", ids) : text];
  });
  return { name: element.nodeName, attributes, children };
}

export function canonicalAttribute(
  name: string,
  value: string,
  ids: Map<string, string>,
  ignorePaintDeclarations = false,
): string {
  const normalizedName = name.toLowerCase();
  if (normalizedName === "id") return ids.get(value) ?? value;
  if (normalizedName === "style")
    return canonicalCss(value, "declarationList", ids, ignorePaintDeclarations);
  if (PAINT_PROPERTIES.has(normalizedName)) {
    return value.trim().toLowerCase().startsWith("url(")
      ? canonicalAttributeReferences(normalizedName, value, ids)
      : paintToken(value);
  }
  return canonicalAttributeReferences(normalizedName, value, ids);
}

export function canonicalCss(
  source: string,
  context: "stylesheet" | "declarationList",
  ids: Map<string, string>,
  ignorePaintDeclarations = false,
): string {
  const ast = parse(source, { context });
  if (ignorePaintDeclarations) removePaintDeclarations(ast);
  walk(ast, (node) => {
    if (node.type === "Declaration") canonicalDeclaration(node);
    if (node.type === "IdSelector") node.name = referenceAlias(node.name, ids);
    if (node.type === "Url" && node.value.startsWith("#")) {
      node.value = `#${referenceAlias(node.value.slice(1), ids)}`;
    }
  });
  return generate(ast);
}

function removePaintDeclarations(ast: ReturnType<typeof parse>) {
  walk(ast, (node: CssNode, item: ListItem<CssNode>, list: List<CssNode>) => {
    if (node.type === "Declaration" && PAINT_PROPERTIES.has(node.property.toLowerCase())) {
      list.remove(item);
    }
  });
  walk(ast, {
    reverse: true,
    enter(node: CssNode, item: ListItem<CssNode>, list: List<CssNode>) {
      if (node.type === "Rule" && node.block.children.isEmpty) list.remove(item);
      if (node.type === "Atrule" && node.block?.children.isEmpty) list.remove(item);
    },
  });
}

function referenceAlias(id: string, ids: Map<string, string>): string {
  const existing = ids.get(id);
  return existing ?? "krr-unresolved-reference";
}

function canonicalDeclaration(node: Declaration) {
  if (!PAINT_PROPERTIES.has(node.property.toLowerCase())) return;
  let hasUrlReference = false;
  walk(node.value, (child) => {
    if (child.type === "Url") hasUrlReference = true;
  });
  if (hasUrlReference) return;
  const value = generate(node.value);
  const token = paintToken(value);
  node.value = parse(token, { context: "value" }) as Declaration["value"];
}

function canonicalAttributeReferences(
  name: string,
  value: string,
  ids: Map<string, string>,
): string {
  if (name === "href" || name.endsWith(":href")) {
    if (!value.startsWith("#")) return value;
    const id = value.slice(1);
    return `#${referenceAlias(id, ids)}`;
  }
  if (name === "aria-labelledby" || name === "aria-describedby") {
    return value
      .split(/\s+/)
      .map((id) => referenceAlias(id, ids))
      .join(" ");
  }
  return value.replace(
    /url\(\s*(['"]?)#([^\s)'"]+)\1\s*\)/g,
    (_reference, _quote: string, id: string) => `url(#${referenceAlias(id, ids)})`,
  );
}

function paintToken(value: string): string {
  const normalized = value.trim().toLowerCase();
  if (normalized === "none") return "none";
  return `krr-neutral-paint/${paintAlpha(normalized)}`;
}

function paintAlpha(value: string): string {
  if (value === "transparent") return "0";
  if (value === "currentcolor") return "currentColor";
  const hex = value.match(/^#([\da-f]{3,8})$/i)?.[1];
  if (hex !== undefined) return hexAlpha(hex);
  const functionMatch = value.match(CSS_FUNCTION);
  if (functionMatch !== null) return functionAlpha(functionMatch, value);
  if (/^[a-z][a-z\d-]*$/i.test(value)) return value === "transparent" ? "0" : "1";
  throw new Error(`Neutral geometry does not support paint syntax: ${value}`);
}

function hexAlpha(hex: string): string {
  if (![3, 4, 6, 8].includes(hex.length)) {
    throw new Error(`Neutral geometry does not support paint syntax: #${hex}`);
  }
  if (hex.length === 4) return normalizeAlpha(Number.parseInt(hex[3] ?? "0", 16) / 15);
  if (hex.length === 8) return normalizeAlpha(Number.parseInt(hex.slice(6), 16) / 255);
  return "1";
}

function functionAlpha(match: RegExpMatchArray, value: string): string {
  const family = match[1]?.toLowerCase() ?? "";
  const components = (match[2] ?? "").trim();
  const parts = components.includes(",")
    ? components.split(",").map((part) => part.trim())
    : components.replace("/", " ").split(/\s+/);
  if (parts.length === 3 && ["rgb", "hsl"].includes(family)) return "1";
  if (parts.length !== 4 || !["rgb", "rgba", "hsl", "hsla"].includes(family))
    throw new Error(`Neutral geometry does not support paint syntax: ${value}`);
  const alphaText = parts[3] ?? "";
  const alpha = Number.parseFloat(alphaText.replace(/%$/, ""));
  if (!Number.isFinite(alpha)) {
    throw new Error(`Neutral geometry has invalid paint alpha: ${value}`);
  }
  return normalizeAlpha(alphaText.endsWith("%") ? alpha / 100 : alpha);
}

function normalizeAlpha(value: number): string {
  if (!Number.isFinite(value)) throw new Error("Neutral geometry paint alpha is not finite");
  return Math.min(1, Math.max(0, value)).toString();
}

export function textBearing(element: XmlElement): boolean {
  return ["text", "tspan", "textPath", "title", "desc"].includes(element.localName ?? "");
}
