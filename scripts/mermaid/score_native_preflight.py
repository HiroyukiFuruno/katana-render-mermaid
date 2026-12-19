"""採点用CLIの入力解決とRust解析の事前ビルドを、画像生成から独立して検査する。"""
import json
import os
from pathlib import Path
import secrets
import subprocess
import tempfile
import traceback
from contextlib import contextmanager

from native_cli_build_bindings import construct_bindings
from prepare_full_score_evidence import file_record, protected_file
from produce_native_cli_build_receipt import _capacity_preflight, _prebuild_rust_facts_host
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
    attempt = folder / secrets.token_hex(32)
    attempt.mkdir(mode=0o700)
    tools = selected("cargo"), selected("rustc")
    print("Checking CLI source and tool bindings", flush=True)
    bindings = construct_bindings(root, attempt, manifest, str(pin["sha256"]), registry,
                                  str(file_record(registry)["sha256"]), *tools)
    bindings.snapshot()
    print("Checking capacity admission", flush=True)
    _capacity_preflight(bindings, root, attempt)
    print("Checking Rust facts host", flush=True)
    _prebuild_rust_facts_host(bindings)
    bindings.snapshot()


if __name__ == "__main__":
    repo = Path.cwd().resolve()
    with tempfile.TemporaryDirectory(dir=repo / "tmp", prefix="score-preflight-") as work:
        try:
            with private_stderr(Path(work)):
                run(repo, Path(work))
        except Exception as error:
            print(*locations("".join(traceback.format_tb(error.__traceback__))), sep="\n")
            raise SystemExit("Native score preflight failed") from None
