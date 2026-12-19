import path from "node:path";
import { z } from "zod";

const digest = z.string().regex(/^[a-f0-9]{64}$/u);
export const commit = z.string().regex(/^[a-f0-9]{40}$/u);
const absolute = z.string().refine((value) => path.isAbsolute(value) && path.resolve(value) === value);
const pinSchema = z.object({ path: absolute, sha256: digest }).strict();
const officialLanguage = z.object({
  fixtures: absolute,
  officialTemplate: pinSchema,
  officialReceipt: pinSchema,
  officialProcessEvidence: pinSchema,
  officialPairDirectory: absolute,
  officialLayerPlan: pinSchema.optional(),
  officialFreshTemplate: pinSchema.optional(),
}).strict();
export const officialInputsSchema = z.object({ en: officialLanguage, ja: officialLanguage }).strict();
export const proofSchema = z.object({
  schema: z.literal("krr-html-candidate-build-proof-result-v1"),
  buildProofValidated: z.literal(true),
  htmlPerformanceAcceptance: z.literal("not-evaluated"),
  bundleManifest: pinSchema,
  candidateBuildArtifact: pinSchema,
  candidateProbeBinary: pinSchema,
  candidateBuildFacts: z.object({
    binarySha256: digest,
    sourceHead: commit,
    sourceSnapshotSha256: digest,
    lockSha256: digest,
    buildArtifactSha256: digest,
    cargoExecutableSha256: digest,
  }).strict(),
}).strict();
export type FilePin = z.infer<typeof pinSchema>;
export type OfficialInputs = z.infer<typeof officialInputsSchema>;
export type Proof = z.infer<typeof proofSchema>;
