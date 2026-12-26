import { z } from "zod";

export const projectedRasterBoundsFields = {
  roi: z
    .object({
      x: z.number().int().nonnegative(),
      y: z.number().int().nonnegative(),
      width: z.number().int().positive(),
      height: z.number().int().positive(),
    })
    .strict(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
};

export const fixedInitialViewportSchema = z
  .object({
    width: z.literal(1520),
    height: z.literal(845),
    deviceScaleFactor: z.literal(1),
  })
  .strict();

export const actualCaptureViewportSchema = z
  .object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    deviceScaleFactor: z.literal(1),
  })
  .strict();

export const projectedBrowserSchema = z
  .object({
    version: z.string().min(1),
    executablePath: z.string().min(1),
    executableSha256: z.string().regex(/^[a-f0-9]{64}$/),
    viewport: fixedInitialViewportSchema.optional(),
    captureViewportPolicy: z
      .literal("browser-candidate-paint-projected-onto-official-geometry-raw-viewport-v2")
      .optional(),
    initialViewport: fixedInitialViewportSchema.optional(),
  })
  .strict()
  .superRefine((browser, context) => {
    const isCurrent = browser.captureViewportPolicy !== undefined;
    if (isCurrent && (browser.initialViewport === undefined || browser.viewport !== undefined)) {
      context.addIssue({
        code: "custom",
        message: "Current projected raster must bind its initial viewport",
      });
    }
    if (!isCurrent && (browser.viewport === undefined || browser.initialViewport !== undefined)) {
      context.addIssue({
        code: "custom",
        message: "Legacy projected raster must retain its fixed viewport",
      });
    }
  });

export const scoreRowSchema = z
  .object({
    slug: z.string().min(1),
    score: z.number().finite().min(0).max(100),
    rgbScore: z.number().finite().min(0).max(100),
    scoreSemantics: z.enum([
      "rgb-v1",
      "paint-projected-reference-v1",
      "actual-png-paint-aligned-rgb-channel-edge-support-v2+paint-projected-reference-v1",
    ]),
    canvasRmseScore: z.number().finite().min(0).max(100),
    canvasMaeScore: z.number().finite().min(0).max(100),
    contentRmseScore: z.number().finite().min(0).max(100),
    contentMaeScore: z.number().finite().min(0).max(100),
    minScore: z.number().finite().min(99).max(100),
    exceptionReason: z.string(),
    passed: z.boolean(),
    paintProjectedReference: z
      .object({
        policy: z.literal("raw-svg-geometry-candidate-computed-paint-v1"),
        score: z.number().finite().min(0).max(100),
        structuralIntegrityAccepted: z.boolean(),
        reasons: z.array(z.string()),
        maxTransformDelta: z.number().finite().min(0),
        fullCanvasRmseScore: z.number().finite().min(0).max(100),
        fullCanvasMaeScore: z.number().finite().min(0).max(100),
        contentRmseScore: z.number().finite().min(0).max(100),
        contentMaeScore: z.number().finite().min(0).max(100),
        evidenceSha256: z.string().regex(/^[a-f0-9]{64}$/),
        ...projectedRasterBoundsFields,
      })
      .strict()
      .optional(),
    actualPngShape: z
      .object({
        policy: z.literal("paint-aligned-rgb-channel-edge-support-v2"),
        score: z.number().finite().min(0).max(100),
        fullCanvasScore: z.number().finite().min(0).max(100),
        foregroundUnionScore: z.number().finite().min(0).max(100),
        officialPngSha256: z.string().regex(/^[a-f0-9]{64}$/),
        actualPngSha256: z.string().regex(/^[a-f0-9]{64}$/),
        projectedReferencePngSha256: z.string().regex(/^[a-f0-9]{64}$/),
        projectionEvidenceSha256: z.string().regex(/^[a-f0-9]{64}$/),
        ...projectedRasterBoundsFields,
      })
      .strict()
      .optional(),
  })
  .strict();

export const sourceRasterRecordSchema = z
  .object({
    svgPath: z.string().min(1),
    svgSha256: z.string().regex(/^[a-f0-9]{64}$/),
    sourcePngPath: z.string().min(1),
    sourcePngSha256: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict();

export const projectedReferenceSchema = z
  .object({
    svgPath: z.string().min(1),
    svgSha256: z.string().regex(/^[a-f0-9]{64}$/),
    pngPath: z.string().min(1),
    pngSha256: z.string().regex(/^[a-f0-9]{64}$/),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    candidateCaptureViewport: actualCaptureViewportSchema.optional(),
    officialCaptureViewport: actualCaptureViewportSchema.optional(),
    graphicsElementCount: z.number().int().positive(),
    paintVisibilitySha256: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict();
