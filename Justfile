set shell := ["bash", "-uc"]

REPO_ROOT := justfile_directory()
NATIVE_JUST_EXECUTABLE := just_executable()
RTK := env_var_or_default("RTK", `command -v rtk 2> /dev/null || true`)
RTK_PROXY_CMD := if RTK == "" { "" } else { RTK + " proxy " }
JOBS := env_var_or_default("JOBS", "2")
FIXTURE_JOBS := env_var_or_default("FIXTURE_JOBS", JOBS)
RUNTIME_UPDATE_LOG_DIR := env_var_or_default("RUNTIME_UPDATE_LOG_DIR", "tmp/runtime-update-logs")
export TEST_THREADS := env_var_or_default("TEST_THREADS", "2")
export CARGO_BUILD_JOBS := JOBS
export __CARGO_TEMPORARY_BUILD_DIR_NEW_LAYOUT_OPT_OUT := "1"
export RUSTFLAGS := env_var_or_default("RUSTFLAGS", "-D warnings")
export CARGO := env_var_or_default("CARGO", RTK_PROXY_CMD + "cargo")
CARGO_BUILD := "python3 " + quote(REPO_ROOT + "/scripts/build/run_capacity_guard.py") + " --retain-build-profile debug -- " + CARGO
KRR_BIN := env_var_or_default("KRR_BIN", REPO_ROOT + "/target/debug/mermaid" + if os() == "windows" { ".exe" } else { "" })
MERMAID_JS := env_var_or_default("MERMAID_JS", "vendor/mermaid/12.3.0-krr.pr6823.1/mermaid.min.js")
MERMAID_ZENUML_JS := env_var_or_default("MERMAID_ZENUML_JS", "vendor/mermaid-zenuml/1.0.1/mermaid-zenuml.min.js")
export KRR_BUILD_RECEIPT := env_var_or_default("KRR_BUILD_RECEIPT", "")
export MERMAID_RASTER_SESSION_CONFIG := env_var_or_default("MERMAID_RASTER_SESSION_CONFIG", "")
export MERMAID_RASTER_SESSION_CONFIG_SHA := env_var_or_default("MERMAID_RASTER_SESSION_CONFIG_SHA", "")
export MERMAID_RASTER_BINDING_CONFIG := env_var_or_default("MERMAID_RASTER_BINDING_CONFIG", "")
export MERMAID_RASTER_BINDING_CONFIG_SHA := env_var_or_default("MERMAID_RASTER_BINDING_CONFIG_SHA", "")
MERMAID_RASTER_SESSION_CONFIG_EN := env_var_or_default("MERMAID_RASTER_SESSION_CONFIG_EN", "")
MERMAID_RASTER_SESSION_CONFIG_SHA_EN := env_var_or_default("MERMAID_RASTER_SESSION_CONFIG_SHA_EN", "")
MERMAID_RASTER_BINDING_CONFIG_EN := env_var_or_default("MERMAID_RASTER_BINDING_CONFIG_EN", "")
MERMAID_RASTER_BINDING_CONFIG_SHA_EN := env_var_or_default("MERMAID_RASTER_BINDING_CONFIG_SHA_EN", "")
MERMAID_RASTER_SESSION_CONFIG_JA := env_var_or_default("MERMAID_RASTER_SESSION_CONFIG_JA", "")
MERMAID_RASTER_SESSION_CONFIG_SHA_JA := env_var_or_default("MERMAID_RASTER_SESSION_CONFIG_SHA_JA", "")
MERMAID_RASTER_BINDING_CONFIG_JA := env_var_or_default("MERMAID_RASTER_BINDING_CONFIG_JA", "")
MERMAID_RASTER_BINDING_CONFIG_SHA_JA := env_var_or_default("MERMAID_RASTER_BINDING_CONFIG_SHA_JA", "")

