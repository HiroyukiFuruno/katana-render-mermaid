use super::super::super::reference_score_tests::{C4_DEPLOYMENT_SOURCE, render_mermaid_svg};
use super::super::{GeometryContract, text};
use crate::resvg::usvg::roxmltree::Document;

const DEPLOYMENT_TITLE: &str = "Deployment diagram for Internet Banking System";

#[test]
fn c4_deployment_rejects_displaced_real_labels() -> Result<(), String> {
    let svg = validated_deployment_svg()?;
    let document = Document::parse(&svg).map_err(|error| error.to_string())?;
    for (name, error) in [
        (
            "[Apple iOS or Android]",
            "deployment labels detached from parent",
        ),
        (DEPLOYMENT_TITLE, "semantic geometry outside viewBox"),
    ] {
        let position = deployment_label(&document, name)?
            .attribute_node("x")
            .ok_or("label x position missing")?;
        let mut displaced = svg.clone();
        displaced.replace_range(position.range_value(), "1000000");
        assert_eq!(
            GeometryContract::deployment(&displaced).err().as_deref(),
            Some(error),
            "{name}"
        );
    }
    Ok(())
}

#[test]
fn c4_deployment_rejects_missing_real_labels() -> Result<(), String> {
    let svg = validated_deployment_svg()?;
    let document = Document::parse(&svg).map_err(|error| error.to_string())?;
    for expected in [
        "Customer's mobile device",
        "[Apple iOS or Android]",
        DEPLOYMENT_TITLE,
    ] {
        let label = deployment_label(&document, expected)?;
        let mut changed = svg.clone();
        changed.replace_range(label.range(), "");
        assert_eq!(
            GeometryContract::deployment(&changed).err().as_deref(),
            Some("semantic element must be unique")
        );
    }
    Ok(())
}

fn deployment_label<'a, 'input>(
    document: &'a Document<'input>,
    expected: &str,
) -> Result<crate::resvg::usvg::roxmltree::Node<'a, 'input>, String> {
    document
        .descendants()
        .find(|node| node.has_tag_name("text") && text(*node) == expected)
        .ok_or_else(|| format!("deployment label missing from original: {expected}"))
}

#[test]
fn c4_deployment_rejects_missing_outer_rectangle() -> Result<(), String> {
    let svg = validated_deployment_svg()?;
    let changed = remove_non_mobile_rectangles(&svg)?;
    assert_eq!(
        GeometryContract::deployment(&changed).err().as_deref(),
        Some("deployment parent geometry missing")
    );
    Ok(())
}

fn remove_non_mobile_rectangles(svg: &str) -> Result<String, String> {
    let document = Document::parse(svg).map_err(|error| error.to_string())?;
    let mobile = document
        .descendants()
        .find(|node| {
            node.attribute("id")
                .is_some_and(|id| id.ends_with("-mobile"))
        })
        .ok_or("mobile container missing")?;
    let inner = mobile
        .children()
        .find(|node| node.has_tag_name("rect"))
        .ok_or("mobile rectangle missing")?;
    let ranges: Vec<_> = document
        .descendants()
        .filter(|node| node.has_tag_name("rect") && *node != inner)
        .map(|node| node.range())
        .collect();
    if ranges.is_empty() {
        return Err("outer rectangles missing from valid SVG".to_owned());
    }
    let mut changed = svg.to_owned();
    for range in ranges.into_iter().rev() {
        changed.replace_range(range, "");
    }
    Ok(changed)
}

fn validated_deployment_svg() -> Result<String, String> {
    let svg = render_mermaid_svg(C4_DEPLOYMENT_SOURCE)?;
    GeometryContract::deployment(&svg)?;
    Ok(svg)
}

#[test]
fn native_ci_selects_the_deployment_regression() -> Result<(), String> {
    let workflow = include_str!("../../../.github/workflows/mermaid-native.yml");
    let case = std::any::type_name_of_val(&c4_deployment_rejects_missing_real_labels);
    let expected = workflow
        .lines()
        .find_map(|line| {
            line.trim()
                .strip_prefix("run: cargo test --locked --lib -- --exact ")
        })
        .ok_or("native CI must select the C4 deployment regression")?;
    assert_eq!(case, format!("{}::{expected}", env!("CARGO_CRATE_NAME")));
    Ok(())
}
