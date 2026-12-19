import { expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import {
  parseRasterComparisonConfigCli,
  RasterComparisonBinding,
  writeRasterComparisonConfig,
} from "./raster-comparison-binding";
import { rasterSha256 } from "./raster-production-binding";
import {
  historicalBuilderCliArgs,
  historicalBuilderFixture,
} from "./historical-raster-builder-fixture";

test("historical official v2 writer, CLI, row map, and JS pins", () => {
  const prepared = historicalBuilderFixture();
  try {
    const mermaidJs = path.join(prepared.directory, "mermaid.js");
    const zenumlJs = path.join(prepared.directory, "zenuml.js");
    fs.writeFileSync(mermaidJs, "synthetic mermaid asset");
    fs.writeFileSync(zenumlJs, "synthetic zenuml asset");
    const input = {
      ...prepared.input,
      historicalOfficial: { mermaidJs, mermaidZenumlJs: zenumlJs },
    };
    const result = writeRasterComparisonConfig(input);
    const binding = RasterComparisonBinding.read(result.path, result.sha256, [
      "unit",
    ]);
    expect(binding.isHistoricalOfficial()).toBe(true);
    expect(binding.historicalOfficialRow("unit").slug).toBe("unit");
    expect(binding.officialJsDigests()).toEqual({
      mermaidJsSha256: rasterSha256(Buffer.from("synthetic mermaid asset")),
      mermaidZenumlJsSha256: rasterSha256(
        Buffer.from("synthetic zenuml asset"),
      ),
    });
    const cliInput = {
      ...input,
      configPath: path.join(prepared.directory, "historical-cli.json"),
    };
    const cliResult = parseRasterComparisonConfigCli([
      ...historicalBuilderCliArgs(cliInput),
      "--historical-official",
      "--historical-official-mermaid-js",
      mermaidJs,
      "--historical-official-mermaid-zenuml-js",
      zenumlJs,
    ]);
    expect(
      RasterComparisonBinding.read(cliResult.path, cliResult.sha256, [
        "unit",
      ]).isHistoricalOfficial(),
    ).toBe(true);
    fs.writeFileSync(mermaidJs, "changed asset");
    expect(() =>
      RasterComparisonBinding.read(result.path, result.sha256, ["unit"]),
    ).toThrow();
  } finally {
    prepared.cleanup();
  }
});
