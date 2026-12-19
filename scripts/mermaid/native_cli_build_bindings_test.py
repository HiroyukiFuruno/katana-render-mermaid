from pathlib import Path
import tempfile
import unittest

from native_cli_build_bindings import validate_just
from cargo_capacity_guard_native_cli_observation import file_record, parse_json
from native_cli_control_pins import (
    CONTROL_MANIFEST_NAME, SHARED_PINS, SHARED_PREFIX, control_pins, parse_control_manifest,
)


ROOT = Path(__file__).resolve().parents[2]
PREBUILD_RECIPE = "rust-facts-host-prebuild: capacity-admission rust-facts-host-sources"


class NativeCliBuildBindingsTests(unittest.TestCase):
    def test_admits_the_actual_owner_justfile(self) -> None:
        validate_just(ROOT)

    def test_shared_control_pins_match_the_frozen_install(self) -> None:
        names = parse_control_manifest(parse_json((ROOT / CONTROL_MANIFEST_NAME).read_bytes()))
        owner_paths = [name for name in names if not name.startswith(SHARED_PREFIX)]
        source = [file_record(ROOT / name) for name in (*owner_paths, SHARED_PINS)]
        control_pins(ROOT, source, names)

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
