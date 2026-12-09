"""Call the canonical shared capacity-state initializer for this owner."""
from __future__ import annotations

import argparse
import sys
from pathlib import Path


_script = Path(__file__).resolve(strict=True)
_shared_build = _script.parents[2] / "node_modules/katana-render-validation/scripts/build"
if not _shared_build.is_dir() or _shared_build.resolve(strict=True) != _shared_build:
    raise RuntimeError("shared capacity guard is not installed at its canonical path")
sys.path.insert(0, str(_shared_build))
try:
    import cargo_capacity_guard_initialization as shared
finally:
    sys.path.pop(0)

if Path(shared.__file__).resolve(strict=True) != _shared_build / "cargo_capacity_guard_initialization.py":
    raise RuntimeError("shared capacity initializer origin differs")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Initialize the canonical owner capacity state")
    parser.add_argument("--root", required=True)
    parser.add_argument("--repository-reference", action="store_true")
    args = parser.parse_args(argv)
    print(shared.initialize(args.root, repository_reference=args.repository_reference))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
