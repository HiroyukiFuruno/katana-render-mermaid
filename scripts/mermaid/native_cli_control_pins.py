from __future__ import annotations

import re
from pathlib import Path

from cargo_capacity_guard import JsonObject, _array, _text


CONTROL_MANIFEST_SCHEMA = "krr-native-cli-managed-control-inputs-v1"
CONTROL_MANIFEST_NAME = "scripts/mermaid/native-cli-managed-control-inputs.json"
SHARED_PREFIX = "node_modules/katana-render-validation/scripts/"
SHARED_PINS = "scripts/mermaid/native-cli-managed-shared-inputs.json"


def guard_code_paths(root: Path) -> tuple[Path, Path, Path]:
    return (
        root / SHARED_PREFIX / "build/cargo_capacity_guard.py",
        root / SHARED_PREFIX / "build/cargo_capacity_guard_lock.py",
        root / "scripts/build/cargo_capacity_guard_native_cli_observation.py",
    )


def parse_control_manifest(value: object) -> tuple[str, ...]:
    import cargo_capacity_guard_native_cli_observation as guard

    manifest = guard.exact(value, {"schema", "control"}, "managed control inventory")
    guard.require(manifest["schema"] == CONTROL_MANIFEST_SCHEMA,
                  "managed control inventory schema differs")
    values = tuple(_text(item, "managed control path")
                   for item in _array(manifest["control"], "managed control paths"))
    guard.require(len(values) == 32 and len(set(values)) == len(values),
                  "managed control inventory is empty or duplicated")
    for name in values:
        parts = name.split("/")
        guard.require(re.fullmatch(r"[A-Za-z0-9_./-]+", name) is not None
                      and not Path(name).is_absolute()
                      and all(part not in {"", ".", ".."} for part in parts),
                      "managed control path is not canonical relative ASCII")
    guard.require(CONTROL_MANIFEST_NAME in values, "managed control inventory omits itself")
    return values


def control_pins(root: Path, source: list[JsonObject], names: tuple[str, ...]) -> list[JsonObject]:
    import cargo_capacity_guard_native_cli_observation as guard

    shared_path = root / SHARED_PINS
    shared_source = guard.file_record(shared_path)
    guard.require(shared_source in source, "shared code pins are outside admitted Git source")
    document = guard.exact(guard.parse_json(shared_path.read_bytes()), {"schema", "files"}, "shared code pins")
    guard.validate_record(shared_source)
    guard.require(document["schema"] == "krr-native-cli-managed-shared-inputs-v1", "shared code pin schema differs")
    files = [guard.exact(item, {"path", "sha256", "size"}, "shared code pin")
             for item in _array(document["files"], "shared code pins")]
    guard.require([row["path"] for row in files] == [name for name in names if name.startswith(SHARED_PREFIX)],
                  "shared code inventory differs")
    shared = {row["path"]: row for row in files}
    source_by_path = {row["path"]: row for row in source}
    records: list[JsonObject] = []
    for name in names:
        path = root / name
        record = guard.file_record(path)
        expected = shared.get(name)
        if expected is not None:
            guard.validate_record({**expected, "path": str(path)}, expected=path)
        else:
            guard.require(source_by_path.get(str(path)) == record, "owner control not admitted")
        records.append(record)
    return records
