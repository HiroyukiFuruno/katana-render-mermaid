import type { JsonInput } from "./raster-json-input";
import type { RasterEndpoint, RasterProductionReceipt } from "./raster-production-types";
import { parseRow } from "./raster-production-row";
import {
  absolute, equal, inventory, list, parseRasterFileIdentity, record, role, sameRasterFileIdentity, text,
} from "./raster-production-values";

export function parseRasterProductionReceipt(bytes: Buffer): RasterProductionReceipt {
  const parsed: JsonInput = JSON.parse(bytes.toString("utf8"));
  const root = record(
    parsed,
    [
      "schema",
      "diagnosticOnly",
      "accepted",
      "producerSucceeded",
      "role",
      "attempt",
      "nonce",
      "inventory",
      "endpoints",
      "rows",
    ],
    "raster receipt",
  );
  if (
    root.schema !== "katana-mermaid-raster-production-v1" ||
    root.diagnosticOnly !== true ||
    root.accepted !== false ||
    root.producerSucceeded !== true
  ) {
    throw new Error("Unsupported or incomplete diagnostic raster receipt");
  }
  const endpoints = list(root.endpoints).map((value): RasterEndpoint => {
    const row = record(
      value,
      ["name", "kind", "version", "before", "end"],
      "producer/tool endpoint",
    );
    const kind = row.kind;
    if (
      kind !== "producer" &&
      kind !== "browser" &&
      kind !== "playwright" &&
      kind !== "lock" &&
      kind !== "runtime" &&
      kind !== "font" &&
      kind !== "config"
    ) {
      throw new Error("Invalid producer/tool kind");
    }
    const endpoint: RasterEndpoint = {
      name: text(row.name, "endpoint name"),
      kind,
      version: text(row.version, "tool version"),
      before: parseRasterFileIdentity(row.before),
      end: parseRasterFileIdentity(row.end),
    };
    if (!sameRasterFileIdentity(endpoint.before, endpoint.end))
      throw new Error("Producer/tool endpoint drift");
    return endpoint;
  });
  if (
    new Set(endpoints.map((row) => row.name)).size !== endpoints.length ||
    ["producer", "browser", "playwright", "lock", "runtime", "font", "config"].some(
      (kind) => !endpoints.some((row) => row.kind === kind),
    )
  ) {
    throw new Error("Incomplete or duplicate producer/tool endpoints");
  }
  const result: RasterProductionReceipt = {
    schema: "katana-mermaid-raster-production-v1",
    diagnosticOnly: true,
    accepted: false,
    producerSucceeded: true,
    role: role(root.role),
    attempt: absolute(root.attempt),
    nonce: text(root.nonce, "nonce"),
    inventory: inventory(root.inventory),
    endpoints,
    rows: list(root.rows).map(parseRow),
  };
  equal(
    result.rows.map((row) => row.slug),
    result.inventory,
    "Receipt exact fixture inventory mismatch",
  );
  return result;
}

// 生成者が観測した証跡を直列化するだけであり、信頼済み pin の取得は呼出元の責務。
export function createRasterProductionReceipt(receipt: RasterProductionReceipt): Buffer {
  const bytes = Buffer.from(`${JSON.stringify(receipt, null, 2)}\n`);
  parseRasterProductionReceipt(bytes);
  return bytes;
}
