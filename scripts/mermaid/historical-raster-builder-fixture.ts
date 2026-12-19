import fs from "node:fs";
import path from "node:path";
import type {
  RasterComparisonConfigInput,
  RasterRoleConfigInput,
} from "./raster-comparison-config";
import { type RasterRole } from "./raster-production-binding";
import { historicalRasterFixture } from "./historical-raster-fixture";
import { historicalProcessEvidence } from "./historical-raster-process-proof-fixture";

export function historicalBuilderFixture() {
  const fixture = historicalRasterFixture();
  const fixturesDir = path.join(fixture.directory, "fixtures");
  fs.mkdirSync(fixturesDir);
  fs.writeFileSync(
    path.join(fixturesDir, "unit.md"),
    "# Unit\n\n```mermaid\nclassDiagram\n```\n",
  );
  const processEvidence = {
    official: historicalProcessEvidence(fixture, "official"),
    candidate: historicalProcessEvidence(fixture, "candidate"),
  };
  const roleInput = (role: RasterRole): RasterRoleConfigInput => ({
    receiptPath: fixture.trustedConfig.roles[role].receiptPath,
    receiptSha256: fixture.trustedConfig.roles[role].receiptSha256,
    processEvidencePath: processEvidence[role].path,
    processEvidenceSha256: processEvidence[role].sha256,
    pairDirectory: fixture.directory,
  });
  const input: RasterComparisonConfigInput = {
    trustedRepositoryRoot: fixture.directory,
    fixturesDir,
    configPath: path.join(fixture.directory, "historical-config.json"),
    official: roleInput("official"),
    candidate: roleInput("candidate"),
  };
  return { ...fixture, fixturesDir, input };
}

export function historicalBuilderCliArgs(
  input: RasterComparisonConfigInput,
): string[] {
  const roleArgs = (role: RasterRole) => [
    `--${role}-receipt`,
    input[role].receiptPath,
    `--${role}-receipt-sha256`,
    input[role].receiptSha256,
    `--${role}-process-evidence`,
    input[role].processEvidencePath,
    `--${role}-process-sha256`,
    input[role].processEvidenceSha256,
    `--${role}-pair-directory`,
    input[role].pairDirectory,
  ];
  return [
    "--trusted-repository-root",
    input.trustedRepositoryRoot,
    "--fixtures",
    input.fixturesDir,
    "--config",
    input.configPath,
    ...roleArgs("official"),
    ...roleArgs("candidate"),
  ];
}
