import type { Element as XmlElement } from "@xmldom/xmldom";
import { type Point, type Box, type Rule, type ClassContract, type ClassReferenceIntegrity } from "./class-reference-types";
import { fail, classes, descendants, named, parent, point, world } from "./class-reference-geometry";
import { specified, computed, textAnchor } from "./class-reference-style";
import { pathPoints } from "./class-reference-paths";
import { outerBox, assertContent } from "./class-reference-nodes";
import { assertVisibleTree } from "./class-reference-visibility";
import { visibleStroke, assertTextVisible } from "./class-reference-paint";
import { hollowMarker } from "./class-reference-markers";

export function inspectNodes(
  root: XmlElement,
  css: Rule[],
  contract: ClassContract[],
  report: ClassReferenceIntegrity,
) {
  const nodes = descendants(root).filter((element) => classes(element).includes("node"));
  if (nodes.length !== 4) return fail(`invalid:node-count:${nodes.length}`);
  for (const expected of contract) {
    const found = nodes.filter((node) =>
      (node.getAttribute("id") ?? "").includes(`classId-${expected.name}-`),
    );
    if (found.length !== 1) return fail(`invalid:node-identity:${expected.name}`);
    const node = found[0] as XmlElement;
    assertVisibleTree(node, css);
    assertContent(node, "label-group", [expected.name]);
    assertContent(node, "members-group", expected.members);
    assertContent(node, "methods-group", expected.methods);
    const texts = named(node, "text");
    for (const text of texts) assertTextVisible(text, css);
    if (texts.length !== 1 + expected.members.length + expected.methods.length)
      return fail(`invalid:node-extra-text:${expected.name}`);
    const box = outerBox(node, css);
    const anchors = texts.map((text) => textAnchor(text, css));
    report.nodes.push({ name: expected.name, box, anchors });
    if (
      anchors.some(
        ([x, y]) =>
          !Number.isFinite(x) ||
          !Number.isFinite(y) ||
          x < box.left ||
          x > box.right ||
          y < box.top ||
          y > box.bottom,
      )
    )
      return fail(`invalid:text-anchor-outside:${expected.name}`);
  }
}

export function assertSeparation(nodes: ClassReferenceIntegrity["nodes"]) {
  for (let a = 0; a < nodes.length; a++)
    for (let b = a + 1; b < nodes.length; b++) {
      const x = nodes[a]?.box as Box,
        y = nodes[b]?.box as Box;
      if (
        Math.min(x.right, y.right) > Math.max(x.left, y.left) &&
        Math.min(x.bottom, y.bottom) > Math.max(x.top, y.top)
      )
        return fail(`invalid:node-overlap:${a}:${b}`);
    }
}

export function inspectEdges(
  root: XmlElement,
  css: Rule[],
  contract: ClassContract[],
  report: ClassReferenceIntegrity,
) {
  const parentBox = report.nodes[0]?.box as Box;
  const edges = named(root, "path").filter(
    (path) => path.getAttribute("data-edge") === "true" || classes(path).includes("relation"),
  );
  report.edges = edges.length;
  if (edges.length !== 3) return fail(`invalid:edge-count:${edges.length}`);
  const used = new Set<XmlElement>();
  for (let index = 1; index < contract.length; index++) {
    const name = contract[index]?.name ?? "";
    const child = report.nodes[index]?.box as Box;
    if (parentBox.bottom >= child.top) return fail(`invalid:parent-not-above:${name}`);
    const found = edges.filter((edge) =>
      (edge.getAttribute("data-id") ?? edge.getAttribute("id") ?? "").includes(
        `id_${contract[0]?.name}_${name}_`,
      ),
    );
    if (found.length !== 1 || used.has(found[0] as XmlElement))
      return fail(`invalid:edge-identity:${name}`);
    const edge = found[0] as XmlElement;
    used.add(edge);
    const { start, end, margin } = edgeGeometry(root, css, edge);
    assertEndpoints(start, end, margin, parentBox, child, name);
  }
}

function edgeGeometry(
  root: XmlElement,
  css: Rule[],
  edge: XmlElement,
): { start: Point; end: Point; margin: number } {
  assertVisibleTree(edge, css);
  for (let current: XmlElement | null = edge; current; current = parent(current))
    if (specified(current, "marker", css)) return fail("unsupported:marker-shorthand");
  if (!visibleStroke(edge, css)) return fail("invalid:edge-invisible-stroke");
  for (const property of ["marker-mid", "marker-end"])
    if (computed(edge, property, css, "none").trim().toLowerCase() !== "none")
      return fail("unsupported:edge-marker-direction");
  const markerId = computed(edge, "marker-start", css, "none")
    .trim()
    .match(/^url\(#([^()]+)\)$/)?.[1];
  const markers = named(root, "marker").filter((marker) => marker.getAttribute("id") === markerId);
  if (!markerId || markers.length !== 1) return fail("invalid:marker-reference");
  const margin =
    hollowMarker(markers[0] as XmlElement, css) * Math.max(world(edge)[0], world(edge)[1]);
  const points = pathPoints(edge.getAttribute("d") ?? "", true).map((p) => point(world(edge), p));
  const start = points[0] as Point,
    end = points[points.length - 1] as Point;
  if (!start || !end) return fail("invalid:edge-empty");
  return { start, end, margin };
}

function assertEndpoints(
  start: Point,
  end: Point,
  margin: number,
  parentBox: Box,
  child: Box,
  name: string,
) {
  const epsilon =
    Number.EPSILON *
    64 *
    Math.max(1, ...Object.values(child), ...start.map(Math.abs), ...end.map(Math.abs));
  if (
    start[0] < parentBox.left ||
    start[0] > parentBox.right ||
    start[1] < parentBox.bottom - epsilon ||
    start[1] - parentBox.bottom > margin ||
    end[0] < child.left ||
    end[0] > child.right ||
    Math.abs(end[1] - child.top) > epsilon
  )
    return fail(`invalid:edge-endpoint:${name}`);
}
