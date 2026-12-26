import { expect, test } from "bun:test";
import {
  createRasterProductionReceipt,
  parseRasterProductionReceipt,
  rasterSha256,
  verifyRasterProductionBinding,
} from "./raster-production-binding";
import { sample } from "./raster_production_test_support";

test("preserves exact large device and inode identities through receipt parsing", () => {
  const data = sample();
  const changed = structuredClone(data.receipt);
  const endpoint = changed.endpoints[0];
  if (endpoint === undefined) throw new Error("Missing test endpoint");
  endpoint.before.dev = "9007199254740992";
  endpoint.before.ino = "9007199254740993";
  endpoint.end = { ...endpoint.before };
  const parsed = parseRasterProductionReceipt(createRasterProductionReceipt(changed));
  expect(parsed.endpoints[0]?.before.dev).toBe("9007199254740992");
  expect(parsed.endpoints[0]?.before.ino).toBe("9007199254740993");
});

test("rejects adjacent large inode drift instead of rounding it away", () => {
  const data = sample();
  const changed = structuredClone(data.receipt);
  const endpoint = changed.endpoints[0];
  if (endpoint === undefined) throw new Error("Missing test endpoint");
  endpoint.before.dev = "9007199254740992";
  endpoint.before.ino = "9007199254740993";
  endpoint.end = { ...endpoint.before, ino: "9007199254740994" };
  expect(() => createRasterProductionReceipt(changed)).toThrow("Producer/tool endpoint drift");
});

test("rejects unsafe numeric and noncanonical identity encodings", () => {
  for (const value of [Number.MAX_SAFE_INTEGER + 1, "01", "1e3", "1.0", "0"]) {
    const data = sample();
    const changed = structuredClone(data.receipt);
    const endpoint = changed.endpoints[0];
    if (endpoint === undefined) throw new Error("Missing test endpoint");
    endpoint.before.ino = value;
    endpoint.end = { ...endpoint.before };
    expect(() => createRasterProductionReceipt(changed)).toThrow();
  }
});

test("rejects unsafe observed endpoint identities even when their rounded text matches", () => {
  const data = sample();
  const changed = structuredClone(data.receipt);
  const receiptEndpoint = changed.endpoints[0];
  if (receiptEndpoint === undefined) throw new Error("Missing test endpoint");
  receiptEndpoint.before.dev = "9007199254740992";
  receiptEndpoint.before.ino = "9007199254740993";
  receiptEndpoint.end = { ...receiptEndpoint.before };
  const observed = structuredClone(data.endpoints);
  const observedEndpoint = observed[0];
  if (observedEndpoint === undefined) throw new Error("Missing observed endpoint");
  observedEndpoint.before.dev = 9007199254740992;
  // legacy numeric identityの丸めを再現し、隣接する正確なinodeとの差を拒否する。
  observedEndpoint.before.ino = Number(9007199254740993n);
  observedEndpoint.end = { ...observedEndpoint.before };
  const bytes = createRasterProductionReceipt(changed);
  expect(() =>
    verifyRasterProductionBinding(
      bytes,
      { ...data.trusted, receiptSha256: rasterSha256(bytes) },
      [data.pair],
      observed,
    ),
  ).toThrow("Invalid identity integer");
});
