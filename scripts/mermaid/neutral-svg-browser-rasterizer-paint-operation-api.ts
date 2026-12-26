import type { PageHandle } from "./official-renderer-types";
import type { CandidatePaintSnapshot } from "./neutral-svg-browser-rasterizer-contracts";
import { paintProjectionPageOperation } from "./neutral-svg-browser-rasterizer-paint-operation";

export async function captureComputedPaint(page: PageHandle): Promise<CandidatePaintSnapshot> {
  const result = await page.evaluate(paintProjectionPageOperation, { operation: "capture" });
  if ("elements" in result) return result;
  throw new Error("Paint projection capture returned an apply result");
}

export async function applyComputedPaint(
  page: PageHandle,
  candidate: CandidatePaintSnapshot,
): Promise<{ svg: string; graphicsElementCount: number; paintVisibility: string }> {
  const result = await page.evaluate(paintProjectionPageOperation, {
    operation: "apply",
    candidate,
  });
  if ("svg" in result) return result;
  throw new Error("Paint projection apply returned a capture result");
}
