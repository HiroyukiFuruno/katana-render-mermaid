//! katana-render-mermaid: versioned Mermaid/ZenUML renderer candidate.
//!
//! This crate owns the Mermaid and ZenUML rendering responsibility extracted from
//! KatanA. KatanA consumes this candidate through the shared renderer contract.
//!
//! The crate deliberately excludes document export and viewer ownership.
//! It receives already-classified input strings and does not parse Markdown ASTs.
//! HTML, Draw.io, PlantUML, and MathJax ownership remains outside this candidate.

pub use katana_diagram_bridge::private_v8;

pub use katana_svg_engine::{resvg, usvg};

pub mod markdown;
pub mod renderer;
pub mod resource_bytes {
    pub use katana_render_support::resource_bytes::*;
}
pub mod system {
    pub use katana_render_support::process::ProcessService;
}
pub use renderer::{
    MermaidRenderer, RenderError, RenderInput, RenderOutput, Renderer, RuntimePathResolver,
};

pub mod v8_script {
    pub use katana_diagram_bridge::v8_script::ScriptCompiler;
}
