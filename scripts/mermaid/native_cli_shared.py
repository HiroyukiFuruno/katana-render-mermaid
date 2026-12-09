from pathlib import Path
import sys


_root = Path(__file__).resolve().parents[2]
_shared = _root / "node_modules/katana-render-validation/scripts"
_scripts = _shared / "native-process"
if not _scripts.is_dir() or _scripts.resolve(strict=True) != _scripts:
    raise RuntimeError("shared native process package is not installed at its canonical path")

sys.path.insert(0, str(_scripts))
try:
    import frozen_binary
    import process_proof
    import rust_tools
finally:
    sys.path.pop(0)

for _module in (frozen_binary, process_proof, rust_tools):
    if Path(_module.__file__).resolve(strict=True) != _scripts / f"{_module.__name__}.py":
        raise RuntimeError(f"shared native process module origin differs: {_module.__name__}")

freeze_binary = frozen_binary.freeze_binary


def install_capacity_import_path() -> Path:
    build = _shared / "build"
    if not build.is_dir() or build.resolve(strict=True) != build:
        raise RuntimeError("shared capacity guard is not installed at its canonical path")
    sys.path.insert(0, str(build))
    return build
