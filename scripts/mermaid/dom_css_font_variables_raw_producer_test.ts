import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

const RUNTIME_BUNDLE = new URL(
  "../../src/markdown/diagram_runtime/generated/mermaid-runtime.min.js",
  import.meta.url,
);

function runtimeContext() {
  const context = createContext({});
  runInContext(readFileSync(RUNTIME_BUNDLE, "utf8"), context);
  return context;
}

test("Mermaid rendering inherits font families from the raw producer body environment", async () => {
  const context = runtimeContext();
  runInContext(
    `
      const bodyFont = document.createElement("span");
      document.body.appendChild(bodyFont);
      const invalid = document.createElement("span");
      invalid.style.setProperty("font-family", '"trebuchet ms", verdana, arial, sans-serif;');
      document.body.appendChild(invalid);
      const empty = document.createElement("span");
      document.body.appendChild(empty);
      const inherited = document.createElement("span");
      inherited.style.fontFamily = "inherit";
      document.body.appendChild(inherited);
      const unset = document.createElement("span");
      unset.style.fontFamily = "unset";
      document.body.appendChild(unset);
      const explicit = document.createElement("span");
      explicit.style.fontFamily = '"trebuchet ms", verdana, arial, sans-serif';
      document.body.appendChild(explicit);
      const initial = document.createElement("span");
      initial.style.fontFamily = "initial";
      document.body.appendChild(initial);
      globalThis.__fontFamiliesAtInitialize = null;
      globalThis.mermaid = {
        initialize() {
          globalThis.__fontFamiliesAtInitialize = [bodyFont, invalid, empty, inherited, unset, explicit, initial]
            .map((node) => getComputedStyle(node).fontFamily);
        },
        async render() {
          throw new Error("stop after observing host fonts");
        },
      };
    `,
    context,
  );

  let renderError = "";
  try {
    await (runInContext(
      `katanaRunMermaidRuntime({
        source: "graph TD; A-->B", diagramType: "flowchart", svgId: "font-inheritance",
        theme: "dark", background: "#000", fill: "#111", text: "#fff",
        stroke: "#fff", arrow: "#fff",
      })`,
      context,
    ) as Promise<unknown>);
  } catch (error) {
    renderError = String(error);
  }

  expect(renderError).toContain("stop after observing host fonts");
  const actual = JSON.parse(
    runInContext("JSON.stringify(globalThis.__fontFamiliesAtInitialize)", context) as string,
  ) as string[];
  const bodyFamily = '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  expect(actual).toEqual([
    bodyFamily,
    bodyFamily,
    bodyFamily,
    bodyFamily,
    bodyFamily,
    '"trebuchet ms", verdana, arial, sans-serif',
    "trebuchet ms, verdana, arial, sans-serif",
  ]);
});
