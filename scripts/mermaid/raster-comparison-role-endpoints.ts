import { physicalFileIdentity as readPhysicalFileIdentity } from "./raster-comparison-file";
import { sameRasterFileIdentity, type RasterEndpoint } from "./raster-production-binding";
import type { RoleReadContext } from "./raster-comparison-roles";

export function verifyLiveEndpointIdentities(
  context: RoleReadContext,
  endpoints: RasterEndpoint[],
): void {
  for (const endpoint of endpoints) {
    if (
      !sameRasterFileIdentity(endpoint.before, endpoint.end) ||
      !sameRasterFileIdentity(readPhysicalFileIdentity(endpoint.end.path), endpoint.end)
    )
      throw new Error(`Raster physical endpoint differs: ${endpoint.name}`);
    context.readObservedFile(endpoint.end.path);
  }
}
