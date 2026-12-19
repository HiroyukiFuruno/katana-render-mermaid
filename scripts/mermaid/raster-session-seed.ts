import fs from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { physicalFileIdentity } from "./raster-comparison-binding";
import { RasterProductionSession } from "./raster-session-active";
import { parseRasterSessionEndpoints, sessionAbsolute, sessionObject } from "./raster-session-config";
import { rasterSha256 } from "./raster-production-binding";
import type { JsonInput } from "./raster-json-input";
import { newFilePath, rasterSessionOptions, writeAndVerifyRasterConfig } from "./raster-session-writer";

export interface OfficialRasterSessionSeedInput {
  seedOptionsPath: string;
  fixturesDir: string;
  attempt: string;
  outputDir: string;
  configPath: string;
}

export function writeInitialOfficialRasterSessionConfig(input: OfficialRasterSessionSeedInput) {
  const seedOptionsPath = sessionAbsolute(input.seedOptionsPath),
    seedOptions = readOfficialRasterSessionSeedOptions(seedOptionsPath),
    endpoints = seedOptions.endpoints,
    reservedEndpointName = "official-session-seed-options";
  if (endpoints.some((row) => row.name === reservedEndpointName)) {
    throw new Error("Raster seed endpoint name is reserved");
  }
  const seedOptionsEndpoint = {
      name: reservedEndpointName,
      kind: "config" as const,
      version: "katana-mermaid-raster-session-seed-v1",
      path: seedOptionsPath,
    },
    configPath = newFilePath(input.configPath),
    options = rasterSessionOptions(
      input,
      {
        observerPython: seedOptions.observerPython,
        endpoints: [...endpoints, seedOptionsEndpoint],
      },
      "official",
    ),
    pinnedInputs = [
      [seedOptionsPath, seedOptions.seedOptionsIdentity] as const,
      ...[options.observerPython, ...endpoints.map((row) => row.path)].map(
        (filePath) => [filePath, physicalFileIdentity(filePath)] as const,
      ),
    ];
  new RasterProductionSession(options);
  const result = writeAndVerifyRasterConfig(configPath, options),
    readback = RasterProductionSession.fromPinnedConfig(result.path, result.sha256);
  if (!isDeepStrictEqual(readback.options, options)) {
    throw new Error("Seeded official raster config differs after strict readback");
  }
  for (const [filePath, identity] of pinnedInputs) {
    if (!isDeepStrictEqual(identity, physicalFileIdentity(filePath))) {
      throw new Error(`Raster seed endpoint changed while writing config: ${filePath}`);
    }
  }
  return result;
}

function readOfficialRasterSessionSeedOptions(seedOptionsPath: string) {
  const configPath = sessionAbsolute(seedOptionsPath),
    before = physicalFileIdentity(configPath),
    bytes = fs.readFileSync(configPath),
    after = physicalFileIdentity(configPath);
  if (before.sha256 !== rasterSha256(bytes) || !isDeepStrictEqual(before, after)) {
    throw new Error("Raster seed options changed while reading");
  }
  const root = sessionObject(JSON.parse(bytes.toString("utf8")) as JsonInput, [
    "schema",
    "observerPython",
    "endpoints",
  ]);
  if (root.schema !== "katana-mermaid-raster-session-seed-v1") {
    throw new Error("Unsupported raster session seed schema");
  }
  return {
    observerPython: sessionAbsolute(root.observerPython),
    seedOptionsIdentity: after,
    endpoints: parseRasterSessionEndpoints(root.endpoints),
  };
}
