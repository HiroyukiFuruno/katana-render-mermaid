import { expect, test } from "bun:test";
import path from "node:path";
import { captureCodePins } from "./native-render-provenance-pins";
import { svgRasterizerRuntimeAssetPaths } from "./rasterize-svg-runtime-assets";

test("the SVG rasterizer and native comparison both bind all official renderer modules", () => {
  const pins = captureCodePins().map((record) => record.path);
  const assets = svgRasterizerRuntimeAssetPaths();
  const sources = Array.from(new Bun.Glob("{official-renderer,class-reference}*.ts")
    .scanSync({ cwd: import.meta.dir }))
    .filter((name) => /^(?:class-reference-[a-z-]+|official-renderer(?:-assets|-capture|-contracts|-lifecycle|-sources|-svg)?)\.ts$/.test(name));
  expect(sources).toContain("official-renderer.ts");
  expect(sources).toContain("class-reference-integrity.ts");
  for (const source of sources) {
    const file = path.join(import.meta.dir, source);
    expect(pins.filter((pin) => pin === file)).toHaveLength(1);
    expect(assets.filter((asset) => asset === file)).toHaveLength(1);
  }
});
