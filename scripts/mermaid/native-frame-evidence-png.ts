import fs from "node:fs";

export function pngDimensions(filePath: string): {
  width: number;
  height: number;
  scale: number;
  scrollY: number;
} {
  const png = fs.readFileSync(filePath);
  if (png.length < 24 || png[0] !== 0x89 || png.toString("ascii", 1, 4) !== "PNG") {
    throw new Error(`Source PNG is invalid: ${filePath}`);
  }
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20), scale: 1, scrollY: 0 };
}

export function pngName(frame: { width: number; height: number; scale: number; scrollY: number }): string {
  const scale = String(frame.scale).replace(/\.0$/, "");
  return `${frame.width}x${frame.height}-scale-${scale}-scroll-${String(frame.scrollY)}.png`;
}
