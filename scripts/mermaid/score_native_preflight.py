"""採点用CLIのビルドと証跡を画像生成から独立して検査する。"""
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import traceback
from contextlib import contextmanager

from prepare_full_score_evidence import file_record, protected_file
from produce_native_cli_build_receipt import produce
from score_failure_location import locations


@contextmanager
def private_stderr(folder: Path):
    # 子プロセスが継承する標準エラーもジョブ専用の一時領域に閉じ込める。
    with (folder / "preflight.stderr").open("xb") as log:
        original = os.dup(2)
        try:
            os.dup2(log.fileno(), 2)
            yield
        finally:
            try:
                os.dup2(original, 2)
            finally:
                os.close(original)


def selected(name: str) -> Path:
    return Path(subprocess.check_output(["rustup", "which", name], text=True).strip())


def run(root: Path, folder: Path) -> None:
    manifest = folder / "source.json"
    with manifest.open("xb") as stream:
        subprocess.run(["bun", "run", "scripts/mermaid/native-source-manifest.ts", "--root", root],
                       stdout=stream, check=True)
    registry = folder / "registry.json"
    pin = file_record(manifest)
    with registry.open("x") as stream:
        json.dump({"schema": "krr-protected-refs-successor-v1", "physicalRefCount": 1,
                   "refs": [protected_file(pin)]}, stream)
    script = ["bun", "run", "scripts/mermaid/score-native-preflight.ts"]
    runtime = Path(subprocess.check_output([*script, "runtime"], text=True).strip())
    print("Building the managed CLI", flush=True)
    receipt = produce(root, manifest, str(pin["sha256"]), registry, str(file_record(registry)["sha256"]),
                      selected("cargo"), selected("rustc"), runtime)
    if (receipt.parent.parent != root / "tmp/native-cli-managed-build" or receipt.name != "receipt.json"
            or not re.fullmatch("[0-9a-f]{64}", receipt.parent.name) or receipt.resolve(strict=True) != receipt):
        raise ValueError("Unexpected CLI receipt location")
    try:
        print("Checking the frozen binary and source bindings", flush=True)
        subprocess.run([*script, "verify", receipt, manifest], check=True, stdout=subprocess.DEVNULL)
    finally:
        shutil.rmtree(receipt.parent)


if __name__ == "__main__":
    repo = Path.cwd().resolve()
    with tempfile.TemporaryDirectory(dir=repo / "tmp", prefix="score-preflight-") as work:
        try:
            with private_stderr(Path(work)):
                run(repo, Path(work))
        except Exception as error:
            print(*locations("".join(traceback.format_tb(error.__traceback__))), sep="\n")
            raise SystemExit("Native score preflight failed") from None
