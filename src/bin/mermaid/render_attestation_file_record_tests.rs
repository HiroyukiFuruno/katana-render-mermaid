use super::*;

#[test]
fn attestation_requires_output_path() -> anyhow::Result<()> {
    let fixture = Fixture::new("classDiagram")?;
    let error = match RenderAttestation::begin(
        AttestationPaths {
            input: &fixture.input,
            output: None,
            runtime: &fixture.runtime,
            receipt: &fixture.receipt,
        },
        Some("contract-test"),
        DiagramInputFormat::DiagramSource,
        b"classDiagram",
    ) {
        Err(error) => error,
        Ok(_) => anyhow::bail!("attestation without output path was accepted"),
    };

    assert!(
        error
            .to_string()
            .contains("render attestation requires an output file")
    );
    assert!(!fixture.receipt.exists());
    Ok(())
}

#[test]
fn file_record_rejects_non_regular_and_noncanonical_paths() -> anyhow::Result<()> {
    let fixture = Fixture::new("path validation")?;
    let directory_error = match FileRecord::read(&fixture.root) {
        Err(error) => error,
        Ok(_) => anyhow::bail!("directory accepted as regular file"),
    };
    assert!(
        directory_error
            .to_string()
            .contains("attestation requires regular files")
    );

    let noncanonical = noncanonical_fixture_path(&fixture)?;
    let path_error = match FileRecord::read(&noncanonical) {
        Err(error) => error,
        Ok(_) => anyhow::bail!("noncanonical file path was accepted"),
    };
    assert!(
        path_error
            .to_string()
            .contains("attestation path must be canonical")
    );
    Ok(())
}

fn noncanonical_fixture_path(fixture: &Fixture) -> anyhow::Result<std::path::PathBuf> {
    let child = CanonicalPath::for_comparison(&fixture.root).join("child");
    fs::create_dir(&child)?;
    let path = child.join("..").join("input.mmd");
    assert!(path.is_absolute());
    assert_ne!(
        CanonicalPath::for_comparison(&fs::canonicalize(&path)?),
        CanonicalPath::for_comparison(&path)
    );
    Ok(path)
}

#[test]
fn destination_propagates_other_metadata_errors_and_artifact_directory_must_be_fresh()
-> anyhow::Result<()> {
    let fixture = Fixture::new("destination validation")?;
    let oversized_name = fixture.root.join("x".repeat(300));
    let metadata_error = match validate_destination(&oversized_name) {
        Err(error) => error,
        Ok(()) => anyhow::bail!("overlong destination name was accepted"),
    };
    assert!(metadata_error.downcast_ref::<std::io::Error>().is_some());

    let artifacts = create_artifacts(&fixture.receipt, b"raw source")?;
    assert_eq!(fs::read(artifacts.join("raw-input.bin"))?, b"raw source");
    let duplicate_error = match create_artifacts(&fixture.receipt, b"replacement") {
        Err(error) => error,
        Ok(_) => anyhow::bail!("existing artifact directory was accepted"),
    };
    assert!(
        duplicate_error
            .to_string()
            .contains("attestation artifacts must be fresh")
    );
    assert_eq!(fs::read(artifacts.join("raw-input.bin"))?, b"raw source");
    Ok(())
}
