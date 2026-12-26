import type { Element as XmlElement } from "@xmldom/xmldom";
import { canonicalAttribute } from "./svg-geometry-canonical";
import { attributeMap, canonicalChildren } from "./svg-geometry-nodes";

const NUMERIC_TRANSFORM = /[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:e[-+]?\d+)?/gi;
const TRANSFORM_TOLERANCE = 0.00001;

export function compareElements(
  left: XmlElement,
  right: XmlElement,
  leftIds: Map<string, string>,
  rightIds: Map<string, string>,
  path: string,
  reasons: string[],
  comparePaintAttributes: boolean,
): number {
  if (left.nodeName !== right.nodeName) reasons.push(`${path}:element-order-or-name`);
  const maxAttributeDelta = compareAttributes(
    left,
    right,
    leftIds,
    rightIds,
    path,
    reasons,
    comparePaintAttributes,
  );
  const maxChildDelta = compareChildren(
    left,
    right,
    leftIds,
    rightIds,
    path,
    reasons,
    comparePaintAttributes,
  );
  return Math.max(maxAttributeDelta, maxChildDelta);
}

function compareAttributes(
  left: XmlElement,
  right: XmlElement,
  leftIds: Map<string, string>,
  rightIds: Map<string, string>,
  path: string,
  reasons: string[],
  comparePaintAttributes: boolean,
): number {
  let maxDelta = 0;
  const leftAttributes = attributeMap(left, comparePaintAttributes),
    rightAttributes = attributeMap(right, comparePaintAttributes);
  if (leftAttributes.size !== rightAttributes.size) reasons.push(`${path}:attribute-count`);
  for (const [name, leftValue] of leftAttributes) {
    maxDelta = Math.max(
      maxDelta,
      compareAttribute(
        name,
        leftValue,
        rightAttributes.get(name),
        leftIds,
        rightIds,
        path,
        reasons,
        comparePaintAttributes,
      ),
    );
  }
  return maxDelta;
}

function compareAttribute(
  name: string,
  left: string,
  right: string | undefined,
  leftIds: Map<string, string>,
  rightIds: Map<string, string>,
  path: string,
  reasons: string[],
  comparePaintAttributes: boolean,
): number {
  if (right === undefined) {
    reasons.push(`${path}:missing-attribute:${name}`);
    return 0;
  }
  if (name.toLowerCase() === "transform") {
    const delta = compareTransforms(left, right);
    if (delta === null) {
      reasons.push(`${path}:transform`);
      return 0;
    }
    if (delta > TRANSFORM_TOLERANCE) reasons.push(`${path}:transform`);
    return delta;
  }
  if (
    canonicalAttribute(name, left, leftIds, !comparePaintAttributes) !==
    canonicalAttribute(name, right, rightIds, !comparePaintAttributes)
  ) {
    reasons.push(`${path}:attribute:${name}`);
  }
  return 0;
}

function compareChildren(
  left: XmlElement,
  right: XmlElement,
  leftIds: Map<string, string>,
  rightIds: Map<string, string>,
  path: string,
  reasons: string[],
  comparePaintAttributes: boolean,
): number {
  const leftChildren = canonicalChildren(left, leftIds, !comparePaintAttributes),
    rightChildren = canonicalChildren(right, rightIds, !comparePaintAttributes);
  if (leftChildren.length !== rightChildren.length) reasons.push(`${path}:child-count`);
  let maxDelta = 0;
  for (const [index, child] of leftChildren.entries()) {
    const other = rightChildren.at(index);
    maxDelta = Math.max(
      maxDelta,
      compareChild(
        child,
        other,
        leftIds,
        rightIds,
        `${path}/${index}`,
        reasons,
        comparePaintAttributes,
      ),
    );
  }
  return maxDelta;
}

function compareChild(
  child: { element: XmlElement | null; text: string },
  other: { element: XmlElement | null; text: string } | undefined,
  leftIds: Map<string, string>,
  rightIds: Map<string, string>,
  path: string,
  reasons: string[],
  comparePaintAttributes: boolean,
): number {
  if (other === undefined) return 0;
  if (child.element === null || other.element === null) {
    if (child.text !== other.text) reasons.push(`${path}:text-content`);
    return 0;
  }
  return compareElements(
    child.element,
    other.element,
    leftIds,
    rightIds,
    path,
    reasons,
    comparePaintAttributes,
  );
}

function compareTransforms(left: string, right: string): number | null {
  const leftPrefix = left.replace(NUMERIC_TRANSFORM, "#"),
    rightPrefix = right.replace(NUMERIC_TRANSFORM, "#");
  if (leftPrefix !== rightPrefix) return null;
  const leftValues = left.match(NUMERIC_TRANSFORM)?.map(Number) ?? [],
    rightValues = right.match(NUMERIC_TRANSFORM)?.map(Number) ?? [];
  if (leftValues.length !== rightValues.length) return null;
  let maxDelta = 0;
  for (const [index, value] of leftValues.entries()) {
    const other = rightValues.at(index);
    if (other === undefined || !Number.isFinite(value) || !Number.isFinite(other)) return null;
    maxDelta = Math.max(maxDelta, Math.abs(value - other));
  }
  return maxDelta;
}
