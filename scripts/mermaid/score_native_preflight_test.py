import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from unittest import TestCase


class PreflightTest(TestCase):
    def test_just_shell_preserves_the_managed_shell_level(self) -> None:
        # Justの実レシピと同じ複合コマンドで子Pythonに渡る実行環境を確認する。
        result = subprocess.run(
            ["bash", "-uc", """unset OLDPWD; python3 -c 'import os; print(os.environ["SHLVL"])'"""],
            env=dict(os.environ, SHLVL="0"), capture_output=True, check=True,
        )
        self.assertEqual(result.stdout, b"0\n")

    def test_child_stderr_is_private_and_restored_on_failure(self) -> None:
        program = """
from pathlib import Path
import subprocess, sys
from score_native_preflight import private_stderr
try:
    with private_stderr(Path(sys.argv[1])):
        subprocess.run([sys.executable, "-c", "import sys;sys.exit('private')"], check=True)
except subprocess.CalledProcessError:
    print("restored", file=sys.stderr)
"""
        with TemporaryDirectory() as directory:
            result = subprocess.run(
                [sys.executable, "-B", "-c", program, directory], cwd=Path(__file__).parent,
                capture_output=True, check=True,
            )
            self.assertEqual(result.stdout, b"")
            self.assertEqual(result.stderr, b"restored\n")
            self.assertEqual((Path(directory) / "preflight.stderr").read_bytes(), b"private\n")
