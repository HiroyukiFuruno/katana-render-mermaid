use super::*;
use crate::markdown::runtime_assets::RuntimeAsset;
use crate::markdown::runtime_resource_loader::RuntimeResourceLoader;

#[path = "render_runtime_change_cache_parent_tests.rs"]
mod cache_parent_tests;
#[path = "render_runtime_change_cache_tests.rs"]
mod cache_tests;

fn svg_root_id(svg: &str) -> TestResult<String> {
    let document = crate::resvg::usvg::roxmltree::Document::parse(svg)?;
    let root = document.root_element();
    if root.tag_name().name() != "svg" {
        return Err("rendered root is not SVG".into());
    }
    let id = root.attribute("id").ok_or("rendered SVG has no ID")?;
    if !id.starts_with("katana-mermaid-svg-") {
        return Err("rendered SVG has an unexpected ID".into());
    }
    Ok(id.to_owned())
}
