"""正式採点の保護対象を結び付け、公開可能な結果だけを書き出す。"""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
import re
import sys

from native_cli_shared import install_capacity_import_path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "build"))
install_capacity_import_path()
from cargo_capacity_guard_native_cli_observation import canonical, file_record, parse_json, protected_identity


def json_object(value: object) -> dict[str, object]:
    if not isinstance(value, dict):
        raise ValueError("full-score evidence must be a JSON object")
    return value


def read_object(path: str) -> dict[str, object]:
    return json_object(parse_json(canonical(path, regular=True).read_bytes()))


def text(value: object) -> str:
    if not isinstance(value, str) or not value:
        raise ValueError("full-score evidence is missing a required text field")
    return value


def sha256(value: object) -> str:
    digest = text(value)
    if re.fullmatch(r"[0-9a-f]{64}", digest) is None:
        raise ValueError("full-score evidence has an invalid SHA-256")
    return digest


def protected_file(pin: object) -> dict[str, object]:
    row = json_object(pin)
    path = canonical(text(row["path"]), regular=True)
    stamp = path.stat()
    return protected_identity({"path": str(path), "sha256": sha256(row["sha256"]),
                               "size": stamp.st_size, "dev": stamp.st_dev,
                               "ino": stamp.st_ino, "mode": stamp.st_mode})


def registry(official_inputs: str, html_proof: str) -> dict[str, object]:
    official = read_object(official_inputs)
    html = read_object(html_proof)
    if set(official) != {"en", "ja"} or html.get("schema") != "krr-html-candidate-build-proof-result-v1" \
            or html.get("buildProofValidated") is not True:
        raise ValueError("full-score registry requires both official lanes and validated HTML build proof")
    pinned_inputs = [html[name] for name in ("bundleManifest", "candidateBuildArtifact", "candidateProbeBinary")]
    for language in ("en", "ja"):
        lane = json_object(official[language])
        pinned_inputs.extend(lane[name] for name in ("officialTemplate", "officialReceipt", "officialProcessEvidence"))
        if "officialLayerPlan" in lane:
            plan_pin = json_object(lane["officialLayerPlan"])
            pinned_inputs.append(plan_pin)
            protected_file(plan_pin)
            plan = read_object(text(plan_pin["path"]))
            if plan.get("fresh") is not None:
                fresh = json_object(json_object(plan["fresh"])["role"])
                pinned_inputs.extend([
                    lane["officialFreshTemplate"],
                    {"path": fresh["receiptPath"], "sha256": fresh["receiptSha256"]},
                    {"path": fresh["processEvidencePath"], "sha256": fresh["processEvidenceSha256"]},
                ])
    refs = [protected_file(pin) for pin in pinned_inputs]
    if len({text(ref["path"]) for ref in refs}) != len(refs):
        raise ValueError("full-score protected files must have distinct canonical paths")
    return {"schema": "krr-protected-refs-successor-v1", "physicalRefCount": len(refs), "refs": refs}


def language_summary(rows: object) -> list[dict[str, object]]:
    if not isinstance(rows, list) or len(rows) != 2:
        raise ValueError("full-score runner did not return two language results")
    languages = {text(json_object(row)["language"]): json_object(row) for row in rows}
    result: list[dict[str, object]] = []
    for language, count in (("en", 59), ("ja", 58)):
        row = languages[language]
        score = row.get("minimumScore")
        if (row.get("accepted") is not True or row.get("fixtureCount") != count
                or isinstance(score, bool) or not isinstance(score, (int, float))
                or not math.isfinite(score)):
            raise ValueError("full-score language result is incomplete")
        result.append({"language": language, "fixtureCount": count, "minimumScore": score})
    return result


def publish_proof(launcher_receipt: str, mermaid_commit: str, html_commit: str) -> dict[str, object]:
    if any(re.fullmatch(r"[0-9a-f]{40}", commit) is None for commit in (mermaid_commit, html_commit)):
        raise ValueError("full-score proof requires exact Mermaid and HTML revisions")
    launcher = read_object(launcher_receipt)
    if set(launcher) != {"accepted", "receipt"} or launcher["accepted"] is not True:
        raise ValueError("full-score launcher did not accept the comparison")
    receipt_path = canonical(text(launcher["receipt"]), regular=True)
    if receipt_path.name != "receipt.json":
        raise ValueError("full-score launcher did not return its managed receipt")
    before = file_record(receipt_path)
    receipt = read_object(str(receipt_path))
    if (receipt.get("schema") != "krr-mermaid-managed-full-run-v1" or receipt.get("status") != "completed"
            or receipt.get("diagnosticOnly") is not False or receipt.get("accepted") is not True
            or receipt.get("acceptance") != {"R01": True, "R02": True} or receipt.get("error") is not None):
        raise ValueError("full-score managed receipt did not accept both formal checks")
    languages = language_summary(receipt["languages"])
    source = json_object(receipt["source"])
    request_pin = json_object(receipt["request"])
    request_path = canonical(text(request_pin["path"]), regular=True)
    request_record = file_record(request_path)
    request = read_object(str(request_path))
    request_languages = json_object(request["languages"])
    if (request.get("schema") != "krr-mermaid-managed-full-run-request-v1"
            or request_record["sha256"] != sha256(request_pin["sha256"])
            or file_record(request_path) != request_record
            or set(request_languages) != {"en", "ja"}):
        raise ValueError("full-score receipt does not bind the original request")
    for language in ("en", "ja"):
        capture = json_object(json_object(request_languages[language])["nativeFrameCapture"])
        if json_object(capture["buildProof"]).get("sourceHead") != html_commit:
            raise ValueError("full-score request used a different HTML revision")
    if file_record(receipt_path) != before:
        raise ValueError("full-score receipt changed during observation")
    return {"schema": "krr-mermaid-owner-full-score-v1", "mermaidCommit": mermaid_commit,
            "htmlCommit": html_commit, "receiptSha256": sha256(before["sha256"]),
            "sourceDigest": sha256(source["digest"]), "languages": languages}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    subcommands = parser.add_subparsers(dest="command", required=True)
    registry_command = subcommands.add_parser("registry")
    registry_command.add_argument("--official-inputs", required=True)
    registry_command.add_argument("--html-proof", required=True)
    registry_command.add_argument("--output", required=True)
    proof_command = subcommands.add_parser("publish-proof")
    proof_command.add_argument("--receipt", required=True)
    proof_command.add_argument("--mermaid-commit", required=True)
    proof_command.add_argument("--html-commit", required=True)
    proof_command.add_argument("--output", required=True)
    args = parser.parse_args()
    try:
        value = (registry(args.official_inputs, args.html_proof) if args.command == "registry"
                 else publish_proof(args.receipt, args.mermaid_commit, args.html_commit))
        destination = canonical(args.output)
        canonical(str(destination.parent))
        with destination.open("x", encoding="utf-8") as output:
            json.dump(value, output, sort_keys=True)
            output.write("\n")
    except (KeyError, ValueError, OSError, RuntimeError):
        raise SystemExit("Mermaid full-score evidence rejected its input or output.")


if __name__ == "__main__":
    main()
