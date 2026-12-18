import { expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { svgRasterizerRuntimeAssetPaths } from "./rasterize-svg-runtime-assets";

test("raster runtime asset pins do not contain duplicate files", () => {
  const paths = svgRasterizerRuntimeAssetPaths();
  expect(new Set(paths).size).toBe(paths.length);
});

test("rasterizes a real Mermaid SVG in diagnostic mode", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mermaid-raster-diagnostic-"));
  const input = path.join(root, "input");
  const output = path.join(root, "output");
  try {
    fs.mkdirSync(input);
    fs.copyFileSync(
      "tests/fixtures/mermaid/representative/official-dark/01-flowchart.svg",
      path.join(input, "01-flowchart.svg"),
    );
    const result = Bun.spawnSync({
      cmd: [
        "bun",
        "run",
        "scripts/mermaid/rasterize-svg-dir.ts",
        "--input",
        input,
        "--output",
        output,
        "--theme",
        "dark",
        "--reference-mode",
        "legacyNormalized",
        "--reference-scope",
        "diagnostic",
      ],
      stdout: "pipe",
      stderr: "pipe",
    });
    expect(result.exitCode, result.stderr.toString()).toBe(0);
    expect(fs.statSync(path.join(output, "01-flowchart.png")).size).toBeGreaterThan(0);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
