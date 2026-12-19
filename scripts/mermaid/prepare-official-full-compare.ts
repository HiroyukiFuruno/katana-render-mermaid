import fs from "node:fs";
import path from "node:path";
import { rasterComparisonInventory } from "./raster-comparison-binding";
import {
  officialProducerRepositoryRoot,
  produceOfficialReferenceBatch,
  requireRegular,
  writeExclusive,
} from "./official-reference-producer";

function absolute(value: string, name: string): string {
  const resolved = path.resolve(value);
  if (resolved !== value) throw new Error(`${name} must be an absolute normalized path`);
  return resolved;
}

function freshDirectory(directory: string): string {
  const resolved = absolute(directory, "output");
  if (fs.realpathSync(path.dirname(resolved)) !== path.dirname(resolved)) {
    throw new Error("output parent must be canonical");
  }
  fs.mkdirSync(resolved, { mode: 0o700 });
  if (fs.realpathSync(resolved) !== resolved) throw new Error("output must be canonical");
  return resolved;
}

function parseArgs(argv: string[]): { output: string; python: string } {
  if (argv.length !== 4 || argv[0] !== "--output" || argv[2] !== "--python") {
    throw new Error(
      "Usage: bun run scripts/mermaid/prepare-official-full-compare.ts --output ABSOLUTE_DIR --python ABSOLUTE_EXECUTABLE",
    );
  }
  return { output: freshDirectory(argv[1]!), python: requireRegular(argv[3]!, "python") };
}


function prepareLanguage(language: "en" | "ja", output: string, python: string, bun: string) {
  const fixtures = path.join(officialProducerRepositoryRoot, `tests/fixtures/mermaid/${language}`);
  const inventory = rasterComparisonInventory(fixtures);
  const expectedCount = language === "en" ? 59 : 58;
  if (inventory.length !== expectedCount) {
    throw new Error(`${language} official inventory must contain exactly ${expectedCount} fixtures`);
  }
  return produceOfficialReferenceBatch(
    fixtures, path.join(output, language), python, bun, inventory, () => {},
  );
}

function main(): void {
  const { output, python } = parseArgs(process.argv.slice(2));
  const bun = Bun.which("bun");
  if (bun === null) throw new Error("bun executable was not found");
  const result = { en: prepareLanguage("en", output, python, bun), ja: prepareLanguage("ja", output, python, bun) };
  writeExclusive(path.join(output, "official-inputs.json"), `${JSON.stringify(result, null, 2)}\n`);
}

if (import.meta.main) main();
