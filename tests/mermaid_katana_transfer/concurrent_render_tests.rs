use super::*;

#[test]
fn concurrent_mermaid_rendering_succeeds_when_runtime_is_available() -> TestResult<()> {
    let _guard = env_guard()?;
    if mermaid_renderer::MermaidBinaryOps::find_mermaid_js()?.is_none() {
        return Ok(());
    }

    let handles = mermaid_sources()
        .into_iter()
        .map(|source| thread::spawn(move || render_svg(source.to_string())))
        .collect::<Vec<_>>();

    for handle in handles {
        let svg = match handle.join() {
            Ok(result) => result?,
            Err(_) => return Err(test_error("Mermaid render thread panicked")),
        };
        assert!(svg.contains("<svg"));
        let dimensions = rasterized_dimensions(&svg)?;
        assert!(dimensions.0 > 0);
        assert!(dimensions.1 > 0);
    }
    Ok(())
}
