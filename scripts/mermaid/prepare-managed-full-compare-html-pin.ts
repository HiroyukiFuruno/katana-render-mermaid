import fs from "node:fs";
import path from "node:path";
import { fileSha256 } from "katana-render-validation/native-build/file-records";
import { physicalFileIdentity } from "./raster-comparison-file";

function canonicalFile(value: string, label: string): string {
  const resolved = path.resolve(value);
  const stat = fs.lstatSync(resolved);
  if (!stat.isFile() || stat.isSymbolicLink() || fs.realpathSync(resolved) !== resolved) {
    throw new Error(label + " must be a canonical regular file");
  }
  return resolved;
}

function identityPin(filePath: string) {
  const identity = physicalFileIdentity(filePath);
  return {
    path: identity.path,
    canonical: identity.canonical,
    sha256: identity.sha256,
    size: identity.size,
    dev: identity.dev,
    ino: identity.ino,
    mode: identity.mode,
  };
}

export function htmlValidatorPin(htmlRoot: string) {
  const validatorPath = canonicalFile(
    path.join(htmlRoot, "scripts/release/verify_html_performance_evidence.py"),
    "HTML validator",
  );
  const before = identityPin(validatorPath);
  const validatorSha = fileSha256(validatorPath);
  const end = identityPin(validatorPath);
  if (JSON.stringify(before) !== JSON.stringify(end)) throw new Error("HTML validator changed while being pinned");
  return {
    relativePath: "scripts/release/verify_html_performance_evidence.py" as const,
    path: validatorPath,
    sha256: validatorSha,
    before,
    end,
  };
}
