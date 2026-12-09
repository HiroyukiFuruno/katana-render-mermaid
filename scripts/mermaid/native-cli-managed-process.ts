import fs from "node:fs";
import path from "node:path";
import {
  read,
  requireBound,
} from "katana-render-validation/native-build/owned-process";
import { verifyManagedArtifactRolePins } from "katana-render-validation/native-build/raw-fd";
import {
  type ManagedObservation,
  type ManagedReceipt,
  type ManagedRequest,
  managedOwnedSchema,
} from "./native-cli-managed-build-schema";

export {
  owned,
  read,
  requireBound,
  same,
} from "katana-render-validation/native-build/owned-process";
export { verifyManagedArtifactRolePins };

export function verifyManagedProcessEnvironment(receipt: ManagedReceipt): string[] {
  const env = receipt.snapshotAfter.environment;
  const empty = [
    "KRR_BUILD_RECEIPT",
    "MERMAID_RASTER_SESSION_CONFIG",
    "MERMAID_RASTER_SESSION_CONFIG_SHA",
    "MERMAID_RASTER_BINDING_CONFIG",
    "MERMAID_RASTER_BINDING_CONFIG_SHA",
  ];
  const allowed = new Set([
    "PATH",
    "HOME",
    "USER",
    "LOGNAME",
    "LANG",
    "LC_ALL",
    "LC_CTYPE",
    "TERM",
    "TMPDIR",
    "SHELL",
    "RUSTFLAGS",
    "RUSTUP_TOOLCHAIN",
    "CARGO",
    "CARGO_BUILD_JOBS",
    "TEST_THREADS",
    "CARGO_CAPACITY_PROTECTED_REFS",
    "CARGO_TARGET_DIR",
    "__CARGO_TEMPORARY_BUILD_DIR_NEW_LAYOUT_OPT_OUT",
    "PWD",
    "SHLVL",
    "_",
    "__CF_USER_TEXT_ENCODING",
    ...empty,
  ]);
  const unknown = Object.keys(env)
    .filter((name) => !allowed.has(name))
    .sort();
  requireBound(unknown.length === 0, `unsupported Cargo environment keys: ${unknown.join(", ")}`);
  requireBound(!env.CARGO_TARGET_DIR, "unsupported Cargo environment: CARGO_TARGET_DIR");
  requireBound(
    env.__CARGO_TEMPORARY_BUILD_DIR_NEW_LAYOUT_OPT_OUT === "1",
    "managed Cargo output layout differs",
  );
  const rtk = env.PATH?.split(path.delimiter)
    .map((base) => path.join(base, "rtk"))
    .find(
      (name) =>
        fs.existsSync(name) && fs.statSync(name).isFile() && (fs.statSync(name).mode & 0o111) !== 0,
    );
  requireBound(
    rtk !== undefined &&
      path.isAbsolute(rtk) &&
      fs.realpathSync(rtk) === receipt.snapshotAfter.tools.rtk.path &&
      env.CARGO === `${rtk} proxy cargo`,
    "Just Cargo export differs from the admitted proxy",
  );
  for (const key of ["CARGO_BUILD_JOBS", "TEST_THREADS"] as const) {
    requireBound(env[key] === "2", `Just concurrency export differs: ${key}`);
  }
  const python = env.PATH?.split(path.delimiter)
    .map((base) => path.join(base, "python3"))
    .find((name) => fs.existsSync(name) && (fs.statSync(name).mode & 0o111) !== 0);
  requireBound(
    python !== undefined &&
      path.isAbsolute(python) &&
      env._ === python &&
      fs.realpathSync(python) === receipt.snapshotAfter.tools.python3.path,
    "Just Python invocation differs",
  );
  const encoding = env.__CF_USER_TEXT_ENCODING;
  requireBound(
    encoding === undefined ||
      (process.platform === "darwin" &&
        /^0x[0-9a-f]+:0x[0-9a-f]+:0x[0-9a-f]+$/i.test(encoding) &&
        Number.parseInt(encoding.split(":")[0] ?? "", 16) === process.getuid?.()),
    "Darwin environment differs",
  );
  const bases: string[] = [];
  for (let base = receipt.cwd; ; base = path.dirname(base)) {
    bases.push(base);
    if (base === path.dirname(base)) break;
  }
  requireBound(env.HOME !== undefined && path.isAbsolute(env.HOME), "HOME absent");
  const inventory = [
    ...new Set([
      ...bases.flatMap((base) => [
        path.join(base, ".cargo/config"),
        path.join(base, ".cargo/config.toml"),
      ]),
      path.join(env.HOME ?? "", ".cargo/config"),
      path.join(env.HOME ?? "", ".cargo/config.toml"),
    ]),
  ];
  requireBound(
    inventory.every((name) => fs.lstatSync(name, { throwIfNoEntry: false }) === undefined),
    "Cargo config appeared",
  );
  return inventory;
}

export function verifyManagedRoles(
  receipt: ManagedReceipt,
  request: ManagedRequest,
  observation: ManagedObservation,
  receiptPath: string,
): void {
  const attempt = path.dirname(receiptPath);
  requireBound(
    request.sourceManifest.path === path.join(attempt, "source-manifest.json") &&
      request.metadata.path === path.join(attempt, "metadata.json") &&
      request.metadataObservation.path === path.join(attempt, "metadata-observation.json"),
    "input artifact role differs",
  );
  const pins = [
    receipt.request,
    receipt.observation,
    request.sourceManifest,
    request.metadata,
    request.metadataObservation,
    receipt.buildObservation.stdout,
    receipt.buildObservation.stderr,
    receipt.metadataLifecycle,
    receipt.hostPrebuild.lifecycle,
    receipt.hostPrebuild.observation.stdout,
    receipt.hostPrebuild.observation.stderr,
    receipt.buildLifecycle,
    observation.ownedCargo.stdout,
    observation.ownedCargo.stderr,
    observation.capacityBefore,
    observation.capacityAfter,
  ];
  const metadata = managedOwnedSchema.parse(read(request.metadataObservation));
  pins.push(metadata.stderr);
  for (const probe of receipt.toolProbes)
    pins.push(probe.lifecycle, probe.observation.stdout, probe.observation.stderr);
  verifyManagedArtifactRolePins(pins, attempt);
  requireBound(
    !receipt.expectedSource.path.startsWith(`${attempt}/`) &&
      !receipt.expectedProtectedRegistry.path.startsWith(`${attempt}/`),
    "independent admission is inside attempt",
  );
}
