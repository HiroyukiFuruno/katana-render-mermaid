import fs from "node:fs";
import path from "node:path";
import { FixtureRepository } from "./diagram_update_fixtures";
import { sha256 as digestSha256 } from "./mermaid-pair-manifest";
import { physicalFileIdentity } from "./raster-comparison-file";
import type { RasterFileIdentity } from "./raster-production-binding";
import type { LanguageName } from "./managed-full-compare-input-schema";
import type { LanguageFixtureInventory } from "./managed-full-compare-input";
import { assertCanonicalDirectory } from "./managed-full-compare-input-pins";

export function captureCanonicalFixtureSources(
  repositoryRoot: string,
  language: LanguageName,
  identities?: Map<string, RasterFileIdentity>,
): LanguageFixtureInventory {
  const directory = path.join(repositoryRoot, "tests/fixtures/mermaid", language);
  assertCanonicalDirectory(directory, `${language} fixtures`);
  const markdownNames = fs
    .readdirSync(directory)
    .filter((name) => name.endsWith(".md"))
    .sort();
  const expectedCount = language === "en" ? 59 : 58;
  if (markdownNames.length !== expectedCount + 1) {
    throw new Error(`${language} canonical fixture directory has an unexpected Markdown inventory`);
  }
  const fixtures = new FixtureRepository(directory).list();
  const nonempty = fixtures.filter((fixture) => (fixture.originalFenceSource ?? "").trim() !== "");
  const empty = fixtures.filter((fixture) => (fixture.originalFenceSource ?? "").trim() === "");
  if (
    fixtures.length !== expectedCount + 1 ||
    nonempty.length !== expectedCount ||
    empty.length !== 1 ||
    new Set(fixtures.map((fixture) => fixture.slug)).size !== fixtures.length
  ) {
    throw new Error(
      `${language} canonical inventory must contain ${expectedCount} nonempty fixtures and one empty fixture`,
    );
  }
  const sources = fixtures.map((fixture) => {
    const stat = fs.lstatSync(fixture.filePath);
    if (
      stat.isSymbolicLink() ||
      !stat.isFile() ||
      fs.realpathSync(fixture.filePath) !== fixture.filePath
    ) {
      throw new Error(`${language} fixture must be a canonical regular file: ${fixture.filePath}`);
    }
    const markdown = fs.readFileSync(fixture.filePath);
    const markdownSha256 = digestSha256(markdown);
    const identity = physicalFileIdentity(fixture.filePath);
    if (identity.sha256 !== markdownSha256) {
      throw new Error(`${language} fixture changed while being pinned: ${fixture.filePath}`);
    }
    identities?.set(fixture.filePath, identity);
    const originalFenceSource = fixture.originalFenceSource ?? "";
    const canonicalSource = fixture.canonicalSource;
    if (canonicalSource === undefined) {
      throw new Error(`${language} fixture has no canonical source: ${fixture.slug}`);
    }
    return {
      slug: fixture.slug,
      path: fixture.filePath,
      markdownSha256,
      originalFenceSourceSha256: digestSha256(Buffer.from(originalFenceSource, "utf8")),
      canonicalSourceSha256: digestSha256(Buffer.from(canonicalSource, "utf8")),
      empty: originalFenceSource.trim() === "",
    };
  });
  return { slugs: nonempty.map((fixture) => fixture.slug).sort(), sources };
}
