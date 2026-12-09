use super::read_mermaid_bundled;
use katana_render_support::runtime_resource_loader::test_support::assert_bundled_resource_shares_the_same_immutable_source;

#[test]
fn bundled_resources_share_the_same_immutable_source() -> std::io::Result<()> {
    let dir = tempfile::tempdir()?;
    let path = dir.path().join("missing");
    assert_bundled_resource_shares_the_same_immutable_source(&path, read_mermaid_bundled)
}
