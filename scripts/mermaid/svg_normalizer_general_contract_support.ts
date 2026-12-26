import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { MermaidRuntimeScripts } from "./official-renderer-i18n";

const NORMALIZER_SOURCES = MermaidRuntimeScripts.paths().map((filePath) =>
  readFileSync(filePath, "utf8"),
);

export type Normalizer = (
  functionName: string,
  svg: string,
  source?: string,
) => string | null;

export function requireStringResult(value: string | null | undefined): string {
  if (typeof value !== "string") {
    throw new TypeError("Expected a string result from the isolated runtime");
  }
  return value;
}

function requireStringOrNullResult(value: string | null | undefined): string | null {
  if (value === null) return null;
  if (typeof value !== "string") {
    throw new TypeError("Expected a string or null result from the isolated runtime");
  }
  return value;
}

export function createNormalizer(): Normalizer {
  const context = createContext({});
  for (const source of NORMALIZER_SOURCES) runInContext(source, context);

  return (functionName, svg, source) => {
    context.svgInput = svg;
    context.requestInput = source === undefined ? undefined : { source };
    const args = source === undefined ? "svgInput" : "svgInput, requestInput";
    return requireStringOrNullResult(runInContext(`${functionName}(${args})`, context));
  };
}

export const C4_TYPES = [
  "C4Context",
  "C4Container",
  "C4Component",
  "C4Dynamic",
  "C4Deployment",
];
export const OTHER_TYPES = [
  "flowchart",
  "classDiagram",
  "er",
  "stateDiagram",
  "requirement",
  "journey",
  "pie",
  "venn",
  "architecture",
  "radar",
  "gitGraph",
  "kanban",
  "sankey",
  "mindmap",
  "block",
  "timeline",
];

export function svgWithFontSize(fontSize: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="413" height="287" viewBox="-17 23 413 287" aria-roledescription="c4"><text x="137" y="241" style="font-size: ${fontSize};">Natural independent observer</text><rect x="9" y="17" width="31" height="43"/></svg>`;
}

export function htmlParserResult(
  expression: string,
  input: string,
  diagramType = "block",
): string {
  const context = createContext({ document: {}, input, __katanaMermaidDiagramType: diagramType });
  for (const name of ["browser_globals.js", "dom_node.js", "dom_html.js"]) {
    const source = readFileSync(
      new URL(`../../src/markdown/mermaid_renderer/js_runtime/${name}`, import.meta.url),
      "utf8",
    );
    runInContext(source, context);
  }
  return requireStringResult(runInContext(expression, context));
}

export const DRAWIO_SERIALIZATION_CASES = [
  [
    "innerHTML",
    "zw&amp;ouml;lf &amp;mdash; &amp;Zeta;&amp;alpha;",
    "zw&ouml;lf &mdash; &Zeta;&alpha;",
    "zw&amp;ouml;lf &amp;mdash; &amp;Zeta;&amp;alpha;",
  ],
  ["innerHTML", "zw&ouml;lf &mdash; &Zeta;&alpha;", "zwölf — Ζα", "zwölf — Ζα"],
  [
    "textContent",
    "zw&ouml;lf &mdash; &Zeta;&alpha;",
    "zw&ouml;lf &mdash; &Zeta;&alpha;",
    "zw&amp;ouml;lf &amp;mdash; &amp;Zeta;&amp;alpha;",
  ],
] as const;

export function serializationResult(expression: string, input: string): string {
  const context = createContext({ input });
  for (const name of [
    "browser_globals.js",
    "dom_node.js",
    "dom_html.js",
    "dom_node_html.js",
    "svg_transform_bounds.js",
    "dom_layout.js",
    "dom_layout_prototype.js",
    "dom_document.js",
  ]) {
    const source = readFileSync(
      new URL(`../../src/markdown/mermaid_renderer/js_runtime/${name}`, import.meta.url),
      "utf8",
    );
    runInContext(source, context);
  }
  return requireStringResult(runInContext(expression, context));
}
