import { z } from "zod";
import {
  projectedBrowserSchema,
  projectedRasterBoundsFields,
  projectedReferenceSchema,
  sourceRasterRecordSchema,
} from "./managed-full-compare-results-schemas-shared";

export const paintProjectedReferenceEvidenceSchema = z
  .object({
    schema: z.literal("krr-mermaid-paint-projected-reference-evidence-v1"),
    policy: z.literal("raw-svg-geometry-candidate-computed-paint-v1"),
    structuralPolicy: z.literal("ordered-svg-tree-and-nonpaint-plus-computed-paint-visibility-v2"),
    renderer: z.literal("pinned-playwright-chromium-svg-capture-v1"),
    host: z.object({ platform: z.string().min(1), arch: z.string().min(1) }).strict(),
    browser: projectedBrowserSchema,
    pairs: z
      .array(
        z
          .object({
            slug: z.string().min(1),
            structuralIntegrity: z
              .object({
                accepted: z.boolean(),
                reasons: z.array(z.string()),
                maxTransformDelta: z.number().finite().min(0),
                signatureSha256: z.string().regex(/^[a-f0-9]{64}$/),
              })
              .strict(),
            official: sourceRasterRecordSchema,
            candidate: sourceRasterRecordSchema,
            projectedReference: projectedReferenceSchema,
            projectedMetrics: z
              .object({
                fullCanvasRmseScore: z.number().finite().min(0).max(100),
                fullCanvasMaeScore: z.number().finite().min(0).max(100),
                contentRmseScore: z.number().finite().min(0).max(100),
                contentMaeScore: z.number().finite().min(0).max(100),
                score: z.number().finite().min(0).max(100),
                ...projectedRasterBoundsFields,
              })
              .strict(),
          })
          .strict(),
      )
      .min(1),
  })
  .strict()
  .superRefine((evidence, context) => {
    if (evidence.browser.captureViewportPolicy === undefined) {
      evidence.pairs.forEach((pair, index) => {
        if (
          pair.projectedReference.candidateCaptureViewport !== undefined ||
          pair.projectedReference.officialCaptureViewport !== undefined
        ) {
          context.addIssue({
            code: "custom",
            path: ["pairs", index, "projectedReference"],
            message: "Actual capture viewports require the current viewport policy",
          });
        }
      });
      return;
    }
    evidence.pairs.forEach((pair, index) => {
      const candidate = pair.projectedReference.candidateCaptureViewport,
        official = pair.projectedReference.officialCaptureViewport;
      if (candidate === undefined || official === undefined) {
        context.addIssue({
          code: "custom",
          path: ["pairs", index, "projectedReference"],
          message: "Current projected raster requires actual candidate and official viewports",
        });
        return;
      }
      if (
        official.width !== pair.projectedReference.width ||
        official.height !== pair.projectedReference.height
      ) {
        context.addIssue({
          code: "custom",
          path: ["pairs", index, "projectedReference", "officialCaptureViewport"],
          message: "Official capture viewport differs from projected PNG dimensions",
        });
      }
    });
  });
