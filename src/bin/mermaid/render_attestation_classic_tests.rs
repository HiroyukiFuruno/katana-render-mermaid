use super::{CaptureState, CaptureSubscriber, TARGET, write_capture};
use anyhow::{Context, ensure};
use serde_json::json;
use std::sync::{Arc, Mutex};
use tempfile::TempDir;

#[path = "render_attestation_classic_incomplete_tests.rs"]
mod incomplete;
#[path = "render_attestation_classic_manifest_write_tests.rs"]
mod manifest_write;
#[path = "render_attestation_classic_typed_fields_tests.rs"]
mod typed_fields;

const SOURCE: &str = "flowchart TD\n  A[日本語] --> B";
const CLASSIC_PROGRAM_COUNT: u64 = 4;
fn request_json(zenuml: bool) -> String {
    json!({"source":SOURCE,"svgId":"protocol-only","theme":"default",
        "background":"white","fill":"white","text":"black","stroke":"black",
        "arrow":"black","diagramType":if zenuml {"zenuml"} else {"flowchart"}})
    .to_string()
}

fn unit_tempdir() -> anyhow::Result<TempDir> {
    let parent = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(
        "../../tmp/quality/mermaid-attestation-classic-capture-implementation-r1/unit-artifacts",
    );
    std::fs::create_dir_all(&parent)?;
    Ok(TempDir::new_in(std::fs::canonicalize(parent)?)?)
}

fn request(value: &str, count: u64) {
    tracing::event!(target: TARGET, tracing::Level::TRACE,
        phase = "request", request_json = value, script_count = count);
}

fn script(name: &str, code: &str) {
    tracing::event!(target: TARGET, tracing::Level::TRACE,
        phase = "script", name = name, code = code);
}

fn complete() {
    tracing::event!(target: TARGET, tracing::Level::TRACE, phase = "complete");
}

fn programs(value: &str, zenuml: bool) {
    for name in [
        "mermaid-runtime.min.js",
        "mermaid.min.js",
        "mermaid-zenuml.min.js",
    ] {
        script(name, "/* protocol-only bytes: 日本語, \"quoted\"\n */");
        complete();
    }
    if zenuml {
        script("zenuml-runtime.min.js", "/* protocol-only ZenUML bytes */");
        complete();
    }
    script(
        "render-mermaid.js",
        &format!("katanaRunMermaidRuntime({value});"),
    );
    complete();
}

fn observe(events: impl FnOnce()) -> anyhow::Result<CaptureState> {
    let state = Arc::new(Mutex::new(CaptureState::new()));
    let subscriber = CaptureSubscriber {
        state: Arc::clone(&state),
    };
    tracing::subscriber::with_default(subscriber, events);
    let mut captured = state
        .lock()
        .map_err(|_| anyhow::anyhow!("protocol lock poisoned"))?;
    Ok(std::mem::replace(&mut *captured, CaptureState::new()))
}

fn rejected(state: CaptureState, reason: &str) -> anyhow::Result<()> {
    let error = state
        .validate(SOURCE)
        .err()
        .context("protocol unexpectedly accepted")?;
    ensure!(
        error.to_string().contains(reason),
        "wrong rejection: {error}"
    );
    Ok(())
}

fn poison_capture_lock(state: &Arc<Mutex<CaptureState>>) -> anyhow::Result<()> {
    let poison_target = Arc::clone(state);
    let poison = std::thread::spawn(move || {
        let _guard = poison_target
            .lock()
            .expect("capture lock must be available before the test poisons it");
        std::panic::resume_unwind(Box::new("poison capture lock for regression"));
    })
    .join();
    ensure!(poison.is_err(), "poisoning thread unexpectedly succeeded");
    Ok(())
}

#[path = "render_attestation_classic_sequence_tests.rs"]
mod classic_sequence_tests;

#[path = "render_attestation_classic_artifact_tests.rs"]
mod classic_artifact_tests;
