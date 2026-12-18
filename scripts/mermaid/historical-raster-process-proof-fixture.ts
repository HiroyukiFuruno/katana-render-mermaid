import fs from "node:fs";
import path from "node:path";
import { physicalFileIdentity } from "./raster-comparison-binding";
import { rasterSha256, type RasterRole } from "./raster-production-binding";
import { historicalRasterFixture } from "./historical-raster-fixture";

type Fixture = ReturnType<typeof historicalRasterFixture>;
type BrowserProcess = {
  pid: number;
  startIdentity: string;
  producerPid: number;
  producerStartIdentity: string;
  parentChain: Array<{ pid: number; startIdentity: string }>;
  executable: unknown;
  argv: string[];
  version: string;
  beforeEndEqual: boolean;
  producerExitCode: number;
  reaped: boolean;
  groupGone: boolean;
};

export function historicalProcessEvidence(fixture: Fixture, role: RasterRole) {
  const trusted = fixture.trustedConfig.roles[role];
  const process = trusted.browserProcess as BrowserProcess;
  const ownerPath = path.join(fixture.directory, `${role}-owner.json`);
  const lifecyclePath = path.join(fixture.directory, `${role}-lifecycle.json`);
  const observationPaths = [0, 1].map((index) =>
    path.join(fixture.directory, `${role}-browser-${index}.json`),
  );
  const proofPath = path.join(
    fixture.directory,
    `${role}-process-evidence.json`,
  );
  const sessionPath = path.join(fixture.directory, `${role}-session.json`);
  const observerPath = path.join(fixture.directory, `${role}-observer.py`);
  fs.writeFileSync(
    ownerPath,
    JSON.stringify({
      schema: "krr-native-cli-owner-observation-v1",
      label: `mermaid-raster-${role}`,
      cwd: fixture.directory,
      pid: process.producerPid,
      startedNs: "100000000000",
      endedNs: "100000010000",
      actualExit: 0,
      reaped: true,
      errors: [],
    }),
  );
  fs.writeFileSync(
    lifecyclePath,
    JSON.stringify({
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
    }),
  );
  fs.writeFileSync(observerPath, "# synthetic observer\n");
  fs.writeFileSync(
    sessionPath,
    JSON.stringify({
      schema: "katana-mermaid-raster-producer-input-v1",
      diagnosticOnly: true,
      accepted: false,
      role,
      attempt: trusted.attempt,
      nonce: trusted.nonce,
      inventory: ["unit"],
      outputDir: fixture.directory,
      observerPython: observerPath,
      endpoints: trusted.observedEndpoints,
    }),
  );
  observationPaths.forEach((filePath, index) =>
    fs.writeFileSync(
      filePath,
      JSON.stringify({
        schema: "katana-own-browser-identity-observation-v1",
        role,
        attempt: trusted.attempt,
        nonce: trusted.nonce,
        cdpBrowserPid: process.pid,
        osMeasurement: {
          schema: "katana-macos-owned-browser-process-v1",
          platform: "darwin",
          beforeEndEqual: true,
          producer: {
            pid: process.producerPid,
            startIdentity: process.producerStartIdentity,
          },
          browser: {
            pid: process.pid,
            startIdentity: process.startIdentity,
            argv: process.argv,
          },
          collector: { pid: 103 + index, parentPid: process.producerPid },
        },
        collectorExitCode: 0,
        collectorReaped: true,
        collectorPid: 103 + index,
        python: { path: "/usr/bin/python3" },
        collector: { path: "/tmp/collector.py" },
        endpoint: trusted.observedEndpoints.find(
          (row) => row.kind === "browser",
        ),
      }),
    ),
  );
  const pin = (filePath: string) => {
    const identity = physicalFileIdentity(filePath);
    return {
      path: identity.path,
      sha256: identity.sha256,
      size: identity.size,
    };
  };
  const proof = {
    schema: "krr-mermaid-raster-process-evidence-v1",
    diagnosticOnly: true,
    accepted: false,
    role,
    attempt: trusted.attempt,
    nonce: trusted.nonce,
    config: pin(sessionPath),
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
    path.join(fixture.directory, `${role}.pair.json`),
    path.join(fixture.directory, "unit.pair.json"),
  );
  return {
    path: proofPath,
    sha256: rasterSha256(Buffer.from(JSON.stringify(proof))),
    size: fs.statSync(proofPath).size,
  };
}
