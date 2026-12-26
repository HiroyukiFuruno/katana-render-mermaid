pub(super) use katana_render_support::metadata::SvgMetadataOps;

#[cfg(test)]
mod tests {
    use super::SvgMetadataOps;

    #[test]
    fn parse_uses_view_box_when_width_height_are_missing() -> Result<(), Box<dyn std::error::Error>>
    {
        let svg = r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"></svg>"#;
        let metadata = SvgMetadataOps::parse(svg)?;
        assert_eq!(metadata.width, 20.0);
        assert_eq!(metadata.height, 10.0);
        Ok(())
    }

    #[test]
    fn parse_handles_empty_svg_and_rejects_missing_size() {
        let empty = SvgMetadataOps::parse(" ");
        assert!(empty.as_ref().is_ok_and(|it| it.width == 0.0));
        assert!(empty.as_ref().is_ok_and(|it| it.view_box.is_empty()));

        let missing = SvgMetadataOps::parse(r#"<svg xmlns="http://www.w3.org/2000/svg"></svg>"#);
        assert!(missing.is_err());

        let invalid_xml = SvgMetadataOps::parse("<svg>");
        assert!(invalid_xml.is_err());
    }
}
