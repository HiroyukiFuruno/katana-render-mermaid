#!/usr/bin/env bash
set -euo pipefail
umask 077
set -C

if (($# != 5)); then
  printf '%s\n' 'usage: score_full.sh CONTROL HTML_OWNER_ROOT HTML_COMMIT MERMAID_COMMIT RUN_LABEL' >&2
  exit 2
fi

raw_control=$1
raw_html_root=$2
control=$raw_control
html_root=$raw_html_root
html_commit=$3
mermaid_commit=$4
run_label=$5
case "$control" in /*) ;; *) exit 2 ;; esac
case "$html_root" in /*) ;; *) exit 2 ;; esac
control=$(cd "$control" && pwd -P)
html_root=$(cd "$html_root" && pwd -P)
[[ "$raw_control" == "$control" && "$raw_html_root" == "$html_root" ]]
[[ "$html_commit" =~ ^[0-9a-f]{40}$ && "$mermaid_commit" =~ ^[0-9a-f]{40}$ ]]
[[ "$run_label" =~ ^mermaid-full-[0-9]+-[0-9]+$ ]]
[[ -d "$control" && -d "$html_root" ]]
control_entries=$(find "$control" -mindepth 1 -maxdepth 1 -print -quit)
[[ -z "$control_entries" ]]
mermaid_root=$(pwd -P)
[[ -f "$mermaid_root/scripts/mermaid/prepare_full_score_evidence.py" ]]
[[ "$(git -C "$html_root" rev-parse --show-toplevel)" == "$html_root" ]]
[[ "$(git -C "$mermaid_root" rev-parse --show-toplevel)" == "$mermaid_root" ]]
[[ "$(git -C "$html_root" rev-parse HEAD)" == "$html_commit" ]]
[[ "$(git -C "$mermaid_root" rev-parse HEAD)" == "$mermaid_commit" ]]

run_logged() {
  local stdout=$1 stderr=$2
  shift 2
  "$@" >"$stdout" 2>"$stderr"
}
python_path=$(python3 -c 'import os,sys; print(os.path.realpath(sys.executable))')
run_logged "$control/html-frame-proof.stdout" "$control/html-frame-proof.stderr" \
  bash -c 'cd "$1" && just html-native-frame-build-proof "$2"' _ "$html_root" "$run_label"
run_logged "$control/official-inputs.stdout" "$control/official-inputs.stderr" \
  bun run scripts/mermaid/prepare-official-full-compare.ts --output "$control/official-inputs" --python "$python_path"
test -s "$control/official-inputs/official-inputs.json"
python3 -B scripts/mermaid/prepare_full_score_evidence.py registry \
  --official-inputs "$control/official-inputs/official-inputs.json" \
  --html-proof "$control/html-frame-proof.stdout" --output "$control/registry.json"
cargo_path=$(rustup which cargo)
rustc_path=$(rustup which rustc)
run_logged "$control/request-info.json" "$control/request-info.stderr" bun run scripts/mermaid/prepare-managed-full-compare-request.ts \
  --official-inputs "$control/official-inputs/official-inputs.json" --html-root "$html_root" \
  --html-proof "$control/html-frame-proof.stdout" --html-commit "$html_commit" \
  --protected-registry "$control/registry.json" --cargo "$cargo_path" --rustc "$rustc_path" \
  --python "$python_path" --output "$control/request-owner" --request "$control/request.json"
request_path=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["path"])' "$control/request-info.json")
request_sha=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["sha256"])' "$control/request-info.json")
if just mermaid-compare-full-managed "$request_path" "$request_sha" >"$control/managed.stdout" 2>"$control/managed.stderr"; then
  :
else
  status=$?
  python3 -B scripts/mermaid/score_failure_location.py "$control" >&2
  exit "$status"
fi
python3 -B scripts/mermaid/prepare_full_score_evidence.py publish-proof \
  --receipt "$control/managed.stdout" --html-commit "$html_commit" \
  --mermaid-commit "$mermaid_commit" --output "$control/public-proof.json"
[[ "$(git -C "$html_root" rev-parse HEAD)" == "$html_commit" ]]
[[ "$(git -C "$mermaid_root" rev-parse HEAD)" == "$mermaid_commit" ]]
