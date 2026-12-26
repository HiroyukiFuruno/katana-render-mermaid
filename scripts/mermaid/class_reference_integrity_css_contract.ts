import { expect, test } from "bun:test";
import { type Element as XmlElement } from "@xmldom/xmldom";
import { inspectClassReference } from "./class-reference-integrity";
import { current, elements, mutate, rejects } from "./class_reference_integrity_contract_support";

test("invalid displayの後置でnoneを覆うCSSは未対応としてrejectする", () => {
  rejects(
    mutate((root) =>
      root.setAttribute("style", "display:none!important;display:made-up!important"),
    ),
    "unsupported:display-value",
  );
});

test("marker shorthandの非表示指定は未対応としてrejectする", () => {
  rejects(
    mutate((root) => {
      const edge = elements(root, "path").find((element) =>
        element.hasAttribute("marker-start"),
      ) as XmlElement;
      edge.setAttribute("style", "marker:none!important");
    }),
    "unsupported:marker-shorthand",
  );
});

for (const property of [
  "d",
  "x",
  "y",
  "dx",
  "dy",
  "width",
  "height",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
]) {
  test(`属性計測に対応しないCSS geometry ${property}はrejectする`, () => {
    rejects(
      mutate((root) => {
        const edge = elements(root, "path").find((element) =>
          element.hasAttribute("marker-start"),
        ) as XmlElement;
        edge.setAttribute(
          "style",
          `${property}:${property === "d" ? 'path("M0 0L0 0")' : "0px"}!important`,
        );
      }),
      `unsupported:css-geometry:${property}`,
    );
  });
}

test("stylesheetが属性path geometryを覆う場合もrejectする", () => {
  rejects(
    mutate((root) => {
      const style = elements(root, "style")[0] as XmlElement;
      style.textContent = `${style.textContent ?? ""} path { d:path("M0 0L0 0")!important; }`;
    }),
    "unsupported:css-geometry:d",
  );
});

for (const target of ["edge", "marker"] as const) {
  test(`${target}の全gapを含む非solid dashはrejectする`, () => {
    rejects(
      mutate((root) => {
        const edge = elements(root, "path").find((element) =>
          element.hasAttribute("marker-start"),
        ) as XmlElement;
        const markerId = edge.getAttribute("marker-start")?.match(/^url\(#([^()]+)\)$/)?.[1];
        const marker = elements(root, "marker").find(
          (element) => element.getAttribute("id") === markerId,
        ) as XmlElement;
        const element =
          target === "edge"
            ? edge
            : ([...elements(marker, "path"), ...elements(marker, "polygon")][0] as XmlElement);
        element.setAttribute(
          "style",
          "stroke-dasharray:0 100000!important;stroke-linecap:butt!important",
        );
      }),
      "unsupported:stroke-nonsolid-dash",
    );
  });
}

for (const dash of ["none", "NoNe", "0", "0,0", "0px 0%", "-0.0 0e0", "0 0 27 0", "9px 0%"]) {
  test(`dasharray ${dash}は標準solid規約として支持する`, () => {
    const svg = mutate((root) => {
      for (const edge of elements(root, "path").filter((element) =>
        element.hasAttribute("marker-start"),
      ))
        edge.setAttribute("style", `stroke-dasharray:${dash}!important`);
      for (const marker of elements(root, "marker"))
        for (const shape of [...elements(marker, "path"), ...elements(marker, "polygon")])
          shape.setAttribute("style", `stroke-dasharray:${dash}!important`);
    });
    expect(inspectClassReference(svg, "en").accepted).toBe(true);
  });
}

for (const declaration of [
  "animation:disappear 1s forwards!important",
  "transition:all 1s!important",
  "vector-effect:non-scaling-stroke!important",
  "font:0px sans-serif!important",
]) {
  test(`実適用の未対応宣言 ${declaration}はrejectする`, () => {
    rejects(
      mutate((root) => root.setAttribute("style", declaration)),
      "unsupported:",
    );
  });
}

test("未使用animationとgeometry selectorをfixture内容へ適用しない", () => {
  const svg = mutate((root) => {
    const style = elements(root, "style")[0] as XmlElement;
    style.textContent = `${style.textContent ?? ""} .unused-structure {animation:disappear 1s;height:0;}`;
  });
  expect(inspectClassReference(svg, "en").accepted).toBe(true);
});

test("非一致selectorの未知後半を早期一致失敗で無視しない", () => {
  rejects(
    mutate((root) => {
      const style = elements(root, "style")[0] as XmlElement;
      style.textContent = `${style.textContent ?? ""} .unused-structure:hover {opacity:0;}`;
    }),
    "unsupported:css-selector",
  );
});

test("SVG animateMotionは未対応schemaとしてrejectする", () => {
  rejects(
    current("en").replace("</svg>", '<animateMotion path="M0 0 L1 1"/></svg>'),
    "unsupported:svg-tag:animateMotion",
  );
});

test("stylesheet PIは未対応外部入力としてrejectする", () => {
  rejects(
    `<?xml-stylesheet type="text/css" href="hidden.css"?>${current("en")}`,
    "unsupported:xml-processing-instruction",
  );
});

test("foreign namespaceのpathは見た目の名前で受け入れない", () => {
  rejects(
    mutate((root) => {
      const edge = elements(root, "path").find((element) =>
        element.hasAttribute("marker-start"),
      ) as XmlElement;
      const document = root.ownerDocument;
      if (!document) throw new Error("fixture document absent");
      const foreign = document.createElementNS("urn:other-svg", "path");
      for (const attribute of Array.from(edge.attributes))
        foreign.setAttribute(attribute.name, attribute.value);
      edge.parentNode?.replaceChild(foreign, edge);
    }),
    "unsupported:svg-namespace",
  );
});

test("未知paint属性を無視しない", () => {
  rejects(
    mutate((root) => root.setAttribute("paint-order", "markers stroke fill")),
    "unsupported:svg-attribute:paint-order",
  );
});

test("全文font-size:0もpaintがあるだけでは合格にしない", () => {
  rejects(
    mutate((root) => {
      for (const text of elements(root, "text"))
        text.setAttribute("style", "font-size:0!important");
    }),
    "unsupported:font-size-positive",
  );
});

for (const property of ["clip-path", "mask", "mask-image"]) {
  test(`CSS ${property}の参照は未対応effectとしてrejectする`, () => {
    rejects(
      mutate((root) => root.setAttribute("style", `${property}:url(#missing-effect)!important`)),
      `unsupported:visibility-effect:${property}`,
    );
  });
}
