import { expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  verifyHistoricalOfficialManifest,
  verifyHistoricalOfficialReuseInputs,
} from "./historical-official-reuse";
import { parsePairManifest } from "./mermaid-pair-json";
import { publishMermaidPair, sha256 } from "./mermaid-pair-manifest";
import { makeOnePixelPng } from "./mermaid_pair_test_support";

function fixture(zenuml = false) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "historical-official-"));
  const slug = "fixture";
  const oldGeneratorPath = path.join(directory, "generator.js");
  fs.writeFileSync(oldGeneratorPath, "old generator");
  const fixtureSha256 = sha256(Buffer.from("fixture input"));
  const mermaidJsSha256 = sha256(Buffer.from("official JavaScript"));
  const mermaidZenumlJsSha256 = sha256(Buffer.from("official ZenUML JavaScript"));
  const provenance = {
    fixture: { markdownSha256: fixtureSha256, fenceLanguage: zenuml ? "zenuml" : "mermaid" },
    rendererAssets: {
      mermaid: { sha256: mermaidJsSha256 },
      zenuml: { sha256: mermaidZenumlJsSha256 },
    },
  };
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  const pair = publishMermaidPair({
    directory,
    slug,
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
      sourceMarkdownSha256: fixtureSha256,
    },
    runtimeAssets: [{ path: oldGeneratorPath, sha256: sha256(Buffer.from("old generator")) }],
  });
  const trustedRow = {
    slug,
    sourceSvgSha256: pair.sourceSvgSha256,
    renderedSvgSha256: pair.renderedSvgSha256,
    pngSha256: pair.pngSha256,
    publishedPngSha256: pair.pngSha256,
    configSha256: pair.configSha256,
    provenanceSha256: pair.provenance.sha256,
  };
  return {
    directory,
    slug,
    fixtureSha256,
    mermaidJsSha256,
    mermaidZenumlJsSha256,
    oldGeneratorPath,
    trustedRow,
  };
}

test("reuses an independently pinned official pair for the same JS and fixture", () => {
  const input = fixture();
  try {
    expect(verifyHistoricalOfficialReuseInputs(input).pngSha256).toBe(input.trustedRow.pngSha256);
    expect(() =>
      verifyHistoricalOfficialReuseInputs({ ...input, fixtureSha256: sha256(Buffer.from("changed")) }),
    ).toThrow("inputs differ");
    expect(() =>
      verifyHistoricalOfficialReuseInputs({ ...input, mermaidJsSha256: sha256(Buffer.from("changed")) }),
    ).toThrow("inputs differ");
  } finally {
    fs.rmSync(input.directory, { recursive: true, force: true });
  }
});

test("old generator files do not invalidate an independently pinned finished image", () => {
  const input = fixture();
  try {
    fs.writeFileSync(input.oldGeneratorPath, "new generator");
    expect(() => verifyHistoricalOfficialReuseInputs(input)).not.toThrow();
  } finally {
    fs.rmSync(input.directory, { recursive: true, force: true });
  }
});

test("reuse requires the registered ZenUML JavaScript for every fixture", () => {
  const input = fixture();
  try {
    expect(() => verifyHistoricalOfficialReuseInputs(input)).not.toThrow();
    expect(() =>
      verifyHistoricalOfficialReuseInputs({
        ...input,
        mermaidZenumlJsSha256: sha256(Buffer.from("changed")),
      }),
    ).toThrow("inputs differ");
  } finally {
    fs.rmSync(input.directory, { recursive: true, force: true });
  }
});

test("rejects changed evidence and image bytes", () => {
  const input = fixture();
  try {
    for (const field of [
      "sourceSvgSha256",
      "renderedSvgSha256",
      "pngSha256",
      "publishedPngSha256",
      "configSha256",
      "provenanceSha256",
    ] as const) {
      expect(() =>
        verifyHistoricalOfficialReuseInputs({
          ...input,
          trustedRow: { ...input.trustedRow, [field]: sha256(Buffer.from("other")) },
        }),
      ).toThrow("trusted receipt");
    }
    fs.writeFileSync(path.join(input.directory, `${input.slug}.png`), "corrupted");
    expect(() => verifyHistoricalOfficialReuseInputs(input)).toThrow();
  } finally {
    fs.rmSync(input.directory, { recursive: true, force: true });
  }
});

test("fast preflight validates pinned inputs without accepting a missing image", () => {
  const input = fixture();
  try {
    const file = path.join(input.directory, `${input.slug}.pair.json`);
    const pair = parsePairManifest(fs.readFileSync(file, "utf8"));
    fs.unlinkSync(path.join(input.directory, `${input.slug}.png`));
    expect(() => verifyHistoricalOfficialManifest(input, pair)).not.toThrow();
    expect(() => verifyHistoricalOfficialReuseInputs(input)).toThrow();
    const changed = { ...pair, provenance: { ...pair.provenance, document: {} } };
    expect(() => verifyHistoricalOfficialManifest(input, changed)).toThrow("trusted receipt");
  } finally {
    fs.rmSync(input.directory, { recursive: true, force: true });
  }
});
