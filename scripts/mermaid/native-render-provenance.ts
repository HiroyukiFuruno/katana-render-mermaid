import {
  parseNativeRenderOptions,
  type NativeRenderProvenanceOptions,
} from "./native_render_provenance_options";
import {
  requireNativeRenderBinding,
  requireNativeRenderInventory,
} from "./native-render-provenance-inventory";
import { run } from "./native-render-provenance-run";
import { validateCliAttestation } from "./native-render-provenance-attestation";

export { parseNativeRenderOptions };
export type { NativeRenderProvenanceOptions };
export type {
  CliAttestationExpected,
  NativeRenderReceipt,
  NativeRenderRow,
  VerifiedNativeRenderBinding,
} from "./native-render-provenance-types";
export {
  requireNativeRenderBinding,
  requireNativeRenderInventory,
  validateCliAttestation,
};

if (import.meta.main) {
  void run(parseNativeRenderOptions(process.argv.slice(2))).catch((error) => {
    const detail = error instanceof Error ? error.message : String(error);
    console.error(detail);
    process.exitCode = 1;
  });
}
