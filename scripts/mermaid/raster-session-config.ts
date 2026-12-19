import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { physicalFileIdentity } from "./raster-comparison-file";
import type { JsonInput, JsonObject } from "./raster-json-input";
import { rasterSha256, type RasterEndpoint } from "./raster-production-binding";
import type { RasterProductionSessionOptions } from "./raster-production-session";

export function readPinnedRasterSessionConfig(configPath: string, expectedSha256: string) {
  const identity = physicalFileIdentity(configPath), bytes = fs.readFileSync(configPath);
  if (
    !/^[a-f0-9]{64}$/.test(expectedSha256) ||
    rasterSha256(bytes) !== expectedSha256 ||
    identity.sha256 !== expectedSha256
  )
    throw new Error("Externally pinned raster producer config SHA differs");
  const options = parseRasterSessionConfig(JSON.parse(bytes.toString("utf8")) as JsonInput);
  validateRasterSessionMetadata(options);
  const output = fs.realpathSync(options.outputDir), config = fs.realpathSync(configPath);
  const relative = path.relative(output, config);
  if (relative === "" || (relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)))
    throw new Error("Raster producer config must be outside producer output");
  return { options, bytes };
}

export function parseRasterSessionConfig(value: JsonInput): RasterProductionSessionOptions {
  const root = sessionObject(value, ["schema", "diagnosticOnly", "accepted", "role", "attempt", "nonce", "inventory", "outputDir", "observerPython", "endpoints"]);
  if (
    root.schema !== "katana-mermaid-raster-producer-input-v1" ||
    root.diagnosticOnly !== true ||
    root.accepted !== false ||
    (root.role !== "official" && root.role !== "candidate") ||
    !Array.isArray(root.inventory) ||
    !Array.isArray(root.endpoints)
  )
    throw new Error("Invalid externally pinned raster producer config");
  return {
    role: root.role,
    attempt: sessionAbsolute(root.attempt),
    nonce: sessionText(root.nonce),
    inventory: root.inventory.map(sessionText),
    outputDir: sessionAbsolute(root.outputDir),
    observerPython: sessionAbsolute(root.observerPython),
    endpoints: parseRasterSessionEndpoints(root.endpoints),
  };
}

export function validateRasterSessionMetadata(options: RasterProductionSessionOptions): void {
  for (const directory of [options.attempt, options.outputDir]) {
    if (!path.isAbsolute(directory) || path.resolve(directory) !== directory)
      throw new Error("Absolute fresh raster attempt/output required");
  }
  if (
    !options.nonce ||
    options.inventory.length === 0 ||
    new Set(options.inventory).size !== options.inventory.length ||
    !isDeepStrictEqual(options.inventory, [...options.inventory].sort())
  )
    throw new Error("Fresh nonce and ordered exact inventory required");
  if (
    new Set(options.endpoints.map((row) => row.name)).size !== options.endpoints.length ||
    ["producer", "playwright", "lock", "runtime", "font", "config"].some(
      (kind) => !options.endpoints.some((row) => row.kind === kind),
    )
  )
    throw new Error("Raster session physical tool endpoints are incomplete or duplicated");
}

export function parseRasterSessionEndpoints(value: JsonInput): RasterProductionSessionOptions["endpoints"] {
  if (!Array.isArray(value)) throw new Error("Raster producer endpoints must be an array");
  return value.map((item: JsonInput) => {
    const row = sessionObject(item, ["name", "kind", "version", "path"]), kind = row.kind;
    if (
      kind !== "producer" &&
      kind !== "playwright" &&
      kind !== "lock" &&
      kind !== "runtime" &&
      kind !== "font" &&
      kind !== "config"
    ) {
      throw new Error("Browser identity cannot be supplied in static producer config");
    }
    return {
      name: sessionText(row.name),
      kind,
      version: sessionText(row.version),
      path: sessionAbsolute(row.path),
    };
  });
}

export function sessionObject(value: JsonInput, keys: string[]): JsonObject {
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    !isDeepStrictEqual(Object.keys(value).sort(), [...keys].sort())
  )
    throw new Error("Unexpected raster producer config fields");
  return value as JsonObject;
}
export function sessionText(value: JsonInput): string {
  if (typeof value !== "string" || value === "")
    throw new Error("Missing raster producer config text");
  return value;
}
export function sessionAbsolute(value: JsonInput): string {
  const result = sessionText(value);
  if (!path.isAbsolute(result) || path.resolve(result) !== result)
    throw new Error("Absolute raster producer config path required");
  return result;
}
