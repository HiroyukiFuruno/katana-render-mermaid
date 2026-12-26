import { z } from "zod";
import { paintProjectedReferenceEvidenceSchema } from "./managed-full-compare-results-evidence-schema";
import {
  contextSchema,
  inventorySchema,
  nativeProductFailureSchema,
} from "./managed-full-compare-results-context-schemas";
import { scoreRowSchema } from "./managed-full-compare-results-schemas-shared";

export { paintProjectedReferenceEvidenceSchema } from "./managed-full-compare-results-evidence-schema";
export {
  contextSchema,
  inventorySchema,
  nativeProductFailureSchema,
} from "./managed-full-compare-results-context-schemas";
export {
  actualCaptureViewportSchema,
  fixedInitialViewportSchema,
  projectedBrowserSchema,
  projectedRasterBoundsFields,
  projectedReferenceSchema,
  scoreRowSchema,
  sourceRasterRecordSchema,
} from "./managed-full-compare-results-schemas-shared";

export type ScoreRow = z.infer<typeof scoreRowSchema>;
export type ProjectedPair = z.infer<typeof paintProjectedReferenceEvidenceSchema>["pairs"][number];
export type ProjectedScore = NonNullable<ScoreRow["paintProjectedReference"]>;
export type ScoreEvidenceExpectation =
  | { role: "reference" }
  | { role: "native-product"; pngSha256BySlug: ReadonlyMap<string, string> };
export type Inventory = z.infer<typeof inventorySchema>;
export type ComparisonContext = z.infer<typeof contextSchema>;
export type NativeProductFailure = z.infer<typeof nativeProductFailureSchema>;
