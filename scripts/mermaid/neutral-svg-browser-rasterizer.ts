import type { DiagramThemeName } from "./diagram_theme";
import { PlaywrightLoader } from "./official-renderer";
import { launchHeadlessBrowser } from "./neutral-svg-browser-rasterizer-browser";
import type { NeutralRasterBatch, NeutralRasterInput, PaintProjectedReferenceBatch, PaintProjectedReferenceInput } from "./neutral-svg-browser-rasterizer-contracts";
import { renderBatch } from "./neutral-svg-browser-rasterizer-neutral-batch";
import { renderPaintProjectedBatch } from "./neutral-svg-browser-rasterizer-paint-batch";
import { assertFreshDirectory } from "./neutral-svg-browser-rasterizer-utils";
import { assertFreshPaintProjectedDirectory } from "./neutral-svg-browser-rasterizer-paint-validation";

export type {
  NeutralRasterBatch,
  NeutralRasterInput,
  NeutralRasterRecord,
  PaintProjectedReferenceBatch,
  PaintProjectedReferenceInput,
  PaintProjectedReferenceRecord,
} from "./neutral-svg-browser-rasterizer-contracts";

export async function rasterizeNeutralSvgBatch(
  inputs: NeutralRasterInput[],
  outputDirectory: string,
  themeName: DiagramThemeName,
): Promise<NeutralRasterBatch> {
  assertFreshDirectory(outputDirectory, inputs);
  const playwright = await new PlaywrightLoader().load();
  const session = await launchHeadlessBrowser(playwright.chromium);
  try {
    return await renderBatch(inputs, themeName, session.browser, session.executablePath);
  } finally {
    await session.close();
  }
}

export async function rasterizePaintProjectedReferenceBatch(
  inputs: PaintProjectedReferenceInput[],
  outputDirectory: string,
  themeName: DiagramThemeName,
): Promise<PaintProjectedReferenceBatch> {
  assertFreshPaintProjectedDirectory(outputDirectory, inputs);
  const playwright = await new PlaywrightLoader().load();
  const session = await launchHeadlessBrowser(playwright.chromium);
  try {
    return await renderPaintProjectedBatch(
      inputs,
      themeName,
      session.browser,
      session.executablePath,
    );
  } finally {
    await session.close();
  }
}
