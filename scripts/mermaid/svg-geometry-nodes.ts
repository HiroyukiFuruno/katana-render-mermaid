import type { Element as XmlElement, Node as XmlNode } from "@xmldom/xmldom";
import { canonicalCss, PAINT_PROPERTIES, textBearing } from "./svg-geometry-canonical";

export function attributeMap(element: XmlElement, comparePaintAttributes: boolean): Map<string, string> {
  return new Map(
    Array.from(element.attributes)
      .filter(
        (attribute) =>
          comparePaintAttributes || !PAINT_PROPERTIES.has(attribute.name.toLowerCase()),
      )
      .map((attribute) => [attribute.name, attribute.value]),
  );
}

export function canonicalChildren(
  element: XmlElement,
  ids: Map<string, string>,
  ignorePaintDeclarations: boolean,
) {
  const children: Array<{ element: XmlElement | null; text: string }> = [];
  for (const node of Array.from(element.childNodes as Iterable<XmlNode>)) {
    if (node.nodeType === 1) {
      children.push({ element: node as XmlElement, text: "" });
      continue;
    }
    if (node.nodeType !== 3 && node.nodeType !== 4) continue;
    const value = node.nodeValue ?? "";
    if (value.trim() === "" && !textBearing(element)) continue;
    children.push({
      element: null,
      text:
        element.localName === "style"
          ? canonicalCss(value, "stylesheet", ids, ignorePaintDeclarations)
          : value,
    });
  }
  return children;
}
