import fs from "node:fs";
import path from "node:path";
import { fileSha256 } from "./mermaid-pair-manifest";
import { canonicalRegularFile } from "./native-build-receipt";

export function safeFileSha256(filePath: string): string | null {
  try {
    canonicalRegularFile(filePath, "native render artifact");
    return fileSha256(filePath);
  } catch {
    return null;
  }
}

export function assertFreshDirectory(directory: string): void {
  if (fs.existsSync(directory)) {
    if (fs.lstatSync(directory).isSymbolicLink()) {
      throw new Error(`Native render output directory must not be a symlink: ${directory}`);
    }
    if (fs.readdirSync(directory).length > 0) {
      throw new Error(`Native render requires a fresh output directory: ${directory}`);
    }
  }
}

export function assertDirectoryWithoutSymlink(directory: string, label: string): void {
  const stats = fs.lstatSync(directory);
  if (stats.isSymbolicLink() || !stats.isDirectory()) {
    throw new Error(`${label} is missing or uses an unsafe path: ${directory}`);
  }
}

export function assertRegularFile(filePath: string, label: string): void {
  const stats = fs.lstatSync(filePath);
  if (stats.isSymbolicLink() || !stats.isFile())
    throw new Error(`${label} is not a regular file: ${filePath}`);
}

export function matchesGlob(fileName: string, glob: string): boolean {
  const escaped = glob
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*")
    .replace(/\?/g, ".");
  return new RegExp(`^${escaped}$`).test(fileName);
}
