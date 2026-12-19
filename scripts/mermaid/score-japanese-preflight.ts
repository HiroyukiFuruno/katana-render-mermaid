import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import {
  officialProducerRepositoryRoot as root,
  produceOfficialReferenceBatch,
} from "./official-reference-producer";
import { rasterComparisonInventory } from "./raster-comparison-binding";

const source = path.join(root, "tests/fixtures/mermaid/ja");
const fixtures = ["03-02-class-diagram", "04-02-sequence-diagram"];

async function inspectFonts() {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent('<span style="font:16px Trebuchet MS,sans-serif">こんにちは鈴木さん、お元気ですか？</span>');
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const session = await page.context().newCDPSession(page);
    await session.send("DOM.enable");
    await session.send("CSS.enable");
    const { root } = await session.send("DOM.getDocument");
    const { nodeId } = await session.send("DOM.querySelector", { nodeId: root.nodeId, selector: "span" });
    const { fonts } = await session.send("CSS.getPlatformFontsForNode", { nodeId });
    for (const font of fonts) {
      const name = /^[A-Za-z0-9_-]{1,64}$/.test(font.postScriptName) ? font.postScriptName : "other";
      console.log("Japanese text probe", name, font.glyphCount);
    }
  } finally {
    await browser.close();
  }
}

function dimensions(file: string): string {
  const png = fs.readFileSync(file);
  return `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;
}

export function producerDiagnostic(workspace: string): string {
  const file = path.join(workspace, "batch/evidence.stderr");
  if (!fs.existsSync(file) || fs.realpathSync(file) !== file || !fs.statSync(file).isFile()) {
    return "no producer stderr";
  }
  const text = fs.readFileSync(file, "utf8");
  const frames = [...text.matchAll(/^  File "[^"\n]*\/([a-z_]+\.py)", line ([0-9]{1,5}),/gm)]
    .filter(([, name]) => ["produce_raster_process_evidence.py", "process_proof.py",
      "cargo_capacity_guard.py", "cargo_capacity_guard_native_cli_observation.py"].includes(name ?? ""))
    .map(([, name, line]) => `${name} line ${line}`);
  const kind = text.match(/^(ValueError|RuntimeError|FileNotFoundError|PermissionError|OSError|TimeoutError):/m);
  return [kind?.[1] ?? "producer error", ...frames.slice(-8), `stderr bytes ${Buffer.byteLength(text)}`].join(" ");
}

function verifyImages() {
  const parent = path.join(root, "tmp/validation-scratch");
  fs.mkdirSync(parent, { recursive: true });
  const workspace = fs.mkdtempSync(path.join(parent, "ja-score-"));
  try {
    const inputs = path.join(workspace, "inputs");
    fs.mkdirSync(inputs);
    for (const slug of fixtures) {
      fs.copyFileSync(path.join(source, slug + ".md"), path.join(inputs, slug + ".md"));
    }
    const python = execFileSync("python3", ["-c", "import os,sys;print(os.path.realpath(sys.executable))"], {
      encoding: "utf8",
    }).trim();
    const batch = produceOfficialReferenceBatch(
      inputs, path.join(workspace, "batch"), python, fs.realpathSync(process.execPath),
      rasterComparisonInventory(inputs), () => {},
    );
    let valid = true;
    for (const slug of fixtures) {
      const expected = dimensions(path.join(source, "official-dark", slug + ".png"));
      const actual = dimensions(path.join(batch.officialPairDirectory, slug + ".png"));
      console.log(slug, "expected", expected, "observed", actual);
      if (actual !== expected) valid = false;
    }
    return valid;
  } catch (error) {
    console.error("Japanese reference probe", producerDiagnostic(workspace));
    throw error;
  } finally {
    fs.rmSync(workspace, { recursive: true });
  }
}

if (import.meta.main) {
  await inspectFonts();
  const matched = verifyImages();
  if (!matched && process.argv[2] !== "--observe-before") {
    throw new Error("Japanese official reference dimensions differ");
  }
}
