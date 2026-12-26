import type { JsonValue } from "./mermaid-pair-manifest";
import type { MermaidI18nWindow, PageHandle } from "./official-renderer-types";

export async function installSvgTransformBoundsBridge(page: PageHandle): Promise<void> {
  await page.evaluate(() => {
    const host = window as MermaidI18nWindow;
    if (host.__katanaTransformSvgBox !== undefined) {
      throw new Error("SVG transform bounds bridge is already registered");
    }
    host.__katanaTransformSvgBox = (transform, x, y, width, height) => {
      if (![x, y, width, height].every(Number.isFinite) || width < 0 || height < 0) {
        throw new Error("SVG transform bounds input must be finite and non-negative");
      }
      const element = document.createElementNS("http://www.w3.org/2000/svg", "g");
      element.setAttribute("transform", transform);
      const transformList = element.transform.baseVal;
      if (transformList.numberOfItems === 0) return { x, y, width, height };
      const consolidated = transformList.consolidate();
      if (consolidated === null) return { x, y, width, height };
      const sourceMatrix = consolidated.matrix;
      const matrix = new DOMMatrix([
        sourceMatrix.a,
        sourceMatrix.b,
        sourceMatrix.c,
        sourceMatrix.d,
        sourceMatrix.e,
        sourceMatrix.f,
      ]);
      const points = [
        matrix.transformPoint(new DOMPoint(x, y)),
        matrix.transformPoint(new DOMPoint(x + width, y)),
        matrix.transformPoint(new DOMPoint(x, y + height)),
        matrix.transformPoint(new DOMPoint(x + width, y + height)),
      ];
      const coordinates = points.flatMap((point) => [point.x, point.y]);
      if (!coordinates.every(Number.isFinite)) {
        throw new Error("SVG transformed bounds must be finite");
      }
      const left = Math.min(...points.map((point) => point.x));
      const top = Math.min(...points.map((point) => point.y));
      const right = Math.max(...points.map((point) => point.x));
      const bottom = Math.max(...points.map((point) => point.y));
      return { x: left, y: top, width: right - left, height: bottom - top };
    };
  });
}

export function officialRuntimeAssets(document: JsonValue): Array<{ path: string; sha256: string }> {
  const root = jsonObject(document, "official renderer provenance");
  const rendererAssets = root.rendererAssets;
  if (rendererAssets === undefined)
    throw new Error("Official provenance is missing rendererAssets");
  const assets = jsonObject(rendererAssets, "official renderer asset bindings");
  const mermaidAsset = assets.mermaid;
  const zenumlAsset = assets.zenuml;
  if (mermaidAsset === undefined || zenumlAsset === undefined) {
    throw new Error("Official provenance is missing renderer runtime asset bindings");
  }
  const records: JsonValue[] = [mermaidAsset, zenumlAsset];
  for (const key of ["runtimeScripts", "configSourceFiles"] as const) {
    const collection = assets[key];
    if (!Array.isArray(collection)) throw new Error(`Official provenance is missing ${key}`);
    records.push(...collection);
  }
  return records.map((record) => {
    const binding = jsonObject(record, "official renderer asset binding");
    if (typeof binding.path !== "string" || typeof binding.sha256 !== "string") {
      throw new Error("Official renderer asset binding is incomplete");
    }
    return { path: binding.path, sha256: binding.sha256 };
  });
}

function jsonObject(value: JsonValue | undefined, label: string): { [key: string]: JsonValue } {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${label} is not an object`);
  }
  return value;
}
