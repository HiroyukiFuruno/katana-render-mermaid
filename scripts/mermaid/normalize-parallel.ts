import { spawn } from "node:child_process";
import path from "node:path";
import { boundedMap } from "katana-render-validation/reference-score/bounded-map";
import type { DiagramThemeName } from "./diagram_theme";
import type { NormalizeWorkerRequest } from "./normalize-worker";
import type { CropRect } from "./reference_compare_options";
import type { NormalizedPair } from "./reference_image_ops";
import type { ReferencePair } from "./reference_pair_repository";

export interface NormalizeParallelOptions {
  pairs: readonly ReferencePair[];
  outputDir: string;
  crop: CropRect | null;
  theme: DiagramThemeName;
  workers: number;
}

export type NormalizeWorker = (
  options: NormalizeParallelOptions,
  pair: ReferencePair,
) => Promise<NormalizedPair>;

function validate(options: NormalizeParallelOptions): void {
  if (!Number.isInteger(options.workers) || options.workers < 1) {
    throw new Error("normalize worker count must be a positive integer");
  }
  const slugs = new Set<string>();
  for (const pair of options.pairs) {
    if (!pair.slug || slugs.has(pair.slug))
      throw new Error(`duplicate reference slug: ${pair.slug}`);
    slugs.add(pair.slug);
  }
}

function requestFor(
  options: NormalizeParallelOptions,
  pair: ReferencePair,
): NormalizeWorkerRequest {
  return {
    pair,
    outputDir: options.outputDir,
    theme: options.theme,
    crop:
      options.crop === null
        ? null
        : {
            x: options.crop.x,
            y: options.crop.y,
            width: options.crop.width,
            height: options.crop.height,
          },
  };
}

export function runNormalizeWorker(
  options: NormalizeParallelOptions,
  pair: ReferencePair,
): Promise<NormalizedPair> {
  const workerPath = path.join(import.meta.dir, "normalize-worker.ts");
  const child = spawn(process.execPath, [workerPath, JSON.stringify(requestFor(options, pair))], {
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  let spawnError: Error | undefined;
  child.stdout.on("data", (chunk: Buffer) => {
    stdout += chunk.toString();
  });
  child.stderr.on("data", (chunk: Buffer) => {
    stderr += chunk.toString();
  });
  return new Promise((resolve, reject) => {
    child.once("error", (error) => {
      spawnError = error;
    });
    child.once("close", (code, signal) => {
      if (spawnError !== undefined || code !== 0) {
        if (spawnError !== undefined) {
          reject(new Error(`normalize worker failed for ${pair.slug}: ${spawnError.message}`));
          return;
        }
        reject(
          new Error(
            `normalize worker failed for ${pair.slug}: ${stderr.trim()} (${signal ?? code})`,
          ),
        );
        return;
      }
      try {
        const result = JSON.parse(stdout) as NormalizedPair;
        if (result.pair.slug !== pair.slug) throw new Error("worker returned a different slug");
        resolve(result);
      } catch (error) {
        reject(
          new Error(`normalize worker returned invalid output for ${pair.slug}: ${String(error)}`),
        );
      }
    });
  });
}

export async function normalizeReferencePairs(
  options: NormalizeParallelOptions,
  execute: NormalizeWorker = runNormalizeWorker,
): Promise<NormalizedPair[]> {
  validate(options);
  let interrupted: NodeJS.Signals | undefined;
  const handlers = new Map<NodeJS.Signals, () => void>();
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
    const handler = () => {
      interrupted = signal;
    };
    handlers.set(signal, handler);
    process.once(signal, handler);
  }
  try {
    const mapped = await boundedMap(
      options.pairs,
      options.workers,
      (pair) => execute(options, pair),
      () => false,
      () => interrupted === undefined,
    );
    if (interrupted) throw new Error(`normalization interrupted by ${interrupted}`);
    return mapped.results.map((result, index) => {
      if (result === undefined) throw new Error(`normalization result missing at index ${index}`);
      return result;
    });
  } catch (error) {
    if (interrupted) throw new Error(`normalization interrupted by ${interrupted}`);
    throw error;
  } finally {
    for (const [signal, handler] of handlers) process.removeListener(signal, handler);
  }
}
