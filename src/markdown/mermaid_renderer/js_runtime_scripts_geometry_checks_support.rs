use super::*;

const VIEW_BOX_COMPONENTS: usize = 4;
pub(super) const VIEW_BOX_WIDTH: usize = 2;
pub(super) const VIEW_BOX_HEIGHT: usize = 3;
pub(super) type SyntheticViewBox = [f64; VIEW_BOX_COMPONENTS];
pub(super) type SyntheticRootAttributes = std::collections::BTreeMap<String, String>;
pub(super) const SYNTHETIC_VARIANT_WIDTH: f64 = 37.0;
pub(super) const SYNTHETIC_VARIANT_HEIGHT: f64 = 23.0;
pub(super) const SYNTHETIC_VARIANT_X: f64 = 7.0;
pub(super) const SYNTHETIC_VARIANT_Y: f64 = 11.0;
pub(super) const SVG_NUMBER_PRECISION: f64 = 1_000_000.0;
pub(super) const NORMALIZED_ORIGIN: f64 = -8.0;
pub(super) const ORIGIN_MATCH_EPSILON: f64 = 0.01;

pub(super) fn assert_fake_svg_geometry_is_source_independent(
    geometries: [String; 2],
    source_variants: [&str; 2],
) -> Result<(), String> {
    assert_fake_svg_geometry_is_source_independent_with_contract(geometries, source_variants, false)
}

pub(super) fn assert_fake_vendor_svg_geometry_is_source_independent(
    geometries: [String; 2],
    source_variants: [&str; 2],
) -> Result<(), String> {
    assert_fake_svg_geometry_is_source_independent_with_contract(geometries, source_variants, true)
}

pub(super) fn assert_fake_svg_geometry_is_source_independent_with_contract(
    geometries: [String; 2],
    source_variants: [&str; 2],
    preserve_vendor_attributes: bool,
) -> Result<(), String> {
    let mut outputs = Vec::new();
    let mut output_boxes = Vec::new();
    for raw in geometries {
        let first = render_fake_svg_for_source(&raw, source_variants[0])?;
        let second = render_fake_svg_for_source(&raw, source_variants[1])?;
        assert_eq!(first, second, "source changed the same raw SVG");
        if preserve_vendor_attributes {
            assert_synthetic_vendor_svg_contract(&raw, &first)?;
        } else {
            assert_synthetic_svg_contract(&raw, &first)?;
        }
        output_boxes.push(
            svg_attribute_value(&first, "viewBox")
                .ok_or("missing viewBox")?
                .to_owned(),
        );
        outputs.push(first);
    }
    assert_ne!(
        output_boxes[0], output_boxes[1],
        "distinct geometry collapsed"
    );
    assert_ne!(outputs[0], outputs[1]);
    Ok(())
}

pub(super) fn assert_synthetic_svg_contract(raw: &str, rendered: &str) -> Result<(), String> {
    assert_synthetic_root_namespace_is_preserved(raw, rendered)?;
    let actual = synthetic_root_attributes(rendered)?;
    assert_eq!(
        actual,
        expected_synthetic_root_attributes(raw)?,
        "root attribute contract"
    );
    assert_eq!(
        synthetic_svg_body(raw)?,
        synthetic_svg_body(rendered)?,
        "unclassified child geometry, attributes, labels and structure must remain byte-exact"
    );
    Ok(())
}

pub(super) fn assert_synthetic_vendor_svg_contract(
    raw: &str,
    rendered: &str,
) -> Result<(), String> {
    assert_synthetic_root_namespace_is_preserved(raw, rendered)?;
    assert_eq!(
        synthetic_root_attributes(raw)?,
        synthetic_root_attributes(rendered)?,
        "vendor root attributes changed"
    );
    assert_eq!(
        synthetic_svg_body(raw)?,
        synthetic_svg_body(rendered)?,
        "vendor child geometry, attributes, labels and structure changed"
    );
    Ok(())
}

pub(super) fn assert_synthetic_root_namespace_is_preserved(
    raw: &str,
    rendered: &str,
) -> Result<(), String> {
    let raw_document =
        crate::resvg::usvg::roxmltree::Document::parse(raw).map_err(|error| error.to_string())?;
    let rendered_document = crate::resvg::usvg::roxmltree::Document::parse(rendered)
        .map_err(|error| error.to_string())?;
    let raw_namespace = raw_document
        .root_element()
        .tag_name()
        .namespace()
        .map(str::to_owned);
    let rendered_namespace = rendered_document
        .root_element()
        .tag_name()
        .namespace()
        .map(str::to_owned);
    if raw_namespace != rendered_namespace {
        return Err(format!(
            "root namespace must remain identical: {raw_namespace:?} != {rendered_namespace:?}"
        ));
    }
    Ok(())
}
