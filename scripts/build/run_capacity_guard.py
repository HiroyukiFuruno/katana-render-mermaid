from pathlib import Path
import sys


_script = Path(__file__).resolve(strict=True)
sys.path.insert(0, str(_script.parents[1] / "mermaid"))
from native_cli_shared import install_capacity_import_path

_shared_build = install_capacity_import_path()
import cargo_capacity_guard

if Path(cargo_capacity_guard.__file__).resolve(strict=True) != _shared_build / "cargo_capacity_guard.py":
    raise RuntimeError("shared capacity guard module origin differs")

if __name__ == "__main__":
    raise SystemExit(cargo_capacity_guard.main(owner_root=_script.parents[2]))
