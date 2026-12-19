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


SCORE = re.compile(
    r"score-check (?:en|ja) (?:reference|product) "
    r"(?:minimum [0-9]{1,3}\.[0-9]{6} accepted [01]|fixture [0-9]{1,2} "
    r"(?:score [0-9]{1,3}\.[0-9]{6}|dimensions [0-9]{1,6}x[0-9]{1,6} [0-9]{1,6}x[0-9]{1,6}))"
)
FRAME = re.compile(r"score-location (en|ja|run|cli) ([a-z0-9_-]+\.ts) ([0-9]{1,5})")
STEPS = ("native-frame-build-proof", "native-render", "candidate-session",
         "raster-process", "comparison-binding", "strict-score")


def diagnostics(stderr: str) -> list[str]:
    result = []
    for line in stderr.splitlines():
        frame = FRAME.fullmatch(line)
        if SCORE.fullmatch(line) or (frame and Path(__file__).with_name(frame[2]).is_file()):
            result.append(line)
    return result


def summarize(control: Path) -> list[str]:
    logs = control / "request-owner/logs"
    producer = logs / "native-cli-build.stderr.raw"
    children = [f"{lang}-{step}" for lang in ("en", "ja") for step in STEPS
                if (logs / f"{lang}-{step}.stderr.raw").is_file()]
    if children:
        stage = "language comparison or final validation"
    elif not logs.is_dir():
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
    managed = control / "managed.stderr"
    for file in (managed, producer, *(logs / f"{key}.stderr.raw" for key in children)):
        if file.is_file() and file.resolve() == file:
            with file.open("rb") as stream:
                stream.seek(max(0, file.stat().st_size - 65536))
                stderr = stream.read().decode("utf-8", errors="replace")
                if file == managed:
                    report.extend(diagnostics(stderr))
                elif file != producer:
                    report.append(f"{file.name.split('.')[0]} stderr bytes {file.stat().st_size}")
                report.extend(locations(stderr))
    return report


if __name__ == "__main__":
    print(*summarize(Path(sys.argv[1])), sep="\n")
