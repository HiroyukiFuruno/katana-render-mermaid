from pathlib import Path
import subprocess
import tempfile
import unittest
import sys
import os


ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts/mermaid/score_full.sh"
ACTION = ROOT / ".github/actions/mermaid-score/action.yml"


class ScoreFullContractTest(unittest.TestCase):
    def test_rejects_invalid_run_label_in_real_script(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary).resolve()
            control = root / "control"
            html = root / "html"
            control.mkdir(mode=0o700)
            html.mkdir()
            result = subprocess.run(
                ["bash", str(SCRIPT), str(control), str(html), "0" * 40, "0" * 40, "invalid"],
                cwd=ROOT,
                capture_output=True,
                check=False,
                text=True,
            )
            self.assertNotEqual(result.returncode, 0)
            self.assertFalse((control / "public-proof.json").exists())

    def test_success_path_handoffs_with_fake_cli(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary).resolve()
            control = root / "control"
            control.mkdir(mode=0o700)
            fake_bin = root / "bin"
            fake_bin.mkdir()
            self._fake(fake_bin / "just", "print('{}')")
            self._fake(fake_bin / "rustup", "print('/bin/sh')")
            self._fake(fake_bin / "bun", """
if 'scripts/mermaid/prepare-official-full-compare.ts' in sys.argv:
    out = Path(sys.argv[sys.argv.index('--output') + 1]); out.mkdir()
    (out / 'official-inputs.json').write_text('{}')
elif 'scripts/mermaid/prepare-managed-full-compare-request.ts' in sys.argv:
    print(json.dumps({'path': str(Path('/tmp/request')), 'sha256': '0' * 64}))
""")
            self._fake(fake_bin / "python3", """
if '-c' in sys.argv:
    code = sys.argv[sys.argv.index('-c') + 1]
    print('/bin/sh' if 'sys.executable' in code else (str(Path('/tmp/request')) if '"path"' in code else '0' * 64))
elif 'prepare_full_score_evidence.py' in ' '.join(sys.argv):
    out = Path(sys.argv[sys.argv.index('--output') + 1]); out.write_text('{}')
""")
            mermaid_commit = subprocess.check_output(
                ['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip()
            env = dict(os.environ, PATH=f'{fake_bin}:{os.environ["PATH"]}')
            result = subprocess.run(
                ["bash", str(SCRIPT), str(control), str(ROOT), mermaid_commit, mermaid_commit,
                 'mermaid-full-1-1'], cwd=ROOT, env=env, capture_output=True, check=False, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            for name in ('html-frame-proof.stdout', 'official-inputs.stdout', 'registry.json',
                         'request-info.json', 'managed.stdout', 'public-proof.json'):
                self.assertTrue((control / name).exists(), name)

    @staticmethod
    def _fake(path: Path, body: str) -> None:
        path.write_text(f'#!{sys.executable}\nimport json, sys\nfrom pathlib import Path\n' + body)
        path.chmod(0o700)

    def test_success_path_passes_each_handoff_to_control_files(self) -> None:
        source = SCRIPT.read_text(encoding="utf-8")
        for output in (
            '"$control/html-frame-proof.stdout"',
            '"$control/official-inputs.stdout"',
            '"$control/registry.json"',
            '"$control/request-info.json"',
            '"$control/managed.stdout"',
            '"$control/public-proof.json"',
        ):
            with self.subTest(output=output):
                self.assertIn(output, source)
        self.assertIn("prepare-official-full-compare.ts", source)
        self.assertIn("prepare-managed-full-compare-request.ts", source)
        self.assertIn("mermaid-compare-full-managed", source)

    def test_action_uses_single_reusable_entrypoint(self) -> None:
        source = ACTION.read_text(encoding="utf-8")
        self.assertIn('bash scripts/mermaid/score_full.sh "$CONTROL" "$HTML_OWNER_ROOT"', source)
