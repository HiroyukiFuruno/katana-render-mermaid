import {
  cargoMetadataSchema,
  createManagedBuildInputSchemas as createSharedManagedBuildInputSchemas,
  managedIdentitySchema,
  files,
  justToolLauncherSchema,
  managedSourceSchema as sharedManagedSourceSchema,
  rustToolLauncherSchema,
} from "katana-render-validation/native-build/managed-input-schemas";
import capacityReference from "../build/capacity-reference.json" with { type: "json" };
import { managedBuildInputProfile } from "./owner-profile";

export const capacityThresholdBytes = capacityReference.baseline_bytes * capacityReference.factor;
export const capacityPolicyFields = {
  metric: capacityReference.metric,
  metric_version: capacityReference.metric_version,
  baseline_bytes: capacityReference.baseline_bytes,
  factor: capacityReference.factor,
} as const;
export const capacityStatePath = "tmp/.cargo-capacity-guard-v2.json";

export {
  digest,
  environment,
  managedFileSchema,
  natural,
  ns,
  positive,
  strings,
} from "katana-render-validation/native-build/managed-schema-fields";

const sharedSchemas = createSharedManagedBuildInputSchemas(managedBuildInputProfile);

export { cargoMetadataSchema, files, justToolLauncherSchema, managedIdentitySchema, rustToolLauncherSchema };
export const packageSchema = sharedSchemas.packageSchema;
export const targetSchema = sharedSchemas.targetSchema;
export const managedCapacitySchema = sharedSchemas.managedCapacitySchema;
export const managedSnapshotSchema = sharedSchemas.managedSnapshotSchema;
export const cargoArtifactSchema = sharedSchemas.cargoArtifactSchema;

export const managedSourceSchema = sharedManagedSourceSchema;
