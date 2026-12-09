import { createManagedBuildSchemas } from "katana-render-validation/native-build/managed-build-schemas";
import { managedBuildInputProfile } from "./owner-profile";

export * from "katana-render-validation/native-build/managed-build-schemas";
export {
  managedCapacitySchema,
  managedFileSchema,
  managedIdentitySchema,
  managedSnapshotSchema,
  managedSourceSchema,
} from "./native-cli-managed-input-schema";

export const { managedObservationSchema, managedReceiptSchema, managedRequestSchema } =
  createManagedBuildSchemas(managedBuildInputProfile);
