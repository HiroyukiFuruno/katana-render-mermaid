# Update official Mermaid reference SVG / PNG
mermaid-reference fixtures output='tmp/krr-mermaid-official':
    bun run scripts/mermaid/diagram-update.ts --fixtures "{{fixtures}}" --output "{{output}}" --markdown-output "{{fixtures}}/official-dark" --theme dark --reference-mode legacyNormalized --reference-scope diagnostic --mermaid-js "{{MERMAID_JS}}" --mermaid-zenuml-js "{{MERMAID_ZENUML_JS}}" --skip-errors

# Generate observed formal strict vendor-original references without rewriting fixture markdown
mermaid-reference-strict fixtures output=('tmp/krr-mermaid-strict-official/' + file_name(fixtures)):
    python3 scripts/mermaid/produce_raster_process_evidence.py --config {{quote(MERMAID_RASTER_SESSION_CONFIG)}} --config-sha256 {{quote(MERMAID_RASTER_SESSION_CONFIG_SHA)}} --role official --bun "$(command -v bun)" --fixtures {{quote(fixtures)}} --input {{quote(fixtures)}} --output {{quote(output)}} --fixture-glob '*.md' --mermaid-js {{quote(MERMAID_JS)}} --mermaid-zenuml-js {{quote(MERMAID_ZENUML_JS)}}

# Update all committed Mermaid reference SVG / PNG fixtures
mermaid-reference-all:
    @set -euo pipefail; \
    mkdir -p "{{RUNTIME_UPDATE_LOG_DIR}}"; \
    printf '%s\n' \
      "tests/fixtures/mermaid/en" \
      "tests/fixtures/mermaid/ja" \
      "tests/fixtures/mermaid/representative" \
      | xargs -P "{{FIXTURE_JOBS}}" -I {} bash -c 'slug=${1#tests/fixtures/mermaid/}; log="{{RUNTIME_UPDATE_LOG_DIR}}/mermaid-reference-${slug//\//-}.log"; if just mermaid-reference-strict "$1" "tmp/krr-mermaid-strict-official/$slug" >"$log" 2>&1; then echo "strict mermaid reference passed: $slug (log: $log)"; else echo "strict mermaid reference failed: $slug (log: $log)" >&2; tail -n 80 "$log" >&2; exit 1; fi' _ {}
