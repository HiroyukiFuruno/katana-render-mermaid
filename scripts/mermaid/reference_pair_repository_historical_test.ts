import { expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { makeOnePixelPng } from "./mermaid_pair_test_support";
import { publishMermaidPair, sha256 } from "./mermaid-pair-manifest";
import { readHistoricalOfficialPair } from "./reference_pair_repository_historical";
import type { ReferencePairRepositoryState } from "./reference_pair_repository_types";

test("historical pair uses the pinned receipt, current JS and actual fixture", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "mermaid-historical-pair-"));
  try {
    const fixturesDir = path.join(directory, "fixtures");
    const officialDir = path.join(directory, "official");
    fs.mkdirSync(fixturesDir);
    fs.mkdirSync(officialDir);
    const markdown = Buffer.from("# Fixture\n\n```mermaid\nflowchart LR\nA-->B\n```\n");
    fs.writeFileSync(path.join(fixturesDir, "unit.md"), markdown);
    const mermaidJsSha256 = sha256(Buffer.from("mermaid"));
    const mermaidZenumlJsSha256 = sha256(Buffer.from("zenuml"));
    const provenance = {
      fixture: { markdownSha256: sha256(markdown) },
      rendererAssets: {
        mermaid: { sha256: mermaidJsSha256 },
        zenuml: { sha256: mermaidZenumlJsSha256 },
      },
    };
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    const pair = publishMermaidPair({
      directory: officialDir,
      slug: "unit",
      role: "official",
      sourceSvg: svg,
      renderedSvg: svg,
      png: makeOnePixelPng(),
      provenance: {
        path: "embedded:test",
        sha256: sha256(Buffer.from(JSON.stringify(provenance))),
        document: provenance,
      },
      config: {
        referenceMode: "strictVendorOriginal",
        referenceScope: "formal",
        sourceMarkdownSha256: sha256(markdown),
      },
      runtimeAssets: [],
    });
    const row = {
      slug: "unit",
      sourceSvgSha256: pair.sourceSvgSha256,
      renderedSvgSha256: pair.renderedSvgSha256,
      pngSha256: pair.pngSha256,
      publishedPngSha256: pair.pngSha256,
      configSha256: pair.configSha256,
      provenanceSha256: pair.provenance.sha256,
    };
    const state = {
      options: { fixturesDir, officialDir },
      rasterBinding: {
        isHistoricalOfficial: () => true,
        readObservedFile: (filePath: string) => fs.readFileSync(filePath),
        historicalOfficialRow: () => row,
        officialJsDigests: () => ({ mermaidJsSha256, mermaidZenumlJsSha256 }),
      },
    } as unknown as ReferencePairRepositoryState;
    expect(readHistoricalOfficialPair(state, "unit").pngSha256).toBe(row.pngSha256);
    fs.writeFileSync(path.join(fixturesDir, "unit.md"), "changed fixture");
    expect(() => readHistoricalOfficialPair(state, "unit")).toThrow("inputs differ");
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
