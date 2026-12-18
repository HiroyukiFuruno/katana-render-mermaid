import fs from "node:fs";
import path from "node:path";
import { fileSha256, type JsonValue } from "./mermaid-pair-manifest";
import { canonicalRegularFile, type FileRecord } from "./native-build-receipt";
import type { NativeRenderRow } from "./native-render-provenance-types";

export function validateFixtureTempDirectory(row: NativeRenderRow, bindingsDirectory: string): void {
  const outputDirectory = fs.realpathSync(bindingsDirectory);
  const relative = path.relative(outputDirectory, row.tempRoot);
  if (
    !path.isAbsolute(row.tempRoot) ||
    path.resolve(row.tempRoot) !== row.tempRoot ||
    fs.realpathSync(row.tempRoot) !== row.tempRoot ||
    !fs.lstatSync(row.tempRoot).isDirectory() ||
    relative === "" ||
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    throw new Error(`Native CLI temporary directory is not a canonical output child: ${row.slug}`);
  }
}

export function defaultRenderInputOptions(input: { [key: string]: JsonValue }): boolean {
  const config = record(input.config, "RenderInput config");
  const context = record(input.context, "RenderInput context");
  const policy = record(input.policy, "RenderInput policy");
  return (
    config.vendor_config === null &&
    context.document_id === null &&
    context.theme === null &&
    context.theme_fingerprint === null &&
    policy.background === null &&
    policy.cache_profile === null &&
    policy.max_height === null &&
    policy.max_width === null &&
    policy.padding === null
  );
}

export function cliFileRecord(
  value: JsonValue | undefined,
  label: string,
  expectedPath: string,
): FileRecord {
  const item = record(value, label);
  const file = {
    path: scalarString(item.path, `${label} path`),
    sha256: scalarString(item.sha256, `${label} SHA`),
    size: scalarNumber(item.size, `${label} size`),
  };
  if (!isSha256(file.sha256)) throw new Error(`Invalid ${label} SHA`);
  if (file.path !== expectedPath) throw new Error(`${label} path differs from the owned attempt`);
  canonicalRegularFile(file.path, label);
  if (fs.statSync(file.path).size !== file.size || fileSha256(file.path) !== file.sha256) {
    throw new Error(`${label} bytes differ from CLI attestation`);
  }
  return file;
}

export function sameCliFileRecord(left: FileRecord, right: FileRecord): boolean {
  return left.path === right.path && left.sha256 === right.sha256 && left.size === right.size;
}

export function sameJsonValue(left: JsonValue, right: JsonValue): boolean {
  if (left === right) return true;
  if (Array.isArray(left) && Array.isArray(right)) {
    return (
      left.length === right.length &&
      left.every((item, index) => {
        const other = right[index];
        return other !== undefined && sameJsonValue(item, other);
      })
    );
  }
  if (!isJsonRecord(left) || !isJsonRecord(right)) {
    return false;
  }
  const leftKeys = Object.keys(left).sort();
  const rightKeys = Object.keys(right).sort();
  return (
    leftKeys.length === rightKeys.length &&
    leftKeys.every((key, index) => {
      const leftValue = left[key];
      const rightValue = right[key];
      return (
        key === rightKeys[index] &&
        leftValue !== undefined &&
        rightValue !== undefined &&
        sameJsonValue(leftValue, rightValue)
      );
    })
  );
}

export function isJsonRecord(value: JsonValue | undefined): value is { [key: string]: JsonValue } {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function record(value: JsonValue | undefined, label: string): { [key: string]: JsonValue } {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`Invalid native render ${label}`);
  }
  return value;
}

export function fileRecordArray(value: JsonValue | undefined, label: string): FileRecord[] {
  if (!Array.isArray(value)) throw new Error(`Invalid native render ${label}`);
  return value.map((entry) => {
    const item = record(entry, label);
    return {
      path: stringField(item, "path"),
      sha256: stringField(item, "sha256"),
      size: numberField(item, "size"),
    };
  });
}

export function nullableJsonValue(value: JsonValue | undefined): JsonValue | null {
  if (value === null) return null;
  if (value === undefined) throw new Error("Missing native render JSON value");
  return value;
}

export function stringField(value: { [key: string]: JsonValue }, key: string): string {
  const field = value[key];
  if (typeof field !== "string") throw new Error(`Invalid native render field: ${key}`);
  return field;
}

export function numberField(value: { [key: string]: JsonValue }, key: string): number {
  const field = value[key];
  if (typeof field !== "number" || !Number.isSafeInteger(field) || field < 0) {
    throw new Error(`Invalid native render field: ${key}`);
  }
  return field;
}

export function nullableNumber(value: { [key: string]: JsonValue }, key: string): number | null {
  const field = value[key];
  if (field !== null && (typeof field !== "number" || !Number.isSafeInteger(field))) {
    throw new Error(`Invalid native render field: ${key}`);
  }
  return field;
}

export function nullableString(value: { [key: string]: JsonValue }, key: string): string | null {
  const field = value[key];
  if (field !== null && typeof field !== "string") {
    throw new Error(`Invalid native render field: ${key}`);
  }
  return field;
}

export function scalarString(value: JsonValue | undefined, label: string): string {
  if (typeof value !== "string") throw new Error(`Invalid native render field: ${label}`);
  return value;
}

export function scalarNumber(value: JsonValue | undefined, label: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`Invalid native render field: ${label}`);
  }
  return value;
}

export function stringArray(value: JsonValue | undefined): string[] {
  if (!Array.isArray(value) || value.some((field) => typeof field !== "string")) {
    throw new Error("Invalid native render argv");
  }
  return value.filter((field): field is string => typeof field === "string");
}

export function isSha256(value: string): boolean {
  return /^[a-f0-9]{64}$/.test(value);
}

export function isSafeSibling(filePath: string, directory: string): boolean {
  if (fs.existsSync(filePath) && fs.lstatSync(filePath).isSymbolicLink()) return false;
  return path.dirname(path.resolve(filePath)) === path.resolve(directory);
}
