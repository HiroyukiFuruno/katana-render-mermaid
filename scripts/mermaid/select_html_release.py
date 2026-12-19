import hashlib
import io
import json
import os
import re
import tarfile
from pathlib import Path
from urllib.request import urlopen

commit = os.environ["REQUESTED_HTML_COMMIT"]
if os.environ["GITHUB_EVENT_NAME"] in {"push", "pull_request"}:
    release_path = Path("scripts/mermaid/full-scoring-html-release.json")
    release = json.loads(release_path.read_text(encoding="utf-8"))
    if (
        not isinstance(release, dict)
        or set(release) != {"crate", "version", "commit", "sha256"}
        or any(not isinstance(value, str) for value in release.values())
        or release["crate"] != "katana-render-html"
        or re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", release["version"]) is None
        or re.fullmatch(r"[0-9a-f]{64}", release["sha256"]) is None
    ):
        raise SystemExit("Invalid HTML crate release pin")
    commit = release["commit"]
    package = f'{release["crate"]}-{release["version"]}'
    index_url = "https://index.crates.io/ka/ta/katana-render-html"
    with urlopen(index_url, timeout=30) as index:
        versions = [json.loads(line) for line in index if line.strip()]
    matches = [entry for entry in versions if entry.get("vers") == release["version"]]
    if len(matches) != 1 or not (
        matches[0].get("name") == release["crate"]
        and matches[0].get("yanked") is False
        and matches[0].get("cksum") == release["sha256"]
    ):
        raise SystemExit("HTML crate release differs from the public registry")
    with urlopen(f'https://static.crates.io/crates/{release["crate"]}/{package}.crate', timeout=30) as archive:
        data = archive.read()
    if hashlib.sha256(data).hexdigest() != release["sha256"]:
        raise SystemExit("Downloaded HTML crate differs from the release pin")
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as archive:
        with archive.extractfile(f"{package}/.cargo_vcs_info.json") as receipt:
            source = json.load(receipt)
    if (
        source.get("path_in_vcs") != ""
        or source.get("git", {}).get("dirty", False) is not False
        or source.get("git", {}).get("sha1") != commit
    ):
        raise SystemExit("HTML crate source differs from the release pin")
if not isinstance(commit, str) or re.fullmatch(r"[0-9a-f]{40}", commit) is None:
    raise SystemExit("An exact HTML owner revision is required")
with Path(os.environ["GITHUB_OUTPUT"]).open("a", encoding="utf-8") as output:
    output.write(f"commit={commit}\n")
