import { type MermaidThemeName } from "./diagram_theme";
import { fileSha256, type JsonValue } from "./mermaid-pair-manifest";
import { canonicalRegularFile } from "./native-build-receipt";
import type { MermaidConfig } from "./official-renderer-types";

export function parseMermaidConfig(value: Record<string, JsonValue>): MermaidConfig {
  const themeValue = stringField(value, "theme", "Mermaid config theme");
  if (themeValue !== "dark" && themeValue !== "default") {
    throw new Error(`Unsupported Mermaid config theme: ${themeValue}`);
  }
  const theme: MermaidThemeName = themeValue;
  const flowchart = objectField(value, "flowchart", "Mermaid flowchart config");
  const sequence = objectField(value, "sequence", "Mermaid sequence config");
  const themeVariables = objectField(value, "themeVariables", "Mermaid theme variables");
  const variable = (name: string) =>
    stringField(themeVariables, name, `Mermaid theme variable ${name}`);
  const parsedVariables = {
    background: variable("background"),
    mainBkg: variable("mainBkg"),
    primaryColor: variable("primaryColor"),
    primaryTextColor: variable("primaryTextColor"),
    primaryBorderColor: variable("primaryBorderColor"),
    secondaryColor: variable("secondaryColor"),
    secondaryTextColor: variable("secondaryTextColor"),
    secondaryBorderColor: variable("secondaryBorderColor"),
    tertiaryColor: variable("tertiaryColor"),
    tertiaryTextColor: variable("tertiaryTextColor"),
    tertiaryBorderColor: variable("tertiaryBorderColor"),
    nodeTextColor: variable("nodeTextColor"),
    lineColor: variable("lineColor"),
    textColor: variable("textColor"),
    edgeLabelBackground: variable("edgeLabelBackground"),
    actorBkg: variable("actorBkg"),
    actorTextColor: variable("actorTextColor"),
    actorBorder: variable("actorBorder"),
    signalColor: variable("signalColor"),
    signalTextColor: variable("signalTextColor"),
    labelTextColor: variable("labelTextColor"),
    noteBkgColor: variable("noteBkgColor"),
    noteTextColor: variable("noteTextColor"),
    noteBorderColor: variable("noteBorderColor"),
    clusterBkg: variable("clusterBkg"),
    clusterBorder: variable("clusterBorder"),
    titleColor: variable("titleColor"),
  };
  return {
    startOnLoad: booleanField(value, "startOnLoad", "Mermaid config startOnLoad"),
    securityLevel: literalField(value, "securityLevel", "loose", "Mermaid config securityLevel"),
    htmlLabels: booleanField(value, "htmlLabels", "Mermaid config htmlLabels"),
    theme,
    flowchart: {
      htmlLabels: booleanField(flowchart, "htmlLabels", "Mermaid flowchart htmlLabels"),
      useMaxWidth: booleanField(flowchart, "useMaxWidth", "Mermaid flowchart useMaxWidth"),
    },
    sequence: {
      useMaxWidth: booleanField(sequence, "useMaxWidth", "Mermaid sequence useMaxWidth"),
    },
    themeVariables: parsedVariables,
  };
}

export function readPinnedAsset(value: Record<string, JsonValue>, label: string): string {
  const assetPath = canonicalRegularFile(stringField(value, "path", `${label} path`), label);
  if (fileSha256(assetPath) !== shaField(value, "sha256", label)) {
    throw new Error(`${label} digest differs from provenance pin`);
  }
  return assetPath;
}

export function objectValue(value: JsonValue, label: string): Record<string, JsonValue> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be a JSON object`);
  }
  return value;
}

export function objectField(
  record: Record<string, JsonValue>,
  key: string,
  label: string,
): Record<string, JsonValue> {
  return objectValue(requiredField(record, key, label), label);
}

export function requiredField(record: Record<string, JsonValue>, key: string, label: string): JsonValue {
  const value = record[key];
  if (value === undefined) throw new Error(`${label} is missing: ${key}`);
  return value;
}

export function stringField(record: Record<string, JsonValue>, key: string, label: string): string {
  const value = requiredField(record, key, label);
  if (typeof value !== "string" || value === "") throw new Error(`${label} is invalid: ${key}`);
  return value;
}

export function booleanField(record: Record<string, JsonValue>, key: string, label: string): boolean {
  const value = requiredField(record, key, label);
  if (typeof value !== "boolean") throw new Error(`${label} is invalid: ${key}`);
  return value;
}

export function literalField<T extends string>(
  record: Record<string, JsonValue>,
  key: string,
  expected: T,
  label: string,
): T {
  const value = stringField(record, key, label);
  if (value !== expected) throw new Error(`${label} must be ${expected}`);
  return expected;
}

export function shaField(record: Record<string, JsonValue>, key: string, label: string): string {
  const value = stringField(record, key, label);
  if (!/^[0-9a-f]{64}$/.test(value)) throw new Error(`${label} SHA is invalid`);
  return value;
}
