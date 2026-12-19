import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import type { ObservedBrowserIdentity } from "./raster-browser-observation";
import type { RasterFileIdentity } from "./raster-production-binding";

export function validateBrowserObservation(
  observation: ObservedBrowserIdentity,
  pin: (filePath: string) => RasterFileIdentity,
) {
  // 返却値は同じownBrowser CDPとreadonly OS collectorの実測からのみ生成される。
  if (
    observation.endpoint.kind !== "browser" ||
    !path.isAbsolute(observation.observationPath) ||
    observation.pid <= 0 ||
    observation.producerPid !== process.pid ||
    !observation.startIdentity ||
    !observation.producerStartIdentity ||
    !observation.parentChain.some(
      (row) => row.pid === process.pid && row.startIdentity === observation.producerStartIdentity,
    ) ||
    observation.argv[0] !== observation.endpoint.before.path ||
    !isDeepStrictEqual(pin(observation.endpoint.before.path), observation.endpoint.before)
  ) {
    throw new Error("Missing legitimate externally pinned actual browser identity");
  }
  pin(observation.observationPath);
}

export function browserIdentityCore(observation: ObservedBrowserIdentity) {
  const { observationPath: _rawEvidencePath, ...identity } = observation;
  return identity;
}
