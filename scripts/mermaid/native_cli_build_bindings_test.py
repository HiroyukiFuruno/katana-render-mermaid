from pathlib import Path
import tempfile
import unittest

from native_cli_build_bindings import validate_just


ROOT = Path(__file__).resolve().parents[2]
PREBUILD_RECIPE = "rust-facts-host-prebuild: capacity-admission rust-facts-host-sources"


class NativeCliBuildBindingsTests(unittest.TestCase):
    def test_admits_the_actual_owner_justfile(self) -> None:
        validate_just(ROOT)

    def test_rejects_removing_either_prebuild_dependency(self) -> None:
        source = (ROOT / "Justfile").read_text(encoding="utf-8")
        self.assertEqual(source.count(PREBUILD_RECIPE), 1)
        for dependency in ("capacity-admission", "rust-facts-host-sources"):
            with self.subTest(dependency=dependency), tempfile.TemporaryDirectory() as temporary:
                root = Path(temporary)
                altered = PREBUILD_RECIPE.replace(f" {dependency}", "")
                (root / "Justfile").write_text(source.replace(PREBUILD_RECIPE, altered), encoding="utf-8")
                with self.assertRaisesRegex(RuntimeError, "fixed Just route differs"):
                    validate_just(root)
