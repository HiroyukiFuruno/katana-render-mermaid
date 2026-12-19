import fs from "node:fs";
import path from "node:path";
import {
  validateHistoricalOfficialAdmission,
  verifiedHistoricalOfficialIdentities,
} from "./historical-official-admission";
import { planOfficialReferences, type OfficialReferenceIdentity } from "./historical-official-plan";
import { routeOfficialLayers } from "./layered-official-routing";
import { rasterComparisonInventory, type RasterRoleConfigInput } from "./raster-comparison-binding";
import { readPhysicalFile } from "./raster-comparison-file";
import { stageOfficialReferenceFixtures } from "./official-reference-fixture-stage";
import {
  officialProducerAssets,
  officialProducerRepositoryRoot,
  produceOfficialReferenceBatch,
  type LanguageInputs,
} from "./official-reference-producer";
import { sameRasterFileIdentity } from "./raster-production-binding";

export interface RegisteredOfficialBatch {
  role: RasterRoleConfigInput;
  inventory: string[];
}

export interface DifferentialOfficialInputs {
  fixtures: string;
  output: string;
  python: string;
  bun: string;
  base: RegisteredOfficialBatch;
}

// Produces source-bound independent layers. It neither synthesizes a receipt nor accepts
// scores; managed comparison must still verify selected pairs at the point of use.
export function produceDifferentialOfficialReferences(input: DifferentialOfficialInputs) {
  const repo = officialProducerRepositoryRoot;
  const assetPaths = officialProducerAssets();
  const mermaid = readPhysicalFile(assetPaths.mermaidJs).identity;
  const zenuml = readPhysicalFile(assetPaths.mermaidZenumlJs).identity;
  const inventory = rasterComparisonInventory(input.fixtures);
  const fixturePins = inventory.map((slug) => {
    const file = path.join(input.fixtures, `${slug}.md`);
    const { identity } = readPhysicalFile(file);
    if (identity.canonical !== file) throw new Error(`Noncanonical official fixture: ${slug}`);
    return { slug, identity };
  });
  const wanted = fixturePins.map(({ slug, identity }): OfficialReferenceIdentity => ({
    slug,
    fixtureSha256: identity.sha256,
    mermaidJsSha256: mermaid.sha256,
    mermaidZenumlJsSha256: zenuml.sha256,
  }));
  const verified = verifiedHistoricalOfficialIdentities(repo, input.base.role, input.base.inventory);
  const plan = planOfficialReferences(wanted, verified);
  const generate = new Set(plan.generate);
  let fresh: LanguageInputs | null = null;
  let freshInventory: string[] = [];
  if (generate.size > 0) {
    if (path.resolve(input.output) !== input.output ||
        fs.realpathSync(path.dirname(input.output)) !== path.dirname(input.output)) {
      throw new Error("Differential output must be a new canonical directory");
    }
    fs.mkdirSync(input.output, { mode: 0o700 });
    const stage = stageOfficialReferenceFixtures(
      input.fixtures, path.join(input.output, "fixtures"),
      wanted.filter((identity) => generate.has(identity.slug)),
    );
    freshInventory = stage.inventory;
    fresh = produceOfficialReferenceBatch(
      stage.directory, input.output, input.python, input.bun, freshInventory, stage.assertUnchanged,
    );
    validateHistoricalOfficialAdmission(repo, {
      receiptPath: fresh.officialReceipt.path,
      receiptSha256: fresh.officialReceipt.sha256,
      processEvidencePath: fresh.officialProcessEvidence.path,
      processEvidenceSha256: fresh.officialProcessEvidence.sha256,
      pairDirectory: fresh.officialPairDirectory,
    }, freshInventory, {
      fixtureDigests: new Map(wanted.map((identity) => [identity.slug, identity.fixtureSha256])),
      mermaidJsSha256: mermaid.sha256,
      mermaidZenumlJsSha256: zenuml.sha256,
    });
    stage.assertUnchanged();
  }
  if (
    !sameRasterFileIdentity(mermaid, readPhysicalFile(assetPaths.mermaidJs).identity) ||
    !sameRasterFileIdentity(zenuml, readPhysicalFile(assetPaths.mermaidZenumlJs).identity) ||
    JSON.stringify(inventory) !== JSON.stringify(rasterComparisonInventory(input.fixtures)) ||
    fixturePins.some(({ identity }) =>
      !sameRasterFileIdentity(identity, readPhysicalFile(identity.path).identity))
  ) {
    throw new Error("Differential official assets or fixture inputs changed during production");
  }
  return {
    plan,
    base: input.base,
    fresh,
    routes: routeOfficialLayers(inventory, plan, input.base.inventory, freshInventory),
  };
}
