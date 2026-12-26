import fs from "node:fs";
import path from "node:path";
import { physicalFileIdentity } from "./raster-comparison-binding";
import {
  type RasterRole,
  rasterSha256,
} from "./raster-production-binding";
import { fixture } from "./raster_comparison_test_support";

export function comparisonBuilderFixture() {
  const f = fixture(),
    fixturesDir = path.join(f.directory, "fixtures");
  fs.mkdirSync(fixturesDir);
  fs.writeFileSync(path.join(fixturesDir, "unit.md"), "# Unit\n\n```mermaid\nclassDiagram\n```\n");
  const buildProcessEvidence = (role: RasterRole) => {
    const trusted = f.trustedConfig.roles[role],
      process = trusted.browserProcess,
      ownerPath = path.join(f.directory, `${role}-owner.json`),
      lifecyclePath = path.join(f.directory, `${role}-lifecycle.json`),
      observationPaths = [0, 1].map((index) =>
        path.join(f.directory, `${role}-browser-${index}.json`),
      ),
      proofPath = path.join(f.directory, `${role}-process-evidence.json`),
      sessionConfigPath = path.join(f.directory, `${role}-session.json`),
      observerPythonPath = path.join(f.directory, `${role}-observer.py`),
      owner = {
        schema: "krr-native-cli-owner-observation-v1",
        label: `mermaid-raster-${role}`,
        cwd: f.directory,
        pid: process.producerPid,
        startedNs: "100000000000",
        endedNs: "100000010000",
        actualExit: 0,
        reaped: true,
        errors: [],
      },
      lifecycle = {
        schema: "krr-native-cli-lifecycle-v1",
        identity: {
          pid: process.producerPid,
          processGroupId: process.producerPid,
          sessionId: process.producerPid,
        },
        exitCode: 0,
        groupClosed: true,
        rawFdsClosed: true,
        failure: null,
        cleanupFailure: null,
      };
    fs.writeFileSync(ownerPath, JSON.stringify(owner));
    fs.writeFileSync(lifecyclePath, JSON.stringify(lifecycle));
    fs.writeFileSync(observerPythonPath, "# synthetic observer\n");
    const sessionConfig = {
      schema: "katana-mermaid-raster-producer-input-v1",
      diagnosticOnly: true,
      accepted: false,
      role,
      attempt: trusted.attempt,
      nonce: trusted.nonce,
      inventory: ["unit"],
      outputDir: f.directory,
      observerPython: observerPythonPath,
      endpoints: trusted.observedEndpoints,
    };
    fs.writeFileSync(sessionConfigPath, JSON.stringify(sessionConfig));
    const observation = (index: number) => ({
      schema: "katana-own-browser-identity-observation-v1",
      role,
      attempt: trusted.attempt,
      nonce: trusted.nonce,
      cdpBrowserPid: process.pid,
      osMeasurement: {
        schema: "katana-macos-owned-browser-process-v1",
        platform: "darwin",
        beforeEndEqual: true,
        producer: { pid: process.producerPid, startIdentity: "100.000001" },
        browser: { pid: process.pid, startIdentity: process.startIdentity, argv: process.argv },
        collector: { pid: 103 + index, parentPid: process.producerPid },
      },
      collectorExitCode: 0,
      collectorReaped: true,
      collectorPid: 103 + index,
      python: { path: "/usr/bin/python3" },
      collector: { path: "/tmp/collector.py" },
      endpoint: trusted.observedEndpoints.find((row) => row.kind === "browser"),
    });
    observationPaths.forEach((filePath, index) => {
      fs.writeFileSync(filePath, JSON.stringify(observation(index)));
    });
    const pin = (filePath: string) => {
      const identity = physicalFileIdentity(filePath);
      return { path: identity.path, sha256: identity.sha256, size: identity.size };
    };
    const proof = {
      schema: "krr-mermaid-raster-process-evidence-v1",
      diagnosticOnly: true,
      accepted: false,
      role,
      attempt: trusted.attempt,
      nonce: trusted.nonce,
      config: pin(sessionConfigPath),
      receipt: {
        path: trusted.receiptPath,
        sha256: rasterSha256(fs.readFileSync(trusted.receiptPath)),
        size: fs.statSync(trusted.receiptPath).size,
      },
      ownerObservation: pin(ownerPath),
      lifecycle: pin(lifecyclePath),
      browserObservations: observationPaths.map(pin),
      browserProcess: process,
      descendantClosureProved: false,
    };
    fs.writeFileSync(proofPath, JSON.stringify(proof));
    fs.copyFileSync(
      path.join(f.directory, `${role}.pair.json`),
      path.join(f.directory, "unit.pair.json"),
    );
    return {
      path: proofPath,
      sha256: rasterSha256(Buffer.from(JSON.stringify(proof))),
      size: fs.statSync(proofPath).size,
    };
  };
  const processEvidence = {
    official: buildProcessEvidence("official"),
    candidate: buildProcessEvidence("candidate"),
  };
  return {
    f,
    fixturesDir,
    processEvidence,
    input: {
      trustedRepositoryRoot: f.directory,
      fixturesDir,
      configPath: path.join(f.directory, "comparison-builder-config.json"),
      official: {
        receiptPath: f.trustedConfig.roles.official.receiptPath,
        receiptSha256: rasterSha256(fs.readFileSync(f.trustedConfig.roles.official.receiptPath)),
        processEvidencePath: processEvidence.official.path,
        processEvidenceSha256: processEvidence.official.sha256,
        pairDirectory: f.directory,
      },
      candidate: {
        receiptPath: f.trustedConfig.roles.candidate.receiptPath,
        receiptSha256: rasterSha256(fs.readFileSync(f.trustedConfig.roles.candidate.receiptPath)),
        processEvidencePath: processEvidence.candidate.path,
        processEvidenceSha256: processEvidence.candidate.sha256,
        pairDirectory: f.directory,
      },
    },
  };
}

export function comparisonBuilderCliArgs(
  input: ReturnType<typeof comparisonBuilderFixture>["input"],
): string[] {
  return [
    "--trusted-repository-root",
    input.trustedRepositoryRoot,
    "--fixtures",
    input.fixturesDir,
    "--config",
    input.configPath,
    "--official-receipt",
    input.official.receiptPath,
    "--official-receipt-sha256",
    input.official.receiptSha256,
    "--official-process-evidence",
    input.official.processEvidencePath,
    "--official-process-sha256",
    input.official.processEvidenceSha256,
    "--official-pair-directory",
    input.official.pairDirectory,
    "--candidate-receipt",
    input.candidate.receiptPath,
    "--candidate-receipt-sha256",
    input.candidate.receiptSha256,
    "--candidate-process-evidence",
    input.candidate.processEvidencePath,
    "--candidate-process-sha256",
    input.candidate.processEvidenceSha256,
    "--candidate-pair-directory",
    input.candidate.pairDirectory,
  ];
}
