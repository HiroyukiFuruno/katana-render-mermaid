use super::super::files::ContentCheck;
use super::super::{FileRecord, create_artifacts, validate_destination};
use super::{AttestationPaths, Fixture, RenderAttestation, unit_output};
use crate::DiagramInputFormat;
use crate::canonical_path::CanonicalPath;
use std::{fs, path::Path};

const ATTESTATION_INPUT_FILES: &[&str] = &[
    "runtime",
    "request-source.mmd",
    "render-input.json",
    "raw-input.bin",
];

#[test]
fn content_verification_keeps_the_callers_rejection_message() -> anyhow::Result<()> {
    const MESSAGE: &str = "file content differs";
    let fixture = Fixture::new("original")?;
    let record = FileRecord::read(&fixture.input)?;
    record.verify_content(b"original", ContentCheck::Hash, MESSAGE)?;
    record.verify_content(b"original", ContentCheck::HashAndSize, MESSAGE)?;
    for check in [ContentCheck::Hash, ContentCheck::HashAndSize] {
        let error = record.verify_content(b"different", check, MESSAGE).err();
        assert_eq!(
            error.as_ref().map(ToString::to_string).as_deref(),
            Some(MESSAGE)
        );
    }
    Ok(())
}

#[test]
fn stale_read_and_existing_destinations_fail_without_overwrite() -> anyhow::Result<()> {
    let fixture = Fixture::new("original")?;
    assert!(fixture.begin("different").is_err());
    fs::write(&fixture.output, b"protected old output")?;
    assert!(fixture.begin("original").is_err());
    assert_eq!(fs::read(&fixture.output)?, b"protected old output");
    assert!(!fixture.receipt.exists());
    Ok(())
}

#[test]
fn runtime_drift_prevents_output_and_success_receipt() -> anyhow::Result<()> {
    let fixture = Fixture::new("classDiagram")?;
    let (attestation, input) = fixture.begin_with_captured_input("classDiagram")?;
    fs::write(&fixture.runtime, b"different unit runtime")?;
    assert!(attestation.complete(&input, &unit_output()).is_err());
    assert!(!fixture.output.exists());
    assert!(!fixture.receipt.exists());
    assert!(fixture.receipt.with_extension("artifacts").exists());
    Ok(())
}

#[test]
fn changed_render_input_snapshot_is_rejected() -> anyhow::Result<()> {
    let fixture = Fixture::new("classDiagram")?;
    let (attestation, input) = fixture.begin_with_captured_input("classDiagram")?;
    fs::write(
        fixture
            .receipt
            .with_extension("artifacts")
            .join("request-source.mmd"),
        b"old unrelated request",
    )?;
    assert!(attestation.complete(&input, &unit_output()).is_err());
    assert!(!fixture.output.exists());
    assert!(!fixture.receipt.exists());
    Ok(())
}

#[test]
fn missing_attestation_inputs_prevent_output_and_receipt() -> anyhow::Result<()> {
    for &name in ATTESTATION_INPUT_FILES {
        let fixture = Fixture::new("classDiagram")?;
        let (attestation, input) = fixture.begin_with_captured_input("classDiagram")?;
        let path = if name == "runtime" {
            fixture.runtime.clone()
        } else {
            fixture.receipt.with_extension("artifacts").join(name)
        };
        fs::remove_file(path)?;
        let error = attestation
            .complete(&input, &unit_output())
            .err()
            .ok_or_else(|| anyhow::anyhow!("missing {name} was accepted"))?;
        assert_eq!(
            error
                .downcast_ref::<std::io::Error>()
                .map(|error| error.kind()),
            Some(std::io::ErrorKind::NotFound),
            "unexpected error for {name}: {error}"
        );
        assert!(!fixture.output.exists(), "output created for {name}");
        assert!(!fixture.receipt.exists(), "receipt created for {name}");
    }
    Ok(())
}

#[path = "render_attestation_receipt_path_tests.rs"]
mod receipt_path_tests;

#[path = "render_attestation_file_record_tests.rs"]
mod file_record_tests;
