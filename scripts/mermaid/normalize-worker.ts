import { CropRect } from "katana-render-validation/reference-score/reference_compare_options";
import type { NormalizedPair } from "katana-render-validation/reference-score/reference_image_ops";
import type { ReferencePair } from "katana-render-validation/reference-score/reference_pair";
import type { DiagramThemeName } from "./diagram_theme";
import { MagickOps } from "./reference_image_ops";

export interface NormalizeWorkerRequest {
  pair: ReferencePair;
  outputDir: string;
  crop: { x: number; y: number; width: number; height: number } | null;
  theme: DiagramThemeName;
}

function requestFromArg(): NormalizeWorkerRequest {
  const encoded = process.argv[2];
  if (!encoded) throw new Error("normalize worker request is missing");
  const request = JSON.parse(encoded) as NormalizeWorkerRequest;
  if (!request.pair?.slug || !request.outputDir || !request.theme) {
    throw new Error("normalize worker request is invalid");
  }
  return request;
}

export function normalizeOne(request: NormalizeWorkerRequest): NormalizedPair {
  const crop =
    request.crop === null
      ? null
      : new CropRect(request.crop.x, request.crop.y, request.crop.width, request.crop.height);
  // 出力の初期化は親が一度だけ行い、他workerの画像を消さない。
  return new MagickOps(request.outputDir, crop, request.theme).renderPair(request.pair);
}

if (import.meta.main) {
  try {
    process.stdout.write(`${JSON.stringify(normalizeOne(requestFromArg()))}\n`);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
