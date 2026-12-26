import { expect, test } from "bun:test";
import type { JsonFields, JsonObject } from "./raster-json-input";
import type { RasterProductionReceipt } from "./raster-production-binding";
import {
  createRasterProductionReceipt,
  rasterSha256,
  verifyRasterProductionBinding,
} from "./raster-production-binding";
import { hash, sample } from "./raster_production_test_support";

test("rejects incomplete browser identity, DOM endpoint drift and malformed schema even with supplied hash", () => {
  const data = sample();
  for (const mutation of [
    (receipt: JsonObject) => {
      receipt.schema = "legacy";
    },
    (receipt: JsonObject) => {
      receipt.accepted = true;
    },
    (receipt: JsonObject) => {
      receipt.sidecarAutoAccept = true;
    },
  ]) {
    const receipt: JsonObject = JSON.parse(data.bytes.toString());
    mutation(receipt);
    const bytes = Buffer.from(JSON.stringify(receipt));
    expect(() =>
      verifyRasterProductionBinding(
        bytes,
        { ...data.trusted, receiptSha256: rasterSha256(bytes) },
        [data.pair],
        data.endpoints,
      ),
    ).toThrow();
  }
  const incomplete = { ...structuredClone(data.receipt) };
  incomplete.endpoints = incomplete.endpoints.filter((row) => row.kind !== "browser");
  expect(() => createRasterProductionReceipt(incomplete)).toThrow(
    "Incomplete or duplicate producer/tool endpoints",
  );
  const changed = { ...structuredClone(data.receipt) };
  const row = changed.rows[0];
  if (!row) throw new Error("Missing test row");
  row.capture.domSha256After = hash("different DOM");
  expect(() => createRasterProductionReceipt(changed)).toThrow("Capture DOM endpoint drift");
});

test("mandatory expected-input to actual SVG DOM chain rejects each independent mutation", () => {
  for (const field of [
    "inputSha256",
    "expectedDomSha256",
    "assignedDomSha256",
    "beforeDomSha256",
    "endDomSha256",
  ] as const) {
    const data = sample(),
      changed = { ...structuredClone(data.receipt) };
    const changedRow = changed.rows[0];
    if (changedRow === undefined) throw new Error("Missing test row");
    changedRow.capture.svg[field] = hash("wrong DOM or raw input");
    expect(() => createRasterProductionReceipt(changed)).toThrow();
  }
  const data = sample();
  const firstRow = data.receipt.rows[0];
  if (firstRow === undefined) throw new Error("Missing test row");
  const oldSchema: JsonObject = { ...structuredClone(firstRow.capture) };
  delete oldSchema.svg;
  const changed: JsonFields<RasterProductionReceipt> = { ...structuredClone(data.receipt) };
  changed.rows = [{ ...firstRow, capture: oldSchema }];
  expect(() =>
    verifyRasterProductionBinding(
      Buffer.from(JSON.stringify(changed)),
      { ...data.trusted, receiptSha256: hash(JSON.stringify(changed)) },
      [data.pair],
      data.endpoints,
    ),
  ).toThrow();
});
