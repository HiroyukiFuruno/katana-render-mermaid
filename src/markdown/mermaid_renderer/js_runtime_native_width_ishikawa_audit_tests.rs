use super::audit_helpers::assert_ishikawa_svg_metrics_audit;
use super::*;

#[test]
fn svg_metrics_audit_observes_ishikawa_13_01_3() -> Result<(), String> {
    assert_ishikawa_svg_metrics_audit("13-01-3", ISHIKAWA_13_01_3_FIXTURE_MARKDOWN, "図表品質")
}

#[test]
fn svg_metrics_audit_observes_ishikawa_13_02_4() -> Result<(), String> {
    assert_ishikawa_svg_metrics_audit("13-02-4", ISHIKAWA_13_02_4_FIXTURE_MARKDOWN, "ぼやけた写真")
}
