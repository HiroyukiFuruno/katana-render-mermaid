import fs from "node:fs";
import path from "node:path";
import { sessionFixture } from "./raster_observation_test_support";

export function officialSeedFixture(f: ReturnType<typeof sessionFixture>, slugs = ["alpha", "zeta"]) {
  const directory = fs.mkdtempSync(path.join(f.directory, "official-seed-")),
    fixturesDir = path.join(directory, "fixtures"),
    attempt = path.join(directory, "attempt"),
    outputDir = path.join(directory, "output"),
    seedOptionsPath = path.join(directory, "seed-options.json"),
    configPath = path.join(directory, "official-session.json");
  fs.mkdirSync(fixturesDir);
  for (const slug of slugs) {
    fs.writeFileSync(
      path.join(fixturesDir, `${slug}.md`),
      `# ${slug}\n\n\`\`\`mermaid\nclassDiagram\n\`\`\`\n`,
    );
  }
  fs.mkdirSync(attempt);
  fs.mkdirSync(outputDir);
  fs.writeFileSync(
    seedOptionsPath,
    JSON.stringify({
      schema: "katana-mermaid-raster-session-seed-v1",
      observerPython: f.options.observerPython,
      endpoints: f.options.endpoints.filter((row) => row.kind !== "config"),
    }),
  );
  return { directory, fixturesDir, attempt, outputDir, seedOptionsPath, configPath };
}

export function runOfficialSeedCli(
  input: ReturnType<typeof officialSeedFixture>,
  extraArgs: string[] = [],
) {
  return Bun.spawnSync([
    "bun",
    path.join(import.meta.dir, "raster-production-session.ts"),
    "--seed-official",
    "--seed-options",
    input.seedOptionsPath,
    "--fixtures",
    input.fixturesDir,
    "--attempt",
    input.attempt,
    "--output",
    input.outputDir,
    "--config",
    input.configPath,
    ...extraArgs,
  ]);
}
