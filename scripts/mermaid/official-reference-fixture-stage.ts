import fs from "node:fs";
import path from "node:path";
import { FixtureRepository } from "./diagram_update_fixtures";
import { readPhysicalFile } from "./raster-comparison-file";
import { sameRasterFileIdentity, type RasterFileIdentity } from "./raster-production-binding";

export interface OfficialFixturePin {
  slug: string;
  fixtureSha256: string;
}

export interface OfficialFixtureStage {
  directory: string;
  inventory: string[];
  assertUnchanged(): void;
}

// Only stage the selected canonical bytes. Never rewrite the canonical fixtures or reuse
// an old attempt directory; the producer must bind this exact subset in its own receipt.
export function stageOfficialReferenceFixtures(
  source: string,
  directory: string,
  selection: readonly OfficialFixturePin[],
): OfficialFixtureStage {
  if (
    fs.realpathSync(source) !== source ||
    !path.isAbsolute(directory) ||
    path.resolve(directory) !== directory ||
    fs.realpathSync(path.dirname(directory)) !== path.dirname(directory) ||
    directory.startsWith(`${source}${path.sep}`)
  ) {
    throw new Error("Official fixture stage needs separate canonical directories");
  }
  const tracked = new Map<string, RasterFileIdentity>();
  const available = new Set(new FixtureRepository(source).list()
    .filter((fixture) => (fixture.originalFenceSource ?? "").trim() !== "")
    .map((fixture) => fixture.slug));
  const selected = new Set<string>();
  const inputs = selection.map(({ slug, fixtureSha256 }) => {
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(slug) || !available.has(slug) || selected.has(slug)) {
      throw new Error(`Invalid, duplicate, or empty official fixture: ${slug}`);
    }
    selected.add(slug);
    const name = `${slug}.md`;
    const file = path.join(source, name);
    const { identity, bytes } = readPhysicalFile(file);
    if (identity.canonical !== file || identity.sha256 !== fixtureSha256) {
      throw new Error(`Official fixture digest differs: ${slug}`);
    }
    tracked.set(file, identity);
    return { name, bytes, fixtureSha256 };
  });
  if (inputs.length === 0) throw new Error("Official fixture stage requires a nonempty selection");
  fs.mkdirSync(directory, { mode: 0o700 });
  for (const { name, bytes, fixtureSha256 } of inputs) {
    const target = path.join(directory, name);
    fs.writeFileSync(target, bytes, { mode: 0o400, flag: "wx" });
    const { identity } = readPhysicalFile(target);
    if (identity.canonical !== target || identity.sha256 !== fixtureSha256) {
      throw new Error(`Staged official fixture digest differs: ${name}`);
    }
    tracked.set(target, identity);
  }
  const expected = inputs.map(({ name }) => name).sort();
  const assertUnchanged = (): void => {
    if (
      fs.realpathSync(directory) !== directory ||
      JSON.stringify(fs.readdirSync(directory).sort()) !== JSON.stringify(expected)
    ) {
      throw new Error("Staged official fixture inventory changed");
    }
    for (const [file, pin] of tracked) {
      if (!sameRasterFileIdentity(pin, readPhysicalFile(file).identity)) {
        throw new Error(`Official fixture changed while producing: ${file}`);
      }
    }
  };
  assertUnchanged();
  return { directory, inventory: expected.map((name) => name.slice(0, -3)), assertUnchanged };
}
