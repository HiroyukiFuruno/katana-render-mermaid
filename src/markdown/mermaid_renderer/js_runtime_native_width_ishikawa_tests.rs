use super::{helpers, oracle::call_text};
use crate::markdown::svg_rasterize::SvgRasterizeOps;
use helpers::render_fixture_with_font_audit;
use serde_json::Value;

const ISHIKAWA_13_01_3_FIXTURE_MARKDOWN: &str =
    include_str!("../../../tests/fixtures/mermaid/ja/13-01-3.md");
const ISHIKAWA_13_02_4_FIXTURE_MARKDOWN: &str =
    include_str!("../../../tests/fixtures/mermaid/ja/13-02-4.md");
const SVG_SIZE_ARG_INDEX: usize = 2;
const SVG_WEIGHT_ARG_INDEX: usize = 3;
const SVG_ITALIC_ARG_INDEX: usize = 4;
#[cfg(target_os = "macos")]
const ISHIKAWA_13_01_3_CHROME_ADVANCE: f32 = 56.0;
#[cfg(target_os = "macos")]
const ISHIKAWA_13_02_4_CHROME_ADVANCE: f32 = 84.0;

#[path = "js_runtime_native_width_ishikawa_audit_helpers.rs"]
mod audit_helpers;
#[path = "js_runtime_native_width_ishikawa_audit_observation_helpers.rs"]
mod audit_observation_helpers;
#[path = "js_runtime_native_width_ishikawa_audit_tests.rs"]
mod audit_tests;
