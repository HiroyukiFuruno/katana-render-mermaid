import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import type { NeutralRasterInput } from "./neutral-svg-browser-rasterizer-contracts";

export function assertFreshDirectory(outputDirectory: string, inputs: NeutralRasterInput[]) {
  const resolved = path.resolve(outputDirectory);
  if (!path.isAbsolute(resolved) || fs.existsSync(resolved)) {
    throw new Error("Neutral derivative output must be a fresh owned directory");
  }
  if (
    inputs.length === 0 ||
    new Set(inputs.map((input) => input.outputPngPath)).size !== inputs.length ||
    new Set(inputs.map((input) => input.outputSvgPath)).size !== inputs.length ||
    new Set(inputs.map((input) => `${input.slug}/${input.role}`)).size !== inputs.length
  ) {
    throw new Error("Neutral raster input inventory is empty or duplicated");
  }
  fs.mkdirSync(resolved, { recursive: false, mode: 0o700 });
  for (const input of inputs) {
    if (
      path.dirname(path.resolve(input.outputPngPath)) !== resolved ||
      path.dirname(path.resolve(input.outputSvgPath)) !== resolved
    ) {
      throw new Error("Neutral derivative files must be direct children of their owned directory");
    }
  }
}

export function writeNewFile(filePath: string, value: string) {
  fs.writeFileSync(filePath, value, { encoding: "utf8", flag: "wx", mode: 0o600 });
}

export function pngDimensions(png: Buffer): { width: number; height: number } {
  if (png.length < 24 || png.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") {
    throw new Error("Neutral raster output is not a PNG");
  }
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

export function digest(value: Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}
