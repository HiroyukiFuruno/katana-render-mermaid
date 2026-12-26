import { expect, test } from "bun:test";
import { rasterCaptureFixture } from "./raster_binding_test_fixtures";
import type { RasterPairObservation, TrustedRasterInput } from "./raster-production-binding";
import {
  createRasterProductionReceipt,
  rasterSha256,
  verifyRasterProductionBinding,
} from "./raster-production-binding";
import { hash, sample, SVG, WHITE_PNG } from "./raster_production_test_support";

test("shared capture fixtures keep input-specific DOM hashes and independent nested state", () => {
  const first = rasterCaptureFixture(SVG, "capture DOM");
  const second = rasterCaptureFixture(Buffer.from("different SVG bytes"), "DOM");
  expect(first.domSha256Before).not.toBe(second.domSha256Before);
  expect(first.svg.inputSha256).not.toBe(second.svg.inputSha256);
  first.bounds.width = 2;
  expect(second.bounds.width).toBe(1);
});

for (const role of ["official", "candidate"] as const) {
  test(`accepts pinned ${role} synthetic receipt without promoting acceptance`, () => {
    const data = sample(role);
    const verified = verifyRasterProductionBinding(
      data.bytes,
      data.trusted,
      [data.pair],
      data.endpoints,
    );
    expect(verified.accepted).toBe(false);
    expect(verified.diagnosticOnly).toBe(true);
  });
}

test("rejects PNG and manifest SHA replacement against original trusted receipt", () => {
  const data = sample();
  const pair = {
    ...data.pair,
    png: WHITE_PNG,
    publishedPng: WHITE_PNG,
    manifest: { ...data.pair.manifest, pngSha256: rasterSha256(WHITE_PNG) },
  };
  expect(() =>
    verifyRasterProductionBinding(data.bytes, data.trusted, [pair], data.endpoints),
  ).toThrow("PNG differs from trusted raster output");
});

test("rejects PNG, manifest and sidecar together modified against external pin", () => {
  const data = sample();
  const changed = { ...structuredClone(data.receipt) };
  const row = changed.rows[0];
  if (!row) throw new Error("Missing test row");
  row.pngSha256 = rasterSha256(WHITE_PNG);
  row.publishedPngSha256 = row.pngSha256;
  const pair = {
    ...data.pair,
    png: WHITE_PNG,
    publishedPng: WHITE_PNG,
    manifest: { ...data.pair.manifest, pngSha256: row.pngSha256 },
  };
  expect(() =>
    verifyRasterProductionBinding(
      createRasterProductionReceipt(changed),
      data.trusted,
      [pair],
      data.endpoints,
    ),
  ).toThrow("Trusted raster receipt SHA mismatch");
});

test("rejects missing receipt and no externally supplied pin", () => {
  const data = sample();
  expect(() =>
    verifyRasterProductionBinding(Buffer.alloc(0), data.trusted, [data.pair], data.endpoints),
  ).toThrow("Trusted raster receipt SHA mismatch");
  expect(() =>
    verifyRasterProductionBinding(
      data.bytes,
      { ...data.trusted, receiptSha256: "" },
      [data.pair],
      data.endpoints,
    ),
  ).toThrow("Invalid digest");
});

for (const field of ["role", "attempt", "nonce"] as const) {
  test(`rejects different trusted ${field} and replay`, () => {
    const data = sample();
    const changed = {
      ...data.trusted,
      [field]: field === "role" ? "candidate" : "different",
    } as TrustedRasterInput;
    if (field === "attempt") changed.attempt = "/fresh/attempt-2";
    expect(() =>
      verifyRasterProductionBinding(data.bytes, changed, [data.pair], data.endpoints),
    ).toThrow("Raster role/attempt/nonce mismatch");
  });
}

for (const inventory of [
  [],
  ["class-ja-03", "class-ja-03"],
  ["other"],
  ["class-ja-03", "missing"],
]) {
  test(`rejects trusted inventory ${JSON.stringify(inventory)}`, () => {
    const data = sample();
    expect(() =>
      verifyRasterProductionBinding(
        data.bytes,
        { ...data.trusted, inventory },
        [data.pair],
        data.endpoints,
      ),
    ).toThrow();
  });
}

test("rejects missing or duplicate observed fixture inventory", () => {
  const data = sample();
  for (const pairs of [[], [data.pair, data.pair]]) {
    expect(() =>
      verifyRasterProductionBinding(data.bytes, data.trusted, pairs, data.endpoints),
    ).toThrow("Observed exact fixture inventory mismatch");
  }
});

for (const field of ["sourceSvg", "renderedSvg"] as const) {
  test(`rejects different physical ${field}`, () => {
    const data = sample();
    expect(() =>
      verifyRasterProductionBinding(
        data.bytes,
        data.trusted,
        [{ ...data.pair, [field]: Buffer.from("different SVG") }],
        data.endpoints,
      ),
    ).toThrow("SVG differs from trusted raster input");
  });
}

test("rejects published PNG differing from screenshot bytes", () => {
  const data = sample();
  expect(() =>
    verifyRasterProductionBinding(
      data.bytes,
      data.trusted,
      [{ ...data.pair, publishedPng: WHITE_PNG }],
      data.endpoints,
    ),
  ).toThrow("PNG differs from trusted raster output");
});

test("rejects config, dimensions, source provenance and capture state drift", () => {
  const data = sample();
  const changes: Partial<RasterPairObservation>[] = [
    { config: { theme: "default" } },
    { pngDimensions: { width: 2, height: 1 } },
    { canonicalSourceSha256: hash("other source") },
    { capture: { ...data.pair.capture, theme: "default" } },
  ];
  for (const change of changes)
    expect(() =>
      verifyRasterProductionBinding(
        data.bytes,
        data.trusted,
        [{ ...data.pair, ...change }],
        data.endpoints,
      ),
    ).toThrow();
});

for (const name of ["producer", "browser", "runtime"] as const) {
  test(`rejects ${name} physical tool identity drift`, () => {
    const data = sample();
    const endpoints = structuredClone(data.endpoints);
    const endpoint = endpoints.find((row) => row.name === name);
    if (!endpoint) throw new Error("Missing test endpoint");
    endpoint.end.sha256 = hash("different physical file");
    expect(() =>
      verifyRasterProductionBinding(data.bytes, data.trusted, [data.pair], endpoints),
    ).toThrow("Observed producer/tool endpoints mismatch");
  });
}
