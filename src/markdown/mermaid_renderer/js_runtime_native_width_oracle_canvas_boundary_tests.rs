use super::*;

#[test]
fn raw_v8_canvas_call_rejects_malformed_segments() -> Result<(), String> {
    let calls = actual_v8_calls("native-width-oracle-boundary.js")?;
    let canvas_index = calls
        .iter()
        .position(|call| {
            call["kind"] == "canvas"
                && call["args"]
                    .as_array()
                    .is_some_and(|args| args.len() == CANVAS_SEGMENTED_ARGUMENT_COUNT)
        })
        .ok_or("segmented Canvas call missing")?;
    for malformed in [
        json!(["A", 1]),
        json!(["A", "", "V"]),
        json!(["A"]),
        Value::Null,
        json!("AV"),
    ] {
        assert_canvas_rejection(&calls, canvas_index, malformed);
    }
    Ok(())
}

fn assert_canvas_rejection(calls: &[Value], canvas_index: usize, segments: Value) {
    let mut corrupted = calls.to_vec();
    corrupted[canvas_index]["args"][CANVAS_SEGMENTS_ARGUMENT_INDEX] = segments;
    let rejected = std::panic::catch_unwind(AssertUnwindSafe(|| {
        assert_bridge_widths_match_rust(&corrupted)
    }))
    .map_or(true, |result| result.is_err());
    assert!(rejected, "malformed Canvas segments were accepted");
}