source-lines base:
    python3 -B node_modules/katana-render-validation/scripts/source-quality/file_length.py --root . --mode changed --base {{quote(base)}}

source-lines-test:
    python3 -B node_modules/katana-render-validation/scripts/source-quality/file_length_test.py

mermaid-build:
    unset OLDPWD; {{CARGO_BUILD}} build -p katana-render-mermaid

# 所有する依存を更新し、公開済みの描画クレートと共通検証の固定版を維持する。
update:
    #!/usr/bin/env bash
    set -euo pipefail
    rustup update stable
    node_version="$(curl --fail --silent --show-error --location --max-time 60 https://nodejs.org/dist/index.json |
      python3 -c '
    import json, re, sys
    releases = (entry["version"][1:] for entry in json.load(sys.stdin))
    stable = (version for version in releases if re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version))
    print(max(stable, key=lambda version: tuple(map(int, version.split(".")))))
    ')"
    if [[ "$(node --version)" != "v$node_version" ]]; then
      [[ "$(npm exec --yes --package="node@$node_version" -- node --version)" == "v$node_version" ]]
    fi
    # objectの版は共通Rust Factsの固定版と合わせる。
    {{CARGO}} +stable upgrade --incompatible allow --pinned allow \
      --exclude katana-diagram-bridge --exclude katana-js-runtime --exclude katana-render-contract \
      --exclude katana-render-support --exclude katana-svg-engine --exclude object
    {{CARGO}} +stable update
    bun update --latest '!katana-diagram-bridge-scripts' '!katana-render-validation'
    bun install --frozen-lockfile
    printf '%s\n' "$node_version" > .node-version

macos-browser-contract-test:
    bun run --bun node_modules/playwright/cli.js test --config scripts/mermaid/playwright.macos.config.ts

mermaid-browser-geometry-test:
    bun run --bun node_modules/playwright/cli.js test --config scripts/mermaid/playwright.geometry.config.ts

rust-facts-host-prebuild: capacity-admission rust-facts-host-sources
    bun scripts/mermaid/native-cli-rust-facts-host.ts prepare {{quote(REPO_ROOT)}} {{quote(REPO_ROOT + "/tmp/quality/rust-facts-host/current/receipt.json")}}

rust-facts-owner-check: rust-facts-host-prebuild
    bun test --path-ignore-patterns 'tmp/**' ./scripts/mermaid/rust-classic-facts_test.ts

capacity-admission:
    @set -euo pipefail; \
      if [[ ! -e "{{REPO_ROOT}}/tmp/.cargo-capacity-guard-v2.json" ]]; then \
        python3 scripts/build/initialize_ci_capacity_state.py --root "{{REPO_ROOT}}" --repository-reference >&2; \
      fi; \
      python3 scripts/build/run_capacity_guard.py --root "{{REPO_ROOT}}" --target "{{REPO_ROOT}}/target" --state "{{REPO_ROOT}}/tmp/.cargo-capacity-guard-v2.json" --require-capacity --print-json

rust-facts-host-sources:
    @set -o pipefail; {{NATIVE_JUST_EXECUTABLE}} rust-facts-host-metadata {{quote(REPO_ROOT)}} | bun scripts/mermaid/rust-facts-owner-sources.ts {{quote(REPO_ROOT)}}

rust-facts-host-build root=REPO_ROOT:
    @CARGO_TARGET_DIR={{quote(root + "/target")}} {{CARGO_BUILD}} build --locked -p katana-mermaid-rust-facts --bin mathjax_consumer_facts

rust-facts-host-metadata root=REPO_ROOT:
    @CARGO_TARGET_DIR={{quote(root + "/target")}} {{CARGO}} metadata --locked --format-version 1

protected-capacity-admission protected_registry:
    python3 scripts/mermaid/native_cli_build_bindings.py --repo {{quote(REPO_ROOT)}} --protected-registry {{quote(protected_registry)}}

import 'scripts/mermaid/quality.just'
