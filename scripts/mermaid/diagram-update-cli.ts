import os from "node:os";
import path from "node:path";
import { DiagramTheme, type DiagramThemeName } from "./diagram_theme";
import { assertReferenceScope, referenceMode } from "./official-reference-mode";
import type { RendererOptions } from "./official-renderer";
import { resolveOfficialRendererAssetInputs } from "./official-renderer-asset-inputs";

export interface CliParsedOptions extends RendererOptions {
  fixturesDir: string;
  markdownOutputDir: string;
  writeMarkdown: boolean;
  skipErrors: boolean;
}

export const CliOptions = {
  parse(argv: string[]): CliParsedOptions {
    CliOptions.exitIfHelp(argv);
    const assetInputs = resolveOfficialRendererAssetInputs(
      argv,
      { ...process.env },
      process.cwd(),
      os.homedir(),
    );
    const fixturesDir = path.resolve(
      CliOptions.get(argv, "--fixtures", "tests/fixtures/mermaid/en"),
    );
    const outputDir = path.resolve(
      CliOptions.get(argv, "--output", path.join(fixturesDir, "official")),
    );
    const mode = referenceMode(CliOptions.get(argv, "--reference-mode", "strictVendorOriginal"));
    const referenceScope = CliOptions.get(argv, "--reference-scope", "formal");
    if (referenceScope !== "formal" && referenceScope !== "diagnostic") {
      throw new Error(`Unsupported reference scope: ${referenceScope}`);
    }
    assertReferenceScope(mode, referenceScope);
    return {
      fixturesDir,
      outputDir,
      markdownOutputDir: path.resolve(CliOptions.get(argv, "--markdown-output", outputDir)),
      ...assetInputs,
      writeMarkdown: mode === "legacyNormalized" && !argv.includes("--no-write-md"),
      skipErrors: argv.includes("--skip-errors"),
      referenceMode: mode,
      referenceScope,
      theme: CliOptions.theme(argv),
      rasterSessionConfigPath: CliOptions.get(argv, "--raster-session-config", ""),
      rasterSessionConfigSha256: CliOptions.get(argv, "--raster-session-config-sha", ""),
    };
  },

  theme(argv: string[]): DiagramThemeName {
    return DiagramTheme.parse(CliOptions.get(argv, "--theme", "dark")).name;
  },

  get(argv: string[], name: string, fallback: string): string {
    const index = argv.indexOf(name);
    return index >= 0 ? (argv.at(index + 1) ?? fallback) : fallback;
  },

  exitIfHelp(argv: string[]) {
    if (argv.includes("--help")) {
      console.log(
        "Usage: bun run scripts/mermaid/diagram-update.ts [--fixtures DIR] [--output DIR] [--markdown-output DIR] [--theme dark|light] [--reference-mode strictVendorOriginal|legacyNormalized] [--reference-scope formal|diagnostic] [--mermaid-js FILE] [--mermaid-zenuml-js FILE]",
      );
      process.exit(0);
    }
  },
};

export const ErrorSummary = {
  fromString(value: string): string {
    return ErrorSummary.truncate(value.split("\n").at(0) ?? "");
  },

  truncate(value: string): string {
    return value.length > 180 ? `${value.slice(0, 180)}...` : value;
  },
};
