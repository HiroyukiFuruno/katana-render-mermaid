import type { Element as XmlElement } from "@xmldom/xmldom";
import { type Point, type Box, type Rule } from "./class-reference-types";
import { fail, classes, descendants, named, normalized, numeric, numbers, point, world } from "./class-reference-geometry";
import { pathPoints, bounds } from "./class-reference-paths";
import { assertVisibleTree } from "./class-reference-visibility";
import { visibleStroke, visibleFill } from "./class-reference-paint";

export function outerBox(node: XmlElement, css: Rule[]): Box {
  const outers = descendants(node).filter((element) => classes(element).includes("outer-path"));
  const shapes = outers.flatMap((outer) =>
    Array.from(outer.childNodes).filter((child): child is XmlElement => child.nodeType === 1),
  );
  const shape = shapes.find(
    (element) =>
      element.localName === "rect" ||
      (element.localName === "path" && element.getAttribute("fill") !== "none"),
  );
  if (!shape) return fail("unsupported:outer-box-shape");
  assertVisibleTree(shape, css);
  if (!visibleFill(shape, css) && !visibleStroke(shape, css))
    return fail("invalid:outer-box-invisible-paint");
  let vertices: Point[];
  if (shape.localName === "rect") {
    const x = numeric(shape.getAttribute("x") ?? "0"),
      y = numeric(shape.getAttribute("y") ?? "0");
    const width = numeric(shape.getAttribute("width") ?? ""),
      height = numeric(shape.getAttribute("height") ?? "");
    if (width <= 0 || height <= 0) return fail("invalid:outer-box-size");
    vertices = [
      [x, y],
      [x + width, y],
      [x + width, y + height],
      [x, y + height],
    ];
  } else vertices = pathPoints(shape.getAttribute("d") ?? "", false);
  assertRectangle(vertices);
  const box = bounds(vertices.map((p) => point(world(shape), p)));
  if (
    ![box.left, box.top, box.right, box.bottom].every(Number.isFinite) ||
    box.right <= box.left ||
    box.bottom <= box.top
  )
    return fail("invalid:outer-box-size");
  return box;
}

function assertRectangle(vertices: Point[]) {
  if (
    vertices.length !== 4 ||
    new Set(vertices.map(([x]) => x)).size !== 2 ||
    new Set(vertices.map(([, y]) => y)).size !== 2 ||
    new Set(vertices.map((p) => p.join(","))).size !== 4
  )
    return fail("unsupported:outer-box-rectangle");
  for (let index = 0; index < vertices.length; index++) {
    const a = vertices[index] as Point,
      b = vertices[(index + 1) % vertices.length] as Point;
    if (a[0] !== b[0] && a[1] !== b[1]) return fail("unsupported:outer-box-crossing");
  }
}

export function assertContent(node: XmlElement, group: string, expected: string[]) {
  const groups = descendants(node).filter((element) => classes(element).includes(group));
  if (groups.length !== 1) return fail(`unsupported:content-group:${group}`);
  const actual = named(groups[0] as XmlElement, "text")
    .map((text) => normalized(text.textContent ?? ""))
    .sort();
  if (JSON.stringify(actual) !== JSON.stringify([...expected].sort()))
    return fail(`invalid:content:${group}:${JSON.stringify(actual)}`);
}

export function markerVertices(shape: XmlElement): Point[] {
  let vertices: Point[];
  if (shape.localName === "polygon") {
    const args = numbers(shape.getAttribute("points") ?? "");
    if (args.length !== 6) return fail("invalid:marker-triangle");
    const [x1, y1, x2, y2, x3, y3] = args as [number, number, number, number, number, number];
    vertices = [
      [x1, y1],
      [x2, y2],
      [x3, y3],
    ];
  } else if (shape.localName === "path" && /[zZ]\s*$/.test(shape.getAttribute("d") ?? ""))
    vertices = pathPoints(shape.getAttribute("d") ?? "", false);
  else return fail("unsupported:marker-triangle-schema");
  if (vertices.length !== 3) return fail("invalid:marker-triangle");
  const [a, b, c] = vertices as [Point, Point, Point];
  if ((b[0] - a[0]) * (c[1] - a[1]) === (b[1] - a[1]) * (c[0] - a[0]))
    return fail("invalid:marker-triangle-area");
  return vertices;
}
