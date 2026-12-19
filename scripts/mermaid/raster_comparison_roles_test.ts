import { expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { physicalFileIdentity } from "./raster-comparison-file";
import {
  readHistoricalOfficialRole,
  readRole,
  type RoleReadContext,
} from "./raster-comparison-roles";
import {
  createRasterProductionReceipt,
  rasterSha256,
  type RasterEndpoint,
  type RasterFileIdentity,
} from "./raster-production-binding";

const hash = (value: string) => rasterSha256(Buffer.from(value));

function fixture() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "raster-role-reader-"));
  const identity = (kind: string): RasterFileIdentity => {
    const filePath = path.join(directory, kind);
    fs.writeFileSync(filePath, `endpoint:${kind}`);
    return physicalFileIdentity(filePath);
  };
  const endpoints: RasterEndpoint[] = (
    ["producer", "browser", "playwright", "lock", "runtime", "font", "config"] as const
  ).map((kind) => {
    const value = identity(kind);
    return { name: kind, kind, version: "historical-test", before: value, end: value };
  });
  const browser = endpoints.find((endpoint) => endpoint.kind === "browser");
  if (browser === undefined) throw new Error("browser endpoint missing");
  const capture = {
    domSha256Before: hash("dom"),
    domSha256After: hash("dom"),
    svg: {
      policy: "browser-domparser-html-svg-outerhtml-v1" as const,
      inputSha256: hash("svg"),
      expectedDomSha256: hash("dom"),
      assignedDomSha256: hash("dom"),
      beforeDomSha256: hash("dom"),
      endDomSha256: hash("dom"),
    },
    bounds: { x: 0, y: 0, width: 10, height: 10 },
    viewport: { width: 10, height: 10 },
    deviceScaleFactor: 1,
    theme: "dark",
    resized: false,
    fontsReady: true as const,
    imagesDecoded: true as const,
  };
  const row = {
    slug: "fixture",
    sourceSvgSha256: hash("svg"),
    renderedSvgSha256: hash("svg"),
    loadedSvgSha256: hash("svg"),
    rawSvgSha256: hash("raw"),
    stageSvgSha256: hash("svg"),
    canonicalSourceSha256: hash("canonical"),
    provenanceSha256: hash("provenance"),
    pngSha256: hash("png"),
    publishedPngSha256: hash("png"),
    png: { width: 10, height: 10 },
    configSha256: hash("config"),
    capture,
  };
  const receipt = createRasterProductionReceipt({
    schema: "katana-mermaid-raster-production-v1",
    diagnosticOnly: true,
    accepted: false,
    producerSucceeded: true,
    role: "official",
    attempt: path.join(directory, "attempt"),
    nonce: "historical-nonce",
    inventory: ["fixture"],
    endpoints,
    rows: [row],
  });
  const receiptPath = path.join(directory, "receipt.json");
  fs.writeFileSync(receiptPath, receipt);
  const value = {
    receiptPath,
    receiptSha256: rasterSha256(receipt),
    attempt: path.join(directory, "attempt"),
    nonce: "historical-nonce",
    inventory: ["fixture"],
    observedEndpoints: endpoints,
    observedCaptures: [{ slug: "fixture", loadedSvgSha256: row.loadedSvgSha256, capture }],
    observedPairManifests: [{ slug: "fixture", sha256: hash("manifest") }],
    browserProcess: {
      pid: 20,
      startIdentity: "browser-start",
      producerPid: 10,
      producerStartIdentity: "producer-start",
      parentChain: [{ pid: 10, startIdentity: "producer-start" }],
      executable: browser.end,
      argv: [browser.end.path, "--historical"],
      version: browser.version,
      beforeEndEqual: true,
      producerExitCode: 0,
      reaped: true,
      groupGone: true,
    },
  };
  const context: RoleReadContext = { readObservedFile: (filePath) => fs.readFileSync(filePath) };
  return { directory, receiptPath, receipt, value, context, browser };
}

test("historical official reader accepts changed old endpoints without opening them", () => {
  const f = fixture();
  try {
    fs.writeFileSync(f.browser.end.path, "changed after capture");
    expect(() => readHistoricalOfficialRole(f.context, "official", f.value, ["fixture"])).not.toThrow();
    expect(() => readRole(f.context, "official", f.value, ["fixture"])).toThrow(
      "Raster physical endpoint differs",
    );
  } finally {
    fs.rmSync(f.directory, { recursive: true, force: true });
  }
});

test("historical reader is official-only and keeps the external receipt pin", () => {
  const f = fixture();
  try {
    expect(() => readHistoricalOfficialRole(f.context, "candidate", f.value, ["fixture"])).toThrow(
      "must be official",
    );
    const changed = { ...f.value, receiptSha256: hash("mutated receipt") };
    expect(() => readHistoricalOfficialRole(f.context, "official", changed, ["fixture"])).toThrow(
      "receipt SHA mismatch",
    );
  } finally {
    fs.rmSync(f.directory, { recursive: true, force: true });
  }
});

test("historical reader still validates internal browser evidence", () => {
  const f = fixture();
  try {
    const changed = { ...f.value, browserProcess: { ...f.value.browserProcess, version: "wrong" } };
    expect(() => readHistoricalOfficialRole(f.context, "official", changed, ["fixture"])).toThrow(
      "trusted browser process evidence",
    );
  } finally {
    fs.rmSync(f.directory, { recursive: true, force: true });
  }
});

test("historical reader rejects drift recorded during original capture", () => {
  const f = fixture();
  try {
    const receipt = JSON.parse(f.receipt.toString("utf8"));
    receipt.endpoints[0].end.sha256 = hash("changed during capture");
    const bytes = Buffer.from(JSON.stringify(receipt));
    fs.writeFileSync(f.receiptPath, bytes);
    const value = {
      ...f.value,
      receiptSha256: rasterSha256(bytes),
      observedEndpoints: receipt.endpoints,
    };
    expect(() => readHistoricalOfficialRole(f.context, "official", value, ["fixture"])).toThrow(
      "Producer/tool endpoint drift",
    );
  } finally {
    fs.rmSync(f.directory, { recursive: true, force: true });
  }
});
