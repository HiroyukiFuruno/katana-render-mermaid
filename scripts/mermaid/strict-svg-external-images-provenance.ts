import path from "node:path";
import { fileURLToPath } from "node:url";
import { canonicalRegularFile } from "katana-render-validation/native-build/file-records";

export const SHARED_STRICT_SVG_EXTERNAL_IMAGES_PATH =
  "node_modules/katana-render-validation/scripts/browser/strict-svg-external-images.ts";
export const SHARED_VALIDATION_PACKAGE_PATH =
  "node_modules/katana-render-validation/package.json";
export const SHARED_STRICT_SVG_FILE_RECORDS_PATH =
  "node_modules/katana-render-validation/scripts/native-build/file-records.ts";
export const MERMAID_STRICT_SVG_PROVENANCE_ADAPTER_PATH =
  "scripts/mermaid/strict-svg-external-images-provenance.ts";
export const SHARED_STRICT_SVG_EXTERNAL_IMAGES_ADAPTER_PATH =
  "scripts/mermaid/strict-svg-external-images.ts";

export function sharedStrictSvgExternalImagesPaths(): string[] {
  validateSharedStrictSvgExternalImages();
  return [
    MERMAID_STRICT_SVG_PROVENANCE_ADAPTER_PATH,
    SHARED_STRICT_SVG_EXTERNAL_IMAGES_ADAPTER_PATH,
    SHARED_STRICT_SVG_EXTERNAL_IMAGES_PATH,
    SHARED_STRICT_SVG_FILE_RECORDS_PATH,
    SHARED_VALIDATION_PACKAGE_PATH,
    "package.json",
    "bun.lock",
  ];
}

function validateSharedStrictSvgExternalImages(): void {
  const expected = path.resolve(SHARED_STRICT_SVG_EXTERNAL_IMAGES_PATH);
  const resolved = fileURLToPath(
    import.meta.resolve("katana-render-validation/browser/strict-svg-external-images"),
  );
  if (resolved !== expected) {
    throw new Error("Shared strict SVG external-image export resolved outside node_modules");
  }
  canonicalRegularFile(resolved, "shared strict SVG external-image export");
  canonicalRegularFile(
    path.resolve(SHARED_VALIDATION_PACKAGE_PATH),
    "shared validation package manifest",
  );
}

export function sharedStrictSvgExternalImagesRuntimePaths(): string[] {
  return sharedStrictSvgExternalImagesPaths().map((relativePath) =>
    path.resolve(relativePath),
  );
}
