use super::*;

#[test]
fn receipt_write_failure_retains_output_and_cannot_claim_completion() -> anyhow::Result<()> {
    let fixture = Fixture::new("classDiagram")?;
    let (attestation, input) = fixture.begin_with_captured_input("classDiagram")?;
    fs::write(&fixture.receipt, b"protected old receipt")?;
    assert!(attestation.complete(&input, &unit_output()).is_err());
    assert_eq!(fs::read(&fixture.receipt)?, b"protected old receipt");
    assert!(fixture.output.is_file());
    assert!(fixture.root.is_dir());
    Ok(())
}

#[test]
fn invalid_token_and_relative_paths_are_rejected() -> anyhow::Result<()> {
    let fixture = Fixture::new("classDiagram")?;
    let result = RenderAttestation::begin(
        AttestationPaths {
            input: &fixture.input,
            output: Some(&fixture.output),
            runtime: &fixture.runtime,
            receipt: &fixture.receipt,
        },
        Some("../other-attempt"),
        DiagramInputFormat::DiagramSource,
        b"classDiagram",
    );
    assert!(result.is_err());
    assert!(FileRecord::read(Path::new("relative-input.mmd")).is_err());
    assert!(validate_destination(Path::new("relative-output.svg")).is_err());
    Ok(())
}

#[test]
fn missing_receipt_parent_rejects_attestation_before_creating_output() -> anyhow::Result<()> {
    let fixture = Fixture::new("classDiagram")?;
    let receipt = fixture.root.join("missing-parent").join("receipt.json");
    let result = RenderAttestation::begin(
        AttestationPaths {
            input: &fixture.input,
            output: Some(&fixture.output),
            runtime: &fixture.runtime,
            receipt: &receipt,
        },
        Some("contract-test"),
        DiagramInputFormat::DiagramSource,
        b"classDiagram",
    );
    let error = match result {
        Err(error) => error,
        Ok(_) => anyhow::bail!("missing receipt parent was accepted"),
    };
    assert_eq!(
        error
            .downcast_ref::<std::io::Error>()
            .map(|error| error.kind()),
        Some(std::io::ErrorKind::NotFound)
    );
    assert!(!fixture.output.exists());
    assert!(!receipt.exists());
    assert!(!receipt.with_extension("artifacts").exists());
    Ok(())
}
