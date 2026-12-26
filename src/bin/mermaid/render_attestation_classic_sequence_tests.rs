use super::*;

#[test]
fn normal_and_zenuml_protocols_preserve_raw_strings() -> anyhow::Result<()> {
    for zenuml in [false, true] {
        let value = request_json(zenuml);
        let state = observe(|| {
            request(&value, if zenuml { 5 } else { 4 });
            programs(&value, zenuml);
        })?;
        state.validate(SOURCE)?;
        ensure!(
            state.request.as_deref() == Some(value.as_str()),
            "request bytes differ"
        );
        ensure!(
            state.scripts[0].code.contains("日本語, \"quoted\"\n"),
            "code escaped"
        );
    }
    Ok(())
}

#[test]
fn missing_cache_hit_and_incomplete_evaluation_are_rejected() -> anyhow::Result<()> {
    rejected(observe(|| {})?, "not observed")?;
    let value = request_json(false);
    rejected(observe(|| request(&value, 4))?, "script missing")?;
    rejected(
        observe(|| {
            request(&value, 4);
            script("mermaid-runtime.min.js", "protocol-only");
            script("mermaid.min.js", "protocol-only");
        })?,
        "script incomplete",
    )
}

#[test]
fn wrong_order_duplicate_and_extra_events_are_rejected() -> anyhow::Result<()> {
    let value = request_json(false);
    rejected(
        observe(|| {
            request(&value, 4);
            script("mermaid.min.js", "protocol-only");
        })?,
        "order differs",
    )?;
    rejected(
        observe(|| {
            request(&value, 4);
            request(&value, 4);
        })?,
        "duplicate classic request",
    )?;
    rejected(
        observe(|| {
            request(&value, 4);
            programs(&value, false);
            script("extra.js", "protocol-only");
        })?,
        "extra classic script",
    )
}

#[test]
fn later_valid_event_does_not_clear_first_protocol_error() -> anyhow::Result<()> {
    let value = request_json(false);
    rejected(
        observe(|| {
            script("mermaid.min.js", "out of order");
            request(&value, 4);
        })?,
        "script precedes request",
    )
}

#[test]
fn poisoned_capture_lock_discards_tracing_event() -> anyhow::Result<()> {
    let state = Arc::new(Mutex::new(CaptureState::new()));
    poison_capture_lock(&state)?;

    let subscriber = CaptureSubscriber {
        state: Arc::clone(&state),
    };
    let value = request_json(false);
    tracing::subscriber::with_default(subscriber, || request(&value, 4));
    let mut state = state
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    ensure!(
        state.request.is_none(),
        "event recorded through poisoned lock"
    );
    rejected(
        std::mem::replace(&mut *state, CaptureState::new()),
        "not observed",
    )
}
