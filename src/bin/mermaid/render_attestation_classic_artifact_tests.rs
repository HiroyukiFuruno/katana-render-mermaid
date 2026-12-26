use super::*;

#[test]
fn completion_without_script_and_double_completion_are_rejected() -> anyhow::Result<()> {
    rejected(observe(complete)?, "has no script")?;
    let value = request_json(false);
    rejected(
        observe(|| {
            request(&value, 4);
            script("mermaid-runtime.min.js", "protocol-only");
            complete();
            complete();
        })?,
        "duplicate classic completion",
    )
}

#[test]
fn request_source_schema_and_program_bytes_are_bound() -> anyhow::Result<()> {
    let value = request_json(false);
    let state = observe(|| {
        request(&value, 4);
        programs(&value, false);
    })?;
    ensure!(
        state.validate("different input").is_err(),
        "source substitution accepted"
    );
    let mut state = observe(|| {
        request(&value, 4);
        programs(&value, false);
    })?;
    state.request = Some("{}".into());
    rejected(state, "field count differs")?;
    let mut state = observe(|| {
        request(&value, 4);
        programs(&value, false);
    })?;
    state
        .scripts
        .last_mut()
        .context("last script missing")?
        .code
        .push(' ');
    rejected(state, "request program differs")
}

#[test]
fn foreign_thread_events_are_rejected() -> anyhow::Result<()> {
    let state = observe(|| {
        tracing::dispatcher::get_default(|dispatch| {
            let dispatch = dispatch.clone();
            let thread = std::thread::spawn(move || {
                tracing::dispatcher::with_default(&dispatch, complete);
            });
            assert!(thread.join().is_ok());
        });
    })?;
    rejected(state, "thread differs")
}

#[test]
fn artifact_bytes_are_verified_and_existing_destinations_rejected() -> anyhow::Result<()> {
    let value = request_json(false);
    let state = observe(|| {
        request(&value, 4);
        programs(&value, false);
    })?;
    verify_artifact_bytes_and_reject_existing_destination(&value, state)
}

fn verify_artifact_bytes_and_reject_existing_destination(
    value: &str,
    state: CaptureState,
) -> anyhow::Result<()> {
    let tempdir = unit_tempdir()?;
    let root = tempdir.path();
    let capture = write_capture(root, state, SOURCE)?;
    capture.verify()?;
    ensure!(
        std::fs::read_to_string(root.join("classic-request.json"))? == value,
        "request changed"
    );
    reject_changed_or_overwritten_artifacts(root, value, || capture.verify())
}

fn reject_changed_or_overwritten_artifacts(
    root: &std::path::Path,
    value: &str,
    verify_capture: impl Fn() -> anyhow::Result<serde_json::Value>,
) -> anyhow::Result<()> {
    std::fs::write(root.join("classic-script-00.js"), "changed")?;
    ensure!(verify_capture().is_err(), "changed artifact accepted");
    let state = observe(|| {
        request(value, CLASSIC_PROGRAM_COUNT);
        programs(value, false);
    })?;
    ensure!(
        write_capture(root, state, SOURCE).is_err(),
        "existing artifact overwritten"
    );
    Ok(())
}
