use super::c4_geometry_observer;
#[path = "js_runtime_scripts_raw_geometry_scripts.rs"]
mod scripts;
use scripts::{RAW_GEOMETRY_DRIVER_PREFIX, RAW_GEOMETRY_DRIVER_SUFFIX};

/* WHY: rawはvendor返値の不変コピーとし、正規化結果から期待形状を作らない。 */
pub(super) fn raw_geometry_driver(
    request: &serde_json::Value,
    config: &serde_json::Value,
    production_entrypoint: bool,
    actor_labels: &[&str],
    metric_labels: &[&str],
) -> String {
    let actor_labels = serde_json::json!(actor_labels);
    let metric_labels = serde_json::json!(metric_labels);
    let body = format!(
        "{RAW_GEOMETRY_DRIVER_PREFIX}{}{RAW_GEOMETRY_DRIVER_SUFFIX}",
        c4_geometry_observer::SOURCE
    );
    format!(
        "(async () => {{const request = {request}; const config = {config}; const productionEntryPoint = {production_entrypoint}; const actorLabels = {actor_labels}; const metricLabels = {metric_labels};\n{body}\n}})();"
    )
}
