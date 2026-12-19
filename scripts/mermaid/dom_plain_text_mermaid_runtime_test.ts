import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

const RUNTIME_DIRECTORY = new URL(
  "../../src/markdown/mermaid_renderer/js_runtime/",
  import.meta.url,
);

function nativeRuntimeGate(source: string | null, drawio: boolean): boolean {
  const context = createContext({ KatanaNode: class {}, sourceInput: source });
  for (const name of ["mermaid_diagram_type.js", "dom_text_measure.js"]) {
    runInContext(readFileSync(new URL(name, RUNTIME_DIRECTORY), "utf8"), context);
  }
  if (source !== null) {
    runInContext(
      "globalThis.__katanaMermaidDiagramType = katanaMermaidDiagramType(sourceInput)",
      context,
    );
  }
  if (drawio) {
    runInContext("globalThis.__katanaDrawioRequest = { source: '<mxfile/>' }", context);
  }
  return runInContext("katanaMermaidNativeAdvanceRuntime()", context) as boolean;
}

test("native SVG advance follows existing Mermaid type and excludes Drawio and ZenUML requests", () => {
  expect(nativeRuntimeGate(null, false)).toBeFalse();
  expect(nativeRuntimeGate("flowchart LR\n a-->b", false)).toBeTrue();
  expect(nativeRuntimeGate("classDiagram\n class A", false)).toBeTrue();
  expect(nativeRuntimeGate("C4Dynamic\n title Scope", false)).toBeTrue();
  expect(nativeRuntimeGate("zenuml\n A->B", false)).toBeFalse();
  expect(nativeRuntimeGate(null, true)).toBeFalse();
  expect(nativeRuntimeGate("flowchart LR\n a-->b", true)).toBeFalse();
});

const MIXED_C4_RUN_SCRIPT = `(() => {
  const ns = "http://www.w3.org/2000/svg";
  const group = document.createElementNS(ns, "g");
  group.style.setProperty("font-weight", "bold");
  const outer = document.createElementNS(ns, "tspan");
  outer.style.setProperty("font-family", "Open Sans, sans-serif");
  outer.style.setProperty("font-size", "14px");
  for (const [weight, text] of [["normal", "Banking System"], ["bold", " F Queue"]]) {
    const inner = document.createElementNS(ns, "tspan");
    inner.setAttribute("font-weight", weight);
    inner.textContent = text;
    outer.appendChild(inner);
  }
  group.appendChild(outer);
  const normal = document.createElementNS(ns, "tspan");
  normal.style.setProperty("font-family", "Open Sans, sans-serif");
  normal.style.setProperty("font-size", "14px");
  normal.setAttribute("font-weight", "normal");
  normal.textContent = "Banking System F Queue";
  return {
    mixed: outer.getComputedTextLength(),
    sum: outer.children[0].getComputedTextLength() + outer.children[1].getComputedTextLength(),
    flattenedNormal: normal.getComputedTextLength(),
    nativeInstalled: typeof globalThis.__katanaMeasureText === "function",
  };
})()`;

function mixedC4RunWidths() {
  const context = createContext({ sourceInput: "C4Dynamic\n title Mixed runs" });
  runInContext(
    readFileSync(new URL("mermaid_diagram_type.js", RUNTIME_DIRECTORY), "utf8"),
    context,
  );
  runInContext(
    "globalThis.__katanaMermaidDiagramType = katanaMermaidDiagramType(sourceInput)",
    context,
  );
  const bundle = new URL(
    "../../src/markdown/diagram_runtime/generated/mermaid-runtime.min.js",
    import.meta.url,
  );
  runInContext(readFileSync(bundle, "utf8"), context);
  return runInContext(MIXED_C4_RUN_SCRIPT, context) as {
    mixed: number;
    sum: number;
    flattenedNormal: number;
    nativeInstalled: boolean;
  };
}

test("C4 nested tspan respects nearest normal and bold runs through public DOM measurement", () => {
  const widths = mixedC4RunWidths();
  expect(widths.nativeInstalled).toBeFalse();
  expect(widths.mixed).toBeCloseTo(widths.sum, 10);
  expect(widths.mixed).toBeGreaterThan(widths.flattenedNormal);
});
