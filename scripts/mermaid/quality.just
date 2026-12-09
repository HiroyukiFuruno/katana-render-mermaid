# 独立承認した入力と保護対象を使い、管理された実ビルド証跡を取得する。
native-cli-build-receipt expected_source expected_source_sha256 protected_registry protected_registry_sha256 cargo_bin rustc_bin runtime=MERMAID_JS:
    python3 scripts/mermaid/produce_native_cli_build_receipt.py --root {{quote(REPO_ROOT)}} --expected-source {{quote(expected_source)}} --expected-source-sha256 {{quote(expected_source_sha256)}} --protected-registry {{quote(protected_registry)}} --protected-registry-sha256 {{quote(protected_registry_sha256)}} --cargo {{quote(cargo_bin)}} --rustc {{quote(rustc_bin)}} --runtime {{quote(join(REPO_ROOT, runtime))}}

# Update official Mermaid reference SVG / PNG
mermaid-reference fixtures output='tmp/krr-mermaid-official':
    bun run scripts/mermaid/diagram-update.ts --fixtures "{{fixtures}}" --output "{{output}}" --markdown-output "{{fixtures}}/official-dark" --theme dark --reference-mode legacyNormalized --reference-scope diagnostic --mermaid-js "{{MERMAID_JS}}" --mermaid-zenuml-js "{{MERMAID_ZENUML_JS}}" --skip-errors

# Generate observed formal strict vendor-original references without rewriting fixture markdown.
mermaid-reference-strict fixtures output=('tmp/krr-mermaid-strict-official/' + file_name(fixtures)) config=MERMAID_RASTER_SESSION_CONFIG config_sha=MERMAID_RASTER_SESSION_CONFIG_SHA:
    python3 scripts/mermaid/produce_raster_process_evidence.py --config {{quote(config)}} --config-sha256 {{quote(config_sha)}} --role official --bun "$(command -v bun)" --fixtures {{quote(fixtures)}} --input {{quote(fixtures)}} --output {{quote(output)}} --fixture-glob '*.md' --mermaid-js {{quote(MERMAID_JS)}} --mermaid-zenuml-js {{quote(MERMAID_ZENUML_JS)}}

# Each locale and the representative set use an independent one-time process config.
mermaid-reference-all en_config en_config_sha ja_config ja_config_sha representative_config representative_config_sha:
    #!/usr/bin/env bash
    set -euo pipefail
    en_config={{quote(en_config)}}
    en_sha={{quote(en_config_sha)}}
    ja_config={{quote(ja_config)}}
    ja_sha={{quote(ja_config_sha)}}
    representative_config={{quote(representative_config)}}
    representative_sha={{quote(representative_config_sha)}}
    for sha in "$en_sha" "$ja_sha" "$representative_sha"; do
        if [[ ! "$sha" =~ ^[0-9a-f]{64}$ ]]; then
            echo "Each Mermaid reference set requires a pinned config SHA-256." >&2
            exit 1
        fi
    done
    if [[ -z "$en_config" || -z "$ja_config" || -z "$representative_config" ||
          "$en_config" == "$ja_config" || "$en_config" == "$representative_config" ||
          "$ja_config" == "$representative_config" ||
          "$en_sha" == "$ja_sha" || "$en_sha" == "$representative_sha" ||
          "$ja_sha" == "$representative_sha" ]]; then
        echo "Each Mermaid reference set requires a different config and SHA-256." >&2
        exit 1
    fi
    export MERMAID_REFERENCE_LOG_DIR={{quote(RUNTIME_UPDATE_LOG_DIR)}}
    mkdir -p "$MERMAID_REFERENCE_LOG_DIR"
    printf '%s\0' en "$en_config" "$en_sha" ja "$ja_config" "$ja_sha" \
        representative "$representative_config" "$representative_sha" |
        xargs -0 -n 3 -P {{quote(FIXTURE_JOBS)}} bash -c '
            slug=$1
            log="$MERMAID_REFERENCE_LOG_DIR/mermaid-reference-$slug.log"
            if just mermaid-reference-strict "tests/fixtures/mermaid/$slug" \
                "tmp/krr-mermaid-strict-official/$slug" "$2" "$3" >"$log" 2>&1; then
                echo "strict mermaid reference passed: $slug (log: $log)"
            else
                echo "strict mermaid reference failed: $slug (log: $log)" >&2
                tail -n 80 "$log" >&2
                exit 1
            fi
        ' _
