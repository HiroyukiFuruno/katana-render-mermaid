pub(super) fn fake_mermaid() -> &'static str {
    r#"
globalThis.mermaid = {
  initialize() {},
  registerExternalDiagrams: async (diagrams) => {
    globalThis.__registeredDiagram = diagrams[0].id;
  },
  render: async (id) => {
    const text = globalThis.__registeredDiagram ?? "missing";
    return { svg: `<svg id="${id}"><text>${text}</text></svg>` };
  }
};
"#
}

pub(super) fn fake_mermaid_measuring_svg_without_viewbox() -> &'static str {
    r#"
globalThis.mermaid = {
  initialize() {},
  render: async (id) => {
    globalThis.innerWidth = 800;
    globalThis.innerHeight = 600;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    document.body.appendChild(svg);
    const box = svg.getBoundingClientRect();
    svg.remove();
    return { svg: `<svg id="${id}" viewBox="0 0 800 600"><text>${box.width}:${box.height}</text></svg>` };
  }
};
"#
}

pub(super) fn fake_mermaid_measuring_horizontal_svg_arcs() -> &'static str {
    r#"
globalThis.mermaid = {
  initialize() {},
  render: async (id) => {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M0,15.8358 a108,15.8358 0,0,0 216,0 a108,15.8358 0,0,0 -216,0 l0,90.0019 a108,15.8358 0,0,0 216,0 l0,-90.0019");
    const box = path.getBBox();
    return { svg: `<svg id="${id}"><text>${box.x}:${box.y}:${box.width}:${box.height}</text></svg>` };
  }
};
"#
}

pub(super) fn fake_mermaid_measuring_vertical_svg_arcs() -> &'static str {
    r#"
globalThis.mermaid = {
  initialize() {},
  render: async (id) => {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M0,0 a9.26887261930837,36.825367 0,0,1 0,-73.650734 l225.26887261930838,0 a9.26887261930837,36.825367 0,0,1 0,73.650734 M225.26887261930838,-73.650734 a9.26887261930837,36.825367 0,0,0 0,73.650734 l-225.26887261930838,0");
    const box = path.getBBox();
    return { svg: `<svg id="${id}"><text>${box.x}:${box.y}:${box.width}:${box.height}</text></svg>` };
  }
};
"#
}

pub(super) fn fake_mermaid_measuring_repeated_relative_curves() -> &'static str {
    r#"
globalThis.mermaid = {
  initialize() {},
  render: async (id) => {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M 10 10 c 10 0 20 0 30 0 c 10 0 20 0 30 0");
    const box = path.getBBox();
    return { svg: `<svg id="${id}"><text>${box.x}:${box.y}:${box.width}:${box.height}</text></svg>` };
  }
};
"#
}

pub(super) fn fake_mermaid_measuring_c4_canvas_text() -> &'static str {
    r#"
globalThis.mermaid = {
  initialize() {},
  render: async (id) => {
    const context = document.createElement("canvas").getContext("2d");
    context.font = "10.5px Open Sans, sans-serif";
    const width = context.measureText("[Container: ").width.toFixed(3);
    return { svg: `<svg id="${id}"><text>${width}</text></svg>` };
  }
};
"#
}

pub(super) fn fake_mermaid_measuring_nearest_c4_font_weight() -> &'static str {
    r#"
globalThis.mermaid = {
  initialize() {},
  render: async (id) => {
    const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
    group.style.setProperty("font-weight", "bold");
    const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
    const outer = document.createElementNS("http://www.w3.org/2000/svg", "tspan");
    const inner = document.createElementNS("http://www.w3.org/2000/svg", "tspan");
    outer.style.setProperty("font-size", "14px");
    outer.style.setProperty("font-family", "Open Sans, sans-serif");
    inner.setAttribute("font-weight", "normal");
    inner.textContent = "Banking System F Queue";
    outer.appendChild(inner);
    text.appendChild(outer);
    group.appendChild(text);
    const weight = outer.getComputedTextLength() < 165 ? "normal" : "bold";
    return { svg: `<svg id="${id}"><text>${weight}</text></svg>` };
  }
};
"#
}

pub(super) fn fake_mermaid_with_style_sheet() -> &'static str {
    r#"
globalThis.mermaid = {
  initialize() {},
  render: async (id) => {
    const sheet = new CSSStyleSheet();
    const index = sheet.insertRule(".style-built { fill: red; }", sheet.cssRules.length);
    sheet.cssRules[index].style.setProperty("font-family", "sans-serif");
    if (sheet.cssRules[index].style.length !== 2) throw new Error("missing CSS declarations");
    const theme = new CSSStyleSheet();
    theme.replaceSync(".theme-built { stroke: blue; }");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const tspan = document.createElementNS("http://www.w3.org/2000/svg", "tspan");
    tspan.setAttribute("class", "style-built");
    svg.appendChild(tspan);
    if (svg.querySelectorAll("tspan.style-built").length !== 1) throw new Error("compound selector failed");
    const css = [...sheet.cssRules, ...theme.cssRules].map((rule) => rule.cssText).join("\n");
    return { svg: `<svg id="${id}"><style>${css}</style><text class="style-built">ok</text></svg>` };
  }
};
"#
}

pub(super) fn fake_mermaid_with_descendant_text_anchor() -> &'static str {
    r#"
globalThis.mermaid = {
  initialize() {},
  render: async (id) => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("id", id);
    const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
    style.textContent = `#${id} .flowchart-label text { text-anchor: middle; }`;
    svg.appendChild(style);
    const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
    group.setAttribute("class", "flowchart-label");
    const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
    const tspan = document.createElementNS("http://www.w3.org/2000/svg", "tspan");
    tspan.setAttribute("x", "0");
    tspan.textContent = "Markdown";
    text.appendChild(tspan);
    group.appendChild(text);
    svg.appendChild(group);
    document.body.appendChild(svg);
    const box = text.getBBox();
    svg.remove();
    return { svg: `<svg id="${id}"><text>${box.x}:${box.width}</text></svg>` };
  }
};
"#
}
