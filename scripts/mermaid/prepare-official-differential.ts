// Produce pinned managed-score inputs while preserving the original official receipts.
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import { readPhysicalFile } from "./raster-comparison-file";
import { parseRasterProductionReceipt } from "./raster-production-binding";
import { materializeOfficialLayerView } from "./official-reference-layer-view";
import { produceDifferentialOfficialReferences } from "./official-reference-differential";
import { fileSha256 } from "./mermaid-pair-manifest";
import { officialProducerRepositoryRoot as root, requireRegular, writeExclusive } from "./official-reference-producer";

const absolute = z.string().refine((value) => path.isAbsolute(value) && path.resolve(value) === value);
const filePin = z.object({ path: absolute, sha256: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
const lane = z.object({
  fixtures: absolute,
  officialTemplate: filePin,
  officialReceipt: filePin,
  officialProcessEvidence: filePin,
  officialPairDirectory: absolute,
}).strict();
const inputSchema = z.object({ en: lane, ja: lane }).strict();
type Lane = z.infer<typeof lane>;

function readPin(pin: z.infer<typeof filePin>): Buffer {
  const { bytes, identity } = readPhysicalFile(pin.path);
  if (identity.canonical !== pin.path || identity.sha256 !== pin.sha256) {
    throw new Error(`Official registration input differs from pin: ${pin.path}`);
  }
  return bytes;
}

function produceLanguage(language: "en" | "ja", baseline: Lane, output: string, python: string, bun: string) {
  const fixtures = path.join(root, "tests/fixtures/mermaid", language);
  const baseInventory = parseRasterProductionReceipt(readPin(baseline.officialReceipt)).inventory;
  readPin(baseline.officialTemplate);
  readPin(baseline.officialProcessEvidence);
  const base = {
    inventory: baseInventory,
    role: {
      pairDirectory: baseline.officialPairDirectory,
      receiptPath: baseline.officialReceipt.path,
      receiptSha256: baseline.officialReceipt.sha256,
      processEvidencePath: baseline.officialProcessEvidence.path,
      processEvidenceSha256: baseline.officialProcessEvidence.sha256,
    },
  };
  const freshDirectory = path.join(output, language);
  const result = produceDifferentialOfficialReferences({
    fixtures, base, output: freshDirectory, python, bun,
  });
  return writeOfficialLane(language, { ...baseline, fixtures }, output, result);
}

export function writeOfficialLane(
  language: "en" | "ja", baseline: Lane, output: string,
  result: ReturnType<typeof produceDifferentialOfficialReferences>,
) {
  const { base } = result;
  // 全件再利用でも履歴の実行環境を現行の描画に引き継がない。
  const fresh = result.fresh === null ? null : {
    template: result.fresh.officialTemplate,
    inventory: result.plan.generate.slice().sort(),
    role: {
      pairDirectory: result.fresh.officialPairDirectory,
      receiptPath: result.fresh.officialReceipt.path,
      receiptSha256: result.fresh.officialReceipt.sha256,
      processEvidencePath: result.fresh.officialProcessEvidence.path,
      processEvidenceSha256: result.fresh.officialProcessEvidence.sha256,
    },
  };
  const view = materializeOfficialLayerView(
    path.join(output, `${language}-official-view`),
    { base: base.role.pairDirectory, fresh: fresh?.role.pairDirectory ?? null },
    result.routes,
  );
  const planPath = path.join(output, `${language}-layer-plan.json`);
  writeExclusive(planPath, JSON.stringify({
    base,
    fresh: fresh === null ? null : { inventory: fresh.inventory, role: fresh.role },
    ...result.plan,
  }) + "\n");
  view.assertUnchanged();
  return {
    ...baseline, officialPairDirectory: view.directory,
    officialLayerPlan: { path: planPath, sha256: fileSha256(planPath) },
    ...(fresh === null ? {} : { officialFreshTemplate: fresh.template }),
  };
}

function main(): void {
  const { values } = parseArgs({
    args: process.argv.slice(2), strict: true, allowPositionals: false,
    options: { "base-inputs": { type: "string" }, "base-inputs-sha256": { type: "string" },
      output: { type: "string" }, python: { type: "string" } },
  });
  const basePin = filePin.parse({ path: values["base-inputs"], sha256: values["base-inputs-sha256"] });
  const baseline = inputSchema.parse(JSON.parse(readPin(basePin).toString("utf8")));
  const output = absolute.parse(values.output);
  if (fs.realpathSync(path.dirname(output)) !== path.dirname(output)) {
    throw new Error("Official differential output parent must be canonical");
  }
  fs.mkdirSync(output, { mode: 0o700 });
  const python = requireRegular(absolute.parse(values.python), "python");
  const bun = fs.realpathSync(process.execPath);
  const en = produceLanguage("en", baseline.en, output, python, bun);
  const ja = produceLanguage("ja", baseline.ja, output, python, bun);
  readPin(basePin);
  writeExclusive(path.join(output, "official-inputs.json"), JSON.stringify({ en, ja }, null, 2) + "\n");
}

if (import.meta.main) main();
