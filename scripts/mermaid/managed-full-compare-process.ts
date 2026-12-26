export type { ManagedCommandResult, ManagedToolPin } from "./managed-full-compare-process-types";
export { runManagedCommand } from "./managed-full-compare-process-run";
export {
  parseChildJson,
  requireCommandSuccess,
  requireScoreProcessOutcome,
} from "./managed-full-compare-process-outcomes";
export { writeExclusive } from "./managed-full-compare-process-outcomes";
