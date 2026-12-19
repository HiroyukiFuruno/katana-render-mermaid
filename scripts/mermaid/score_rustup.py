"""HTMLとMermaidが同じRustupの実体を記録することをビルド前に確認する。"""
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

from native_cli_shared import rust_tools


def prepare(html: Path, temporary: Path) -> Path:
    root = Path(__file__).resolve().parents[2]
    sys.path.insert(0, str(html / "scripts/release"))
    try:
        import verify_html_performance_evidence as verifier
    finally:
        sys.path.pop(0)
    if Path(verifier.__file__).resolve() != html / "scripts/release/verify_html_performance_evidence.py":
        raise ValueError("Unexpected HTML verifier")
    rustup = shutil.which("rustup")
    if not rustup or Path(rustup).resolve().name != "rustup":
        raise ValueError("Rustup is required for scoring")
    proxies = Path(tempfile.mkdtemp(prefix="mermaid-rustup-", dir=temporary)).resolve()
    env = dict(os.environ, PATH=f"{proxies}{os.pathsep}{os.environ['PATH']}")
    for name in ("cargo", "rustc"):
        # ハードリンクでは実体名がrustupにならず、起動ファイルを本体として記録してしまう。
        launcher = proxies / name
        launcher.symlink_to(Path(rustup).resolve(strict=True))
        selected = Path(subprocess.check_output(
            [rustup, "which", name], text=True, cwd=root, env=env,
        ).strip())
        for owner, resolver in ((root, rust_tools), (html, verifier)):
            tool = resolver.resolve_rust_tool(owner, name, env, cwd=owner)
            if tool.launcher != launcher or tool.executable != selected or not tool.resolution_argv:
                raise ValueError(f"{owner.name} {name} differs from the selected Rustup tool")
    return proxies


if __name__ == "__main__":
    directory = prepare(Path(sys.argv[1]).resolve(strict=True), Path(os.environ["RUNNER_TEMP"]))
    with Path(os.environ["GITHUB_PATH"]).open("a", encoding="utf-8") as output:
        output.write(f"{directory}\n")
