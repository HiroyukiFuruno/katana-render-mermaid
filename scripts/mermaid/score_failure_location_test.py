from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from score_failure_location import diagnostics, locations, summarize


class ScoreFailureLocationTest(TestCase):
    def test_only_safe_scores_and_known_locations(self) -> None:
        allowed = ["score-location en managed-full-compare.ts 8",
                   "score-check ja product fixture 4 dimensions 32x23 32x22",
                   "score-check en reference fixture 3 score 98.990000",
                   "score-check ja product minimum 99.100000 accepted 1"]
        private = ["score-location en private.ts 1", allowed[2] + " private",
                   "score-check en reference fixture 3 score 98.99::error::"]
        self.assertEqual(diagnostics("\n".join(allowed + private)), allowed)

    def test_only_known_locations(self) -> None:
        stderr = ('  File "/private/native_cli_build_bindings.py", line 244, in secret\n'
                  '  File "/private/unknown.py", line 123, in other\n'
                  '  File "/private/process_proof.py", line 4, in secret\n'
                  'ValueError: private environment')
        self.assertEqual(locations(stderr), ["native_cli_build_bindings.py line 244",
                                             "process_proof.py line 4"])

    def test_private_files_are_not_reported(self) -> None:
        with TemporaryDirectory() as directory:
            root = Path(directory).resolve()
            self.assertEqual(summarize(root), ["Managed comparison stopped at input verification"])
            logs = root / "request-owner/logs"
            logs.mkdir(parents=True)
            (root / "managed.stderr").write_text("private environment")
            (logs / "native-cli-build.stderr.raw").write_text("private diagnostics")
            (logs / "native-cli-build.exit.json").touch()
            self.assertEqual(summarize(root), ["Managed comparison stopped at CLI diagnostics"])
