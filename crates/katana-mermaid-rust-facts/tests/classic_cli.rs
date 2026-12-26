use katana_render_rust_facts::profile::{ProfilePath, RustFactsOwnerProfile, SourceLayout};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::BTreeSet;
use std::error::Error;
use std::path::{Path, PathBuf};
use std::process::Command;

#[path = "classic_cli/contract.rs"]
mod classic_cli_contract;
use classic_cli_contract::{EXPECTED_FACTS, verify_fact_ranges};

type TestResult<T = ()> = Result<T, Box<dyn Error>>;

const EXPECTED_INPUTS: &[&str] = &[
    "crates/katana-render-runtime/src/markdown/mermaid_renderer/js_runtime_scripts.rs",
    "crates/katana-render-runtime/src/markdown/mermaid_renderer/js_runtime.rs",
    "crates/katana-render-runtime/src/markdown/diagram_js_runtime.rs",
    "crates/katana-render-runtime/src/v8_script.rs",
    "crates/katana-render-runtime/src/lib.rs",
    "crates/katana-render-runtime/src/markdown/mermaid_renderer/render.rs",
    "crates/katana-render-runtime/src/markdown/runtime_resource_loader.rs",
    "crates/katana-render-runtime/src/renderer/backends/mermaid.rs",
    "crates/katana-render-runtime/src/markdown/mermaid_renderer/render_instance.rs",
    "crates/katana-render-runtime/src/resource_bytes.rs",
    "Cargo.toml",
    "Cargo.lock",
    "crates/kdr-linter/Cargo.toml",
    "katana-js-runtime/src/script_execution.rs",
    "katana-render-mermaid/src/markdown/runtime_resource_loader.rs",
];

fn string_field<'a>(value: &'a Value, key: &str) -> TestResult<&'a str> {
    value
        .get(key)
        .and_then(Value::as_str)
        .ok_or_else(|| format!("missing string field: {key}").into())
}

fn profile_entries(value: &Value, key: &str) -> TestResult<Vec<ProfilePath>> {
    value
        .get(key)
        .and_then(Value::as_array)
        .ok_or_else(|| format!("missing array field: {key}"))?
        .iter()
        .map(|entry| {
            Ok(ProfilePath {
                logical: string_field(entry, "logical")?.to_owned(),
                path: string_field(entry, "path")?.into(),
                sha256: entry
                    .get("sha256")
                    .and_then(Value::as_str)
                    .map(str::to_owned),
            })
        })
        .collect()
}

fn owner_profile() -> TestResult<RustFactsOwnerProfile> {
    let value: Value = serde_json::from_str(include_str!("../owner-inputs.json"))?;
    Ok(RustFactsOwnerProfile {
        package_name: string_field(&value, "packageName")?.into(),
        source_layout: SourceLayout::Split,
        manifest_path: string_field(&value, "manifestPath")?.into(),
        rust_inputs: profile_entries(&value, "rustInputs")?,
        opaque_inputs: profile_entries(&value, "opaqueInputs")?,
        cargo_lock: string_field(&value, "cargoLock")?.into(),
        workspace_manifest: string_field(&value, "workspaceManifest")?.into(),
        linter_manifest: string_field(&value, "linterManifest")?.into(),
    })
}

fn input_path(root: &Path, logical: &str) -> TestResult<PathBuf> {
    RustFactsOwnerProfile::resolve(root, logical)
        .or_else(|_| RustFactsOwnerProfile::manifest_path(root, logical))
        .map_err(|error| error.into())
}

fn sha256(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

#[test]
fn instrumented_cli_runs_classic_analysis_with_embedded_profile() -> TestResult {
    let root = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .canonicalize()?;
    let owner = owner_profile()?;
    RustFactsOwnerProfile::install(owner).map_err(std::io::Error::other)?;
    let output = Command::new(env!("CARGO_BIN_EXE_mathjax_consumer_facts"))
        .args([
            "--mermaid-classic-scripts",
            root.to_str().ok_or("non-UTF8 root")?,
        ])
        .output()?;
    if !output.status.success() {
        return Err(format!(
            "facts launcher failed: {}",
            String::from_utf8_lossy(&output.stderr)
        )
        .into());
    }
    let report: Value = serde_json::from_slice(&output.stdout)?;
    if string_field(&report, "schema")? != "kdr-linter/mermaid-classic-script-facts/v1"
        || string_field(&report, "status")? != "verified"
        || report.get("sourceProofVerified") != Some(&Value::Bool(true))
    {
        return Err("facts report contract failed".into());
    }
    let facts = report
        .get("facts")
        .and_then(Value::as_array)
        .ok_or("facts")?;
    if facts.len() != EXPECTED_FACTS.len() {
        return Err("facts count mismatch".into());
    }
    verify_fact_ranges(&root, facts)?;
    let hashes = report
        .get("inputSha256")
        .and_then(Value::as_object)
        .ok_or("inputSha256")?;
    let expected = EXPECTED_INPUTS.iter().copied().collect::<BTreeSet<_>>();
    if hashes.len() != expected.len() || hashes.keys().any(|key| !expected.contains(key.as_str())) {
        return Err("input hash inventory mismatch".into());
    }
    for logical in EXPECTED_INPUTS {
        let bytes = std::fs::read(input_path(&root, logical)?)?;
        let expected_sha = sha256(&bytes);
        if hashes.get(*logical).and_then(Value::as_str) != Some(expected_sha.as_str()) {
            return Err(format!("input SHA mismatch: {logical}").into());
        }
        RustFactsOwnerProfile::verify_bytes(logical, &bytes).map_err(std::io::Error::other)?;
    }
    Ok(())
}
