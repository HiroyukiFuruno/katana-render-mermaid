import fs from "node:fs";
import path from "node:path";
import { FixtureRepository } from "./diagram_update_fixtures";
import type { ManagedFullCompareRequest } from "./managed-full-compare-input";
import { parseChildJson } from "./managed-full-compare-process";
import { candidateFixtureArgumentPairs, runStep } from "./managed-full-compare-language-process";
import {
  bindingArgv,
  candidateSessionArgv,
  nativeRenderArgv,
  rasterProcessArgv,
} from "./managed-full-compare-language-argv";
import type { ManagedLanguagePaths, ManagedStep } from "./managed-full-compare-language-types";
import { requireNativeRenderInventory } from "./native-render-provenance";

interface WriterResponse {
  path: string;
  sha256: string;
  inventory: string[];
  role?: "candidate";
}

export function runCandidateProduction(
  request: ManagedFullCompareRequest,
  language: string,
  input: ManagedFullCompareRequest["languages"]["en"],
  paths: ManagedLanguagePaths,
  buildReceiptPath: string,
  binaryPath: string,
  outputRoot: string,
  steps: ManagedStep[],
  slugs: string[],
): void {
  const session = runStep(
    request,
    outputRoot,
    steps,
    `${language}-candidate-session`,
    candidateSessionArgv(request, input, paths),
  );
  const sessionResponse = parseChildJson<WriterResponse>(session, "candidate session writer");
  assertWriterResponse(sessionResponse, paths.sessionConfig, slugs, "candidate");
  const argumentsByProducer = candidateFixtureArgumentPairs(paths.candidateFixtures);
  runStep(
    request,
    outputRoot,
    steps,
    `${language}-native-render`,
    nativeRenderArgv(request, argumentsByProducer.nativeRender, paths, binaryPath, buildReceiptPath),
  );
  const fixtures = new FixtureRepository(paths.candidateFixtures).list();
  const nativeBindings = requireNativeRenderInventory(
    path.join(paths.svgDirectory, "render-bindings.json"),
    fixtures,
    paths.svgDirectory,
  );
  if (
    nativeBindings.size !== slugs.length ||
    slugs.some((slug) => !nativeBindings.has(slug))
  ) {
    throw new Error(`${language} native render receipt differs from the fixed inventory`);
  }
  runStep(
    request,
    outputRoot,
    steps,
    `${language}-raster-process`,
    rasterProcessArgv(request, argumentsByProducer.rasterProcess, paths, sessionResponse.sha256),
  );
  if (!fs.existsSync(paths.rasterEvidence) || !fs.existsSync(paths.rasterReceipt)) {
    throw new Error(`${language} raster producer omitted its process evidence or receipt`);
  }
}

export function runBinding(
  request: ManagedFullCompareRequest,
  input: ManagedFullCompareRequest["languages"]["en"],
  paths: ManagedLanguagePaths,
  outputRoot: string,
  steps: ManagedStep[],
  slugs: string[],
): string {
  const result = runStep(
    request,
    outputRoot,
    steps,
    `${path.basename(paths.workspace)}-comparison-binding`,
    bindingArgv(request, input, paths),
  );
  const response = parseChildJson<WriterResponse>(result, "raster comparison binding writer");
  assertWriterResponse(response, paths.bindingConfig, slugs, "binding");
  return response.sha256;
}

function assertWriterResponse(
  response: WriterResponse,
  expectedPath: string,
  expectedInventory: string[],
  role: "candidate" | "binding",
): void {
  if (
    response.path !== expectedPath ||
    !/^[a-f0-9]{64}$/.test(response.sha256)
  ) {
    throw new Error(`${role} writer returned an unexpected config path or SHA`);
  }
  if (JSON.stringify(response.inventory) !== JSON.stringify(expectedInventory)) {
    throw new Error(`${role} writer returned a different fixture inventory`);
  }
  if (role === "candidate" && response.role !== "candidate") {
    throw new Error("Candidate session writer returned a different role");
  }
}
