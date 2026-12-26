import { describe } from "bun:test";
import { registerInventoryTests } from "./native-frame-evidence-test-inventory";
import { registerIntegrityTests } from "./native-frame-evidence-test-integrity";
import { registerScoringTests } from "./native-frame-evidence-test-scoring";

describe("native frame evidence", () => {
  registerInventoryTests();
  registerIntegrityTests();
  registerScoringTests();
});
