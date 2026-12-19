use super::*;

#[test]
fn bundled_mermaid_runtime_writes_svg_through_public_cli() -> Result<(), Box<dyn std::error::Error>>
{
    let fixture = TempFixture::new()?;
    let input = write_mermaid_input(&fixture)?;
    let output = fixture.path("diagram.svg");
    let result = run_mermaid_render(&input, Some(&output))?;

    assert!(result.status.success(), "{:?}", result);
    assert!(std::fs::read_to_string(output)?.contains("<svg"));
    Ok(())
}

#[test]
fn bundled_zenuml_runtime_writes_svg_through_public_cli() -> Result<(), Box<dyn std::error::Error>>
{
    let fixture = TempFixture::new()?;
    let input = fixture.path("diagram.zenuml");
    let source = format!(
        "zenuml\ntitle CLI Order Service {}\n@Actor Client\nClient.method()",
        std::process::id()
    );
    std::fs::write(&input, source)?;
    let output = fixture.path("diagram.svg");
    let result = run_mermaid_render(&input, Some(&output))?;

    assert!(result.status.success(), "{:?}", result);
    let svg = std::fs::read_to_string(output)?;
    assert!(svg.contains("<svg"));
    assert!(svg.contains("CLI Order Service"));
    Ok(())
}

#[test]
fn empty_mermaid_runtime_override_is_rejected_by_public_cli()
-> Result<(), Box<dyn std::error::Error>> {
    let fixture = TempFixture::new()?;
    let input = write_mermaid_input(&fixture)?;
    let result = Command::new(env!("CARGO_BIN_EXE_mermaid"))
        .env("MERMAID_JS", "")
        .args(["mermaid", "render", "--input"])
        .arg(input)
        .output()?;

    assert!(!result.status.success());
    assert!(String::from_utf8(result.stderr)?.contains("MERMAID_JS is empty"));
    Ok(())
}

#[test]
fn missing_mermaid_input_is_reported_by_public_cli() -> Result<(), Box<dyn std::error::Error>> {
    let fixture = TempFixture::new()?;
    let result = run_mermaid_render(&fixture.path("missing.mmd"), None)?;

    assert!(!result.status.success());
    assert!(String::from_utf8(result.stderr)?.contains("failed to read"));
    Ok(())
}

#[test]
fn mermaid_cli_without_output_writes_svg_to_stdout() -> Result<(), Box<dyn std::error::Error>> {
    let fixture = TempFixture::new()?;
    let input = write_mermaid_input(&fixture)?;
    let result = run_mermaid_render(&input, None)?;

    assert!(result.status.success(), "{:?}", result);
    assert!(String::from_utf8(result.stdout)?.contains("<svg"));
    assert!(!fixture.path("diagram.svg").exists());
    Ok(())
}

#[test]
fn mermaid_cli_reports_output_write_failure() -> Result<(), Box<dyn std::error::Error>> {
    let fixture = TempFixture::new()?;
    let input = write_mermaid_input(&fixture)?;
    let output = fixture.path("missing").join("diagram.svg");
    let result = run_mermaid_render(&input, Some(&output))?;

    assert!(!result.status.success());
    let stderr = String::from_utf8(result.stderr)?;
    assert!(stderr.contains("failed to write"), "{stderr}");
    assert!(!output.exists());
    Ok(())
}
