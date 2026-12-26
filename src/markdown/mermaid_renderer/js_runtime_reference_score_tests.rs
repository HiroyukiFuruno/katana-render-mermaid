use super::{MermaidJsRuntimeOps, geometry_contract};
use crate::markdown::color_preset::DiagramColorPreset;
use crate::markdown::runtime_assets::RuntimeAsset;

pub(super) const GIT_GRAPH_SOURCE: &str = "gitGraph
    commit id: \"base\"
    branch feature
    checkout feature
    commit id: \"rust-js\"
    checkout main
    merge feature";

const C4_DYNAMIC_SOURCE: &str = "C4Dynamic
    title Dynamic diagram for API Application
    Container(spa, \"Single Page Application\", \"javascript and react\")
    Container(api, \"API Application\", \"Java and Spring Boot\")
    Rel(spa, api, \"Uses\", \"JSON/HTTPS\")";

const C4_DYNAMIC_SOURCE_JA: &str = "C4Dynamic
    title APIアプリケーションのダイナミック図
    Container(spa, \"シングルページアプリケーション\", \"JavaScript と React\")
    Container(api, \"APIアプリケーション\", \"Java と Spring Boot\")
    Rel(spa, api, \"利用する\", \"JSON/HTTPS\")";

pub(super) const C4_DEPLOYMENT_SOURCE: &str = "C4Deployment
    title Deployment diagram for Internet Banking System
    Deployment_Node(mob, \"Customer's mobile device\", \"Apple iOS or Android\") {
        Container(mobile, \"Mobile App\", \"Xamarin\")
    }";

pub(super) const ARCHITECTURE_SERVICE_ICONS_SOURCE: &str = "architecture-beta
    group api(cloud)[API]

    service db(database)[Database] in api
    service disk1(disk)[Storage] in api
    service disk2(disk)[Storage] in api
    service server(server)[Server] in api

    db:L -- R:server
    disk1:T -- B:server
    disk2:T -- B:db";

#[test]
fn runtime_normalizes_git_graph_browser_bounds() -> Result<(), String> {
    let rendered = render_mermaid_svg(GIT_GRAPH_SOURCE);
    let svg = rendered.as_ref().map_err(|error| error.to_owned())?;
    geometry_contract::GeometryContract::git_graph(svg)?;
    Ok(())
}

#[test]
fn runtime_normalizes_c4_dynamic_browser_bounds() -> Result<(), String> {
    let rendered = render_mermaid_svg(C4_DYNAMIC_SOURCE);
    let svg = rendered.as_ref().map_err(|error| error.to_owned())?;
    geometry_contract::GeometryContract::dynamic(svg, false)?;
    Ok(())
}

#[test]
fn runtime_normalizes_c4_dynamic_relation_positions() -> Result<(), String> {
    let rendered = render_mermaid_svg(C4_DYNAMIC_SOURCE);
    let svg = rendered.as_ref().map_err(|error| error.to_owned())?;
    geometry_contract::GeometryContract::dynamic(svg, false)?;
    Ok(())
}

#[test]
fn runtime_normalizes_c4_dynamic_relation_positions_ja_x_offsets() -> Result<(), String> {
    let rendered = render_mermaid_svg(C4_DYNAMIC_SOURCE_JA);
    let svg = rendered.as_ref().map_err(|error| error.to_owned())?;
    geometry_contract::GeometryContract::dynamic(svg, true)?;
    Ok(())
}

#[test]
fn runtime_normalizes_c4_deployment_browser_position_corrections() -> Result<(), String> {
    let rendered = render_mermaid_svg(C4_DEPLOYMENT_SOURCE);
    let svg = rendered.as_ref().map_err(|error| error.to_owned())?;
    geometry_contract::GeometryContract::deployment(svg)?;
    Ok(())
}

pub(super) fn render_mermaid_svg(source: &str) -> Result<String, String> {
    let mermaid = RuntimeAsset::mermaid();
    mermaid
        .materialize_at(mermaid.materialized_path())
        .and_then(|mermaid_js| {
            MermaidJsRuntimeOps::render(source, &mermaid_js, DiagramColorPreset::dark())
        })
}

#[cfg(target_os = "macos")]
#[test]
fn real_timeline_ex_title_matches_independent_official_view_box() -> Result<(), String> {
    let source = mermaid_fixture_source(oracle::TIMELINE_MARKDOWN)?;
    let (actual, observations) = native_font_observer::render_with_native_font_observations(
        &source,
        DiagramColorPreset::dark(),
    )?;
    let result = assert_view_box_matches(
        &actual,
        oracle::TIMELINE_RAW_VIEW_BOX,
        oracle::TIMELINE_RAW_SOURCE_SHA256,
    );
    result.map_err(|error| format!("{error}; native font observations: {observations}"))
}

#[cfg(target_os = "macos")]
#[test]
fn raw_view_box_comparison_rejects_non_finite_components_and_geometry_drift() -> Result<(), String>
{
    let expected = [0.0, 0.0, 10.0, 20.0];
    let source = oracle::TIMELINE_RAW_SOURCE_SHA256;
    let svg = |component: &str| format!(r#"<svg viewBox="0 0 {component} 20"/>"#);
    assert_view_box_matches(&svg("10.01"), expected, source)?;
    for component in ["10.25", "NaN", "inf"] {
        let error = assert_view_box_matches(&svg(component), expected, source)
            .err()
            .ok_or_else(|| format!("invalid viewBox component {component} was accepted"))?;
        assert!(error.contains("component 2 differs") && error.contains(source));
    }
    let mut invalid_reference = expected;
    invalid_reference[2] = f64::NAN;
    assert!(assert_view_box_matches(&svg("10"), invalid_reference, source).is_err());
    Ok(())
}

#[path = "js_runtime_reference_score_geometry_boundary_tests.rs"]
mod geometry_boundary_tests;
#[cfg(target_os = "macos")]
#[path = "js_runtime_native_font_observer.rs"]
mod native_font_observer;
#[path = "js_runtime_reference_score_oracle.rs"]
mod oracle;
#[cfg(target_os = "macos")]
pub(super) use oracle::SVG_DOM_PLACEMENT_SCALE;

#[cfg(target_os = "macos")]
pub(super) use native_font_observer::render_with_native_font_observations;
#[cfg(target_os = "macos")]
pub(super) use oracle::{assert_view_box_matches, mermaid_fixture_source};

#[path = "js_runtime_reference_score_architecture_tests.rs"]
mod architecture_tests;
#[path = "js_runtime_reference_score_font_tests.rs"]
mod font_tests;
