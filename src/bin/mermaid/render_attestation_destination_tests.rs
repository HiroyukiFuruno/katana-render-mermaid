use super::*;

#[test]
fn receipt_binds_actual_input_output_files_and_needs_external_exit() -> anyhow::Result<()> {
    let source = "\nclassDiagram\r\n class 動物  \r\n";
    let fixture = Fixture::new(source)?;
    let (attestation, input) = fixture.begin_with_captured_input(source)?;
    attestation.complete(&input, &unit_output())?;
    let receipt: serde_json::Value = serde_json::from_slice(&fs::read(&fixture.receipt)?)?;
    assert_receipt_identity(&receipt, source);
    assert_artifact_hashes(&receipt)?;
    assert_eq!(fs::read(&fixture.output)?, unit_output().svg.as_bytes());
    assert_eq!(
        fs::read(
            fixture
                .receipt
                .with_extension("artifacts")
                .join("raw-input.bin")
        )?,
        source.as_bytes()
    );
    Ok(())
}

#[test]
fn attestation_rejects_aliased_output_and_receipt() -> anyhow::Result<()> {
    let fixture = Fixture::new("graph TD")?;
    let paths = AttestationPaths {
        input: &fixture.input,
        output: Some(&fixture.output),
        runtime: &fixture.runtime,
        receipt: &fixture.output,
    };
    let error = paths
        .validate()
        .err()
        .ok_or_else(|| anyhow::anyhow!("aliased paths must fail"))?;
    assert!(error.to_string().contains("paths must differ"));
    Ok(())
}

#[test]
fn attestation_rejects_noncanonical_destination_parent() -> anyhow::Result<()> {
    let fixture = Fixture::new("graph TD")?;
    let directory = CanonicalPath::for_comparison(&fixture.root).join("nested");
    fs::create_dir(&directory)?;
    let parent = directory.join("..");
    assert!(parent.is_dir(), "noncanonical parent must exist");
    let destination = parent.join("output.svg");
    let error = super::super::files::validate_destination(&destination)
        .err()
        .ok_or_else(|| anyhow::anyhow!("noncanonical parent must fail"))?;
    assert!(error.to_string().contains("parent must be canonical"));
    assert!(!fixture.output.exists());
    Ok(())
}
