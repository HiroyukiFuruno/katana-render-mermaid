import fs from "node:fs";
import path from "node:path";
import { readPhysicalFile } from "./raster-comparison-file";
import { sameRasterFileIdentity, type RasterFileIdentity } from "./raster-production-binding";
import type { OfficialLayer } from "./layered-official-routing";

const SUFFIXES = [".svg", ".rendered.svg", ".png", ".pair.json"] as const;

export interface OfficialLayerView {
  directory: string;
  assertUnchanged(): void;
}

// A private view for existing scorers needing a single directory. Originals must
// already be admitted against their independent receipts, and are never linked or written.
export function materializeOfficialLayerView(
  output: string,
  directories: Readonly<Record<OfficialLayer, string | null>>,
  routes: ReadonlyMap<string, OfficialLayer>,
): OfficialLayerView {
  if (
    routes.size === 0 || path.resolve(output) !== output ||
    fs.realpathSync(path.dirname(output)) !== path.dirname(output)
  ) {
    throw new Error("Official layer view requires a new canonical directory and nonempty routes");
  }
  const pins = new Map<string, RasterFileIdentity>();
  const names: string[] = [];
  const inputs = Array.from(routes, ([slug, layer]) => {
    const source = directories[layer];
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(slug) || source === null ||
        fs.realpathSync(source) !== source || output.startsWith(`${source}${path.sep}`)) {
      throw new Error(`Invalid official layer view source: ${slug}`);
    }
    return { slug, source };
  });
  fs.mkdirSync(output, { mode: 0o700 });
  for (const { slug, source } of inputs) {
    for (const suffix of SUFFIXES) {
      const name = `${slug}${suffix}`;
      const original = path.join(source, name);
      const destination = path.join(output, name);
      const { identity, bytes } = readPhysicalFile(original);
      if (identity.canonical !== original) throw new Error(`Noncanonical official layer file: ${name}`);
      fs.writeFileSync(destination, bytes, { flag: "wx", mode: 0o400 });
      const copy = readPhysicalFile(destination).identity;
      if (copy.canonical !== destination || copy.sha256 !== identity.sha256) {
        throw new Error(`Official layer copy differs: ${name}`);
      }
      pins.set(original, identity);
      pins.set(destination, copy);
      names.push(name);
    }
  }
  names.sort();
  const assertUnchanged = (): void => {
    if (fs.realpathSync(output) !== output ||
        JSON.stringify(fs.readdirSync(output).sort()) !== JSON.stringify(names)) {
      throw new Error("Official layer view inventory changed");
    }
    for (const [file, identity] of pins) {
      if (!sameRasterFileIdentity(identity, readPhysicalFile(file).identity)) {
        throw new Error(`Official layer view input changed: ${file}`);
      }
    }
  };
  assertUnchanged();
  return { directory: output, assertUnchanged };
}
