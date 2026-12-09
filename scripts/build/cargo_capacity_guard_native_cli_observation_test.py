import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts/mermaid"))
sys.path.insert(0, str(ROOT / "scripts/build"))
from native_cli_shared import install_capacity_import_path

install_capacity_import_path()
from cargo_capacity_guard_native_cli_observation import validate_request_paths


class OwnerBinaryPathTests(unittest.TestCase):
    def setUp(self) -> None:
        storage = tempfile.TemporaryDirectory()
        self.addCleanup(storage.cleanup)
        self.root = Path(storage.name).resolve()
        (self.root / "target/debug").mkdir(parents=True)

    def validate(self, binary: str) -> None:
        validate_request_paths(self.root, {
            "cwd": str(self.root), "target": str(self.root / "target"),
            "binaryPath": str(self.root / binary),
        })

    def test_uses_the_profile_binary_in_the_debug_target(self) -> None:
        self.validate("target/debug/mermaid")

    def test_rejects_the_legacy_krr_binary_location(self) -> None:
        for binary in ("target/debug/krr", "target/mermaid"):
            with self.subTest(binary=binary), self.assertRaisesRegex(RuntimeError, "binaryPath differs"):
                self.validate(binary)


if __name__ == "__main__":
    unittest.main()
