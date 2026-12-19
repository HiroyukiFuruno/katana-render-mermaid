import { expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pinHistoricalPairFiles } from "./historical-official-preflight";
import { rasterSha256, type RasterBindingRow } from "./raster-production-binding";

test("preflight rejects missing, changed and unsafe historical image files", () => {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "historical-pins-"));
  try {
    const svg = Buffer.from("original svg");
    const png = Buffer.from("original png");
    fs.writeFileSync(path.join(root, "unit.svg"), svg);
    fs.writeFileSync(path.join(root, "unit.rendered.svg"), svg);
    fs.writeFileSync(path.join(root, "unit.png"), png);
    const row = {
      slug: "unit",
      sourceSvgSha256: rasterSha256(svg),
      renderedSvgSha256: rasterSha256(svg),
      pngSha256: rasterSha256(png),
    } as RasterBindingRow;
    expect(() => pinHistoricalPairFiles(root, row, new Map())).not.toThrow();
    fs.writeFileSync(path.join(root, "unit.png"), "changed");
    expect(() => pinHistoricalPairFiles(root, row, new Map())).toThrow("image differs");
    fs.unlinkSync(path.join(root, "unit.png"));
    expect(() => pinHistoricalPairFiles(root, row, new Map())).toThrow();
    expect(() => pinHistoricalPairFiles(root, { ...row, slug: "../unsafe" }, new Map())).toThrow(
      "Unsafe historical",
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
