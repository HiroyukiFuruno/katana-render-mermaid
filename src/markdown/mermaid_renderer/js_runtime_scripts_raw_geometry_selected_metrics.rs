use serde_json::json;

pub(super) fn assert_selected_metrics(
    path: &str,
    metric_labels: &[&str],
    envelope: &serde_json::Value,
) -> Result<(), String> {
    if envelope["svgMetricObservationMode"] != "selected"
        || envelope["svgMetricLabels"] != json!(metric_labels)
    {
        return Err(format!("selected metric mode changed for {path}"));
    }
    let observations = envelope["svgFontMetricObservations"]
        .as_array()
        .ok_or("selected metric observations are not an array")?;
    selected_metric_counts_match(envelope, observations.len(), path)?;
    assert_selected_labels(metric_labels, observations)
}

fn selected_metric_counts_match(
    envelope: &serde_json::Value,
    unique_count: usize,
    path: &str,
) -> Result<(), String> {
    let selected_calls = envelope["selectedMetricCalls"]
        .as_u64()
        .ok_or("selected metric call count is missing")?;
    let duplicate_calls = envelope["selectedMetricDuplicateCalls"]
        .as_u64()
        .ok_or("selected metric duplicate count is missing")?;
    if selected_calls != unique_count as u64 + duplicate_calls {
        return Err(format!("selected metric counts changed for {path}"));
    }
    Ok(())
}

fn assert_selected_labels(
    metric_labels: &[&str],
    observations: &[serde_json::Value],
) -> Result<(), String> {
    for label in metric_labels {
        if !observations.iter().any(|observation| {
            observation["args"]
                .get(0)
                .and_then(serde_json::Value::as_str)
                == Some(*label)
        }) {
            return Err(format!("selected metric label was not observed: {label}"));
        }
    }
    Ok(())
}
