import fs from "node:fs";
import path from "node:path";

import { fileSha256 } from "katana-render-validation/native-build/file-records";
import type { MermaidPairInput } from "./mermaid-pair-types";

export function validateRuntimeAssets(assets: MermaidPairInput["runtimeAssets"]) {
  for (const asset of assets) {
    if (asset.path.trim() === "" || !/^[a-f0-9]{64}$/.test(asset.sha256)) {
      throw new Error(`Invalid Mermaid runtime asset binding: ${asset.path}`);
    }
    const sourcePath = path.resolve(asset.path);
    if (
      fs.lstatSync(sourcePath).isSymbolicLink() ||
      !fs.statSync(sourcePath).isFile() ||
      fileSha256(sourcePath) !== asset.sha256
    ) {
      throw new Error(`Mermaid runtime asset hash changed: ${sourcePath}`);
    }
  }
}
