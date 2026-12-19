import path from "node:path";
import { z } from "zod";

export const absolutePath = z
  .string()
  .refine((value) => path.isAbsolute(value) && path.resolve(value) === value);
const sha256 = z.string().regex(/^[a-f0-9]{64}$/);
export const filePin = z.object({ path: absolutePath, sha256 }).strict();
const languageInput = z
  .object({
    fixtures: absolutePath,
    officialTemplate: filePin,
    officialReceipt: filePin,
    officialProcessEvidence: filePin,
    officialPairDirectory: absolutePath,
    officialLayerPlan: filePin.optional(),
    officialFreshTemplate: filePin.optional(),
    nativeFrameEvidence: filePin.optional(),
    nativeFrameCapture: z
      .object({
        probeBinary: filePin,
        config: filePin,
        fontContext: filePin,
        buildProof: z
          .object({
            bundleManifest: filePin.refine((value) => path.basename(value.path) === "bundle.json"),
            artifactPath: z
              .string()
              .min(1)
              .refine(
                (value) =>
                  !path.isAbsolute(value) &&
                  value.split(/[\\/]/).every((part) => part !== ".." && part !== ""),
              ),
            artifactSha256: sha256,
            htmlOwnerRoot: absolutePath,
            htmlValidator: z
              .object({
                relativePath: z.literal("scripts/release/verify_html_performance_evidence.py"),
                path: absolutePath,
                sha256,
                before: z
                  .object({
                    path: absolutePath,
                    canonical: absolutePath,
                    sha256,
                    size: z.number().int().nonnegative(),
                    dev: z.union([z.number().int().nonnegative(), z.string().min(1)]),
                    ino: z.union([z.number().int().nonnegative(), z.string().min(1)]),
                    mode: z.number().int().nonnegative(),
                  })
                  .strict(),
                end: z
                  .object({
                    path: absolutePath,
                    canonical: absolutePath,
                    sha256,
                    size: z.number().int().nonnegative(),
                    dev: z.union([z.number().int().nonnegative(), z.string().min(1)]),
                    ino: z.union([z.number().int().nonnegative(), z.string().min(1)]),
                    mode: z.number().int().nonnegative(),
                  })
                  .strict(),
              })
              .strict(),
            sourceHead: z.string().regex(/^[a-f0-9]{40}$/),
          })
          .strict(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const managedFullCompareRequestSchema = z
  .object({
    schema: z.literal("krr-mermaid-managed-full-run-request-v1"),
    repositoryRoot: absolutePath,
    outputRoot: absolutePath,
    sourceManifest: filePin,
    protectedRegistry: filePin,
    binary: absolutePath,
    runtime: filePin,
    tools: z
      .object({
        cargo: filePin,
        rustc: filePin,
        python: filePin,
        bun: filePin,
        mermaidJs: filePin,
        mermaidZenUmlJs: filePin,
      })
      .strict(),
    languages: z.object({ en: languageInput, ja: languageInput }).strict(),
  })
  .strict();

export type ManagedFullCompareRequest = z.infer<typeof managedFullCompareRequestSchema>;
export type LanguageName = keyof ManagedFullCompareRequest["languages"];
