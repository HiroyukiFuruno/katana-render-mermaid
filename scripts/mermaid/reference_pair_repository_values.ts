import type { JsonValue } from "./mermaid-pair-manifest";

export function configValue(
  config: JsonValue,
  key: string,
): JsonValue | undefined {
  if (typeof config !== "object" || config === null || Array.isArray(config))
    return undefined;
  return config[key];
}

export function recordValue(
  value: JsonValue,
  label: string,
): { [key: string]: JsonValue } {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`Invalid strict provenance ${label}`);
  }
  return value;
}

export function stringValue(
  value: JsonValue | undefined,
  label: string,
): string {
  if (typeof value !== "string")
    throw new Error(`Invalid strict provenance ${label}`);
  return value;
}
