import { runLiveSourceObservationCli } from "katana-render-validation/native-build/git-source-observation";

export {
  captureLiveSourceObservation,
  parseLiveSourceObservation,
  verifyLiveSourceObservation,
} from "katana-render-validation/native-build/git-source-observation";

if (import.meta.main) runLiveSourceObservationCli();
