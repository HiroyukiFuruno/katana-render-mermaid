import { officialProducerAssets } from "./official-reference-producer";
import { parseSourceManifest, verifyNativeBuildReceipt } from "./native-build-receipt";
import { assertCallerSourceBinding, managedFrozenBinaryPath } from "./managed-full-compare-build";

const [mode, receipt, manifest] = process.argv.slice(2);
const runtime = officialProducerAssets().mermaidJs;
if (mode === "runtime") {
  console.log(runtime);
} else if (mode === "verify" && receipt && manifest) {
  const source = parseSourceManifest(manifest);
  const summary = verifyNativeBuildReceipt(receipt, managedFrozenBinaryPath(receipt), runtime);
  assertCallerSourceBinding(summary, source.digest, source.files);
} else {
  throw new Error("Expected runtime or verify with a receipt and source manifest");
}
