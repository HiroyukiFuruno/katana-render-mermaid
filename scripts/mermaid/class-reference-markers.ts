import type { Element as XmlElement } from "@xmldom/xmldom";
import { type Point, type Rule } from "./class-reference-types";
import { fail, parent, numeric, numbers, point, transform } from "./class-reference-geometry";
import { bounds } from "./class-reference-paths";
import { markerVertices } from "./class-reference-nodes";
import { assertVisible } from "./class-reference-visibility";
import { paintPresent, visibleStroke } from "./class-reference-paint";

function assertMarkerPaint(shape: XmlElement, marker: XmlElement, css: Rule[]) {
  if (paintPresent(shape, "fill", css, "black")) return fail("invalid:marker-not-hollow");
  if (!visibleStroke(shape, css)) return fail("invalid:marker-invisible-stroke");
  for (
    let element: XmlElement | null = shape;
    element && element !== parent(marker);
    element = parent(element)
  ) {
    assertVisible(element, css);
  }
}

function assertMarkerReference(marker: XmlElement, shape: XmlElement, vertices: Point[]) {
  const refX = numeric(marker.getAttribute("refX") ?? "0"),
    refY = numeric(marker.getAttribute("refY") ?? "0");
  const triangle = bounds(
    vertices.map((vertex) => point(transform(shape.getAttribute("transform") ?? ""), vertex)),
  );
  if (
    refX < triangle.left ||
    refX > triangle.right ||
    refY < triangle.top ||
    refY > triangle.bottom
  )
    return fail("invalid:marker-reference-outside");
  const viewBox = marker.getAttribute("viewBox");
  if (viewBox) {
    const values = numbers(viewBox);
    if (values.length !== 4 || (values[2] ?? 0) <= 0 || (values[3] ?? 0) <= 0)
      return fail("unsupported:marker-viewbox");
  }
}

export function hollowMarker(marker: XmlElement, css: Rule[]): number {
  if (
    marker.getAttribute("markerUnits") !== "userSpaceOnUse" ||
    marker.getAttribute("orient") !== "auto"
  )
    return fail("unsupported:marker-coordinate-system");
  const width = numeric(marker.getAttribute("markerWidth") ?? ""),
    height = numeric(marker.getAttribute("markerHeight") ?? "");
  if (width <= 0 || height <= 0) return fail("invalid:marker-size");
  const children = Array.from(marker.childNodes).filter(
    (child): child is XmlElement => child.nodeType === 1,
  );
  if (children.length !== 1) return fail("unsupported:marker-shapes");
  const shape = children[0] as XmlElement;
  assertMarkerReference(marker, shape, markerVertices(shape));
  assertMarkerPaint(shape, marker, css);
  // 接続線の短縮を marker の実寸法内だけ許容する。図固有の座標は使わない。
  return Math.max(width, height);
}
