import { parseArgs } from "node:util";
import { traceFailure } from "./score-diagnostics";
import { runManagedFullComparison } from "./managed-full-compare-run";

export { runManagedFullComparison } from "./managed-full-compare-run";
export { runLanguageComparisons } from "./managed-full-compare-aggregation";
export {
  assertCallerSourceBinding,
  managedFrozenBinaryPath,
} from "./managed-full-compare-build";
export type { LanguageResult, RunReceipt } from "./managed-full-compare-types";

function parseCli(argv: string[]): { request: string; requestSha256: string } {
  const { values } = parseArgs({
    args: argv,
    options: { request: { type: "string" }, "request-sha256": { type: "string" } },
    strict: true,
    allowPositionals: false,
  });
  if (typeof values.request !== "string" || typeof values["request-sha256"] !== "string") {
    throw new Error("Usage: managed-full-compare.ts --request PATH --request-sha256 SHA");
  }
  return { request: values.request, requestSha256: values["request-sha256"] };
}

if (import.meta.main) {
  try {
    const args = parseCli(process.argv.slice(2));
    const receipt = await runManagedFullComparison(args.request, args.requestSha256);
    process.stdout.write(
      `${JSON.stringify({
        accepted: receipt.accepted,
        receipt: receipt.receiptPath,
      })}\n`,
    );
    if (!receipt.accepted) process.exitCode = 1;
  } catch (error) {
    traceFailure("cli", error);
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
