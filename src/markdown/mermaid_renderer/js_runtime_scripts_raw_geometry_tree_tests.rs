use xml::reader::{ParserConfig, XmlEvent};
#[path = "js_runtime_scripts_raw_geometry_schema_tests.rs"]
mod schema;
use schema::validate_supported_geometry_events;

#[derive(Debug, PartialEq)]
pub(super) struct RawGeometryNode(pub(super) Vec<XmlEvent>);

pub(super) fn first_geometry_difference(
    expected: &RawGeometryNode,
    actual: &RawGeometryNode,
) -> String {
    for (index, (left, right)) in expected.0.iter().zip(actual.0.iter()).enumerate() {
        if left != right {
            return format!(
                "event {index}: expected {}, actual {}",
                geometry_event_summary(left),
                geometry_event_summary(right)
            );
        }
    }
    if expected.0.len() != actual.0.len() {
        return format!(
            "event count: expected {}, actual {}",
            expected.0.len(),
            actual.0.len()
        );
    }
    "no difference".to_string()
}

fn geometry_event_summary(event: &XmlEvent) -> String {
    match event {
        XmlEvent::StartElement {
            name, attributes, ..
        } => format!(
            "start <{}> attrs={} [{}]",
            name.local_name,
            attributes.len(),
            attributes
                .iter()
                .filter(|attribute| {
                    matches!(
                        attribute.name.local_name.as_str(),
                        "class" | "d" | "text-anchor" | "transform" | "viewBox"
                    )
                })
                .map(|attribute| format!("{}={}", attribute.name.local_name, attribute.value))
                .collect::<Vec<_>>()
                .join(", ")
        ),
        XmlEvent::EndElement { name } => format!("end </{}>", name.local_name),
        XmlEvent::Characters(value) => format!("text {:?}", value),
        other => format!("{:?}", std::mem::discriminant(other)),
    }
}

/* WHY: local名だけに縮めるとnamespaceやPIの描画差が消えるので、完全なXMLイベントを保持する。 */
pub(super) fn raw_geometry_tree(svg: &str) -> Result<RawGeometryNode, String> {
    let mut config = ParserConfig::new()
        .ignore_comments(false)
        .coalesce_characters(false)
        .ignore_root_level_whitespace(false);
    config.allow_multiple_root_elements = false;
    let events = config
        .create_reader(svg.as_bytes())
        .into_iter()
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())?;
    validate_supported_geometry_events(&events)?;
    Ok(RawGeometryNode(events))
}

/* WHY: 色属性の存在を保持し、色token同士の値変更と一般row追加以外は同値化しない。 */
pub(super) fn normalize_permitted_changes(
    raw: &RawGeometryNode,
    processed: &mut RawGeometryNode,
) -> Result<(), String> {
    for (expected, actual) in raw.0.iter().zip(processed.0.iter_mut()) {
        if let (
            XmlEvent::StartElement {
                attributes: left, ..
            },
            XmlEvent::StartElement {
                attributes: right, ..
            },
        ) = (expected, actual)
        {
            normalize_permitted_attributes(left, right)?;
        }
    }
    Ok(())
}

fn normalize_permitted_attributes(
    expected: &[xml::attribute::OwnedAttribute],
    actual: &mut [xml::attribute::OwnedAttribute],
) -> Result<(), String> {
    for actual in actual {
        if let Some(expected) = expected.iter().find(|attr| attr.name == actual.name) {
            normalize_permitted_attribute(expected, actual)?;
        }
    }
    Ok(())
}

fn normalize_permitted_attribute(
    expected: &xml::attribute::OwnedAttribute,
    actual: &mut xml::attribute::OwnedAttribute,
) -> Result<(), String> {
    if expected.name.namespace.is_some() || expected.name.prefix.is_some() {
        return Ok(());
    }
    let name = expected.name.local_name.as_str();
    if name == "class"
        && expected.value == "text-outer-tspan"
        && actual.value == "text-outer-tspan row"
    {
        actual.value.clone_from(&expected.value);
    } else if matches!(name, "fill" | "stroke" | "color") && expected.value != actual.value {
        if !limited_color_token(&expected.value) || !limited_color_token(&actual.value) {
            return Err(format!("unsupported paint change: {name}"));
        }
        actual.value.clone_from(&expected.value);
    }
    Ok(())
}

const SHORT_RGB_HEX_DIGITS: usize = 3;
const RGB_HEX_DIGITS: usize = 6;

fn limited_color_token(value: &str) -> bool {
    if let Some(hex) = value.strip_prefix('#') {
        return matches!(hex.len(), SHORT_RGB_HEX_DIGITS | RGB_HEX_DIGITS)
            && hex.bytes().all(|byte| byte.is_ascii_hexdigit());
    }
    matches!(
        value,
        "black" | "white" | "red" | "green" | "blue" | "gray" | "grey"
    )
}

#[path = "js_runtime_scripts_raw_geometry_tree_comparison_tests.rs"]
mod comparison_tests;
