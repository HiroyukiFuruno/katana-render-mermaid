"""非公開ログから既知のソース名と行番号だけを出力する。"""
from pathlib import Path
import re
import sys


SOURCES = (
    "produce_native_cli_build_receipt.py", "native_cli_build_bindings.py",
    "cargo_capacity_guard_native_cli_observation.py", "cargo_capacity_guard.py",
    "native_cli_control_pins.py", "process_proof.py", "rust_tools.py",
    "run_locked_command.py", "local_review_lock.py", "score_native_preflight.py",
)


def locations(stderr: str) -> list[str]:
    result = []
    for source, number in re.findall(r'^  File "[^"\n]*/([^"/]+)", line ([0-9]{1,5}),', stderr, re.M):
        if source in SOURCES:
            result.append(f"{source} line {number}")
    return result[-8:]


def summarize(control: Path) -> list[str]:
    logs = control / "request-owner/logs"
    producer = logs / "native-cli-build.stderr.raw"
    if not logs.is_dir():
        stage = "input verification"
    elif not producer.exists():
        stage = "official baselines or CLI launch"
    elif not (logs / "native-cli-build.exit.json").exists():
        stage = "CLI execution"
    elif producer.stat().st_size:
        stage = "CLI diagnostics"
    else:
        stage = "build receipt or language comparison"
    report = [f"Managed comparison stopped at {stage}"]
    for file in (control / "managed.stderr", producer):
        if file.is_file() and file.resolve() == file:
            with file.open("rb") as stream:
                stream.seek(max(0, file.stat().st_size - 65536))
                report.extend(locations(stream.read().decode("utf-8", errors="replace")))
    return report


if __name__ == "__main__":
    print(*summarize(Path(sys.argv[1])), sep="\n")
