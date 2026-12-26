import { expect, test } from "bun:test";
import { type Element as XmlElement } from "@xmldom/xmldom";
import { inspectClassReference } from "./class-reference-integrity";
import { elements, group, mutate, rejects } from "./class_reference_integrity_contract_support";

for (const color of [
  "rgb(0deg,0,0)",
  "rgb(0,0,0/1)",
  "hsl(0,0,0)",
  "rgb(0 0 0 1)",
  "rgba(0,,0,1)",
  "rgb(0%,0,0)",
  "rgb(0 0 0 /)",
]) {
  test(`不正functional paint ${color}を可視と認定しない`, () => {
    rejects(
      mutate((root) => {
        const edge = elements(root, "path").find(
          (element) => element.getAttribute("data-edge") === "true",
        ) as XmlElement;
        edge.setAttribute("style", `stroke:none!important;stroke:${color}!important`);
      }),
      "unsupported:color",
    );
  });
}

for (const color of [
  "rgb(0,20,40)",
  "rgba(0,20,40,0.5)",
  "rgb(0 20 40 / 50%)",
  "rgb(0% 20% 40%)",
  "hsl(0,20%,40%)",
  "hsla(0deg,20%,40%,0.5)",
  "hsl(0deg 20% 40% / 50%)",
]) {
  test(`標準functional paint ${color}は特定色に縛らず可視`, () => {
    const svg = mutate((root) => {
      const edge = elements(root, "path").find(
        (element) => element.getAttribute("data-edge") === "true",
      ) as XmlElement;
      edge.setAttribute("style", `STROKE:${color}!IMPORTANT;STROKE-WIDTH:2`);
    });
    expect(inspectClassReference(svg, "en").reasons).toEqual([]);
  });
}

test("大文字DISPLAY:noneも外枠の非表示としてrejectする", () => {
  rejects(
    mutate((root) => {
      const outer = elements(root, "g").find((element) =>
        group(element, "outer-path"),
      ) as XmlElement;
      outer.setAttribute("style", "DISPLAY:none");
    }),
    "invalid:element-invisible",
  );
});

test("大文字STROKE:none!importantも継承線を不可視にする", () => {
  rejects(
    mutate((root) => {
      const edge = elements(root, "path").find(
        (element) => element.getAttribute("data-edge") === "true",
      ) as XmlElement;
      edge.setAttribute("style", "STROKE:none!important");
    }),
    "invalid:edge-invisible-stroke",
  );
});

test("outer path display:NoNeも正規CSS非表示としてrejectする", () => {
  rejects(
    mutate((root) => {
      const outer = elements(root, "g").find((element) =>
        group(element, "outer-path"),
      ) as XmlElement;
      (elements(outer, "path")[0] as XmlElement).setAttribute("style", "display:NoNe!important");
    }),
    "invalid:element-invisible",
  );
});

test("root filter:opacity(0)の描画効果は未対応としてrejectする", () => {
  rejects(
    mutate((root) => root.setAttribute("style", "filter:opacity(0)!important")),
    "unsupported:visibility-effect:filter",
  );
});

for (const method of ["inline", "stylesheet"] as const) {
  test(`継承edge marker-start:none ${method}の実効CSSをrejectする`, () => {
    rejects(
      mutate((root) => {
        const edge = elements(root, "path").find((element) =>
          element.hasAttribute("marker-start"),
        ) as XmlElement;
        if (method === "inline") edge.setAttribute("style", "marker-start:none!important");
        if (method === "stylesheet") {
          const style = elements(root, "style")[0] as XmlElement;
          style.textContent = `${style.textContent ?? ""} path { MARKER-START:none!important; }`;
        }
      }),
      "invalid:marker-reference",
    );
  });
}

test("全文text fillとstrokeがnoneなら文字消失をrejectする", () => {
  rejects(
    mutate((root) => {
      for (const text of elements(root, "text"))
        text.setAttribute("style", "fill:none!important;stroke:none!important");
    }),
    "invalid:text-invisible-paint",
  );
});

test("表示文字tspan全部のopacity:0をrejectする", () => {
  rejects(
    mutate((root) => {
      for (const span of elements(root, "tspan")) span.setAttribute("style", "opacity:0!important");
    }),
    "invalid:element-invisible",
  );
});

test("表示文字tspanのpaint消失をrejectする", () => {
  rejects(
    mutate((root) => {
      for (const span of elements(root, "tspan"))
        span.setAttribute("style", "fill:none!important;stroke:none!important");
    }),
    "invalid:text-invisible-paint",
  );
});

test("ancestor marker noneはedge自身のmarker指定を上書きしない", () => {
  const svg = mutate((root) => {
    const edge = elements(root, "path").find((element) =>
      element.hasAttribute("marker-start"),
    ) as XmlElement;
    (edge.parentNode as XmlElement).setAttribute("style", "marker-start:none!important");
  });
  expect(inspectClassReference(svg, "en").accepted).toBe(true);
});

for (const filter of [
  "drop-shadow(-3px 7px 4px #abcd)",
  "drop-shadow(0 0 transparent)",
  "drop-shadow(9px -2px 1px rgb(20 40 60 / 30%))",
]) {
  test(`sourceを残す標準filter ${filter}は固定値に縛らず支持する`, () => {
    const svg = mutate((root) => root.setAttribute("style", `filter:${filter}!important`));
    expect(inspectClassReference(svg, "en").accepted).toBe(true);
  });
}

for (const filter of [
  "url(#hidden)",
  "drop-shadow(1px 2px black) opacity(0)",
  "drop-shadow(1deg 2px black)",
  "drop-shadow(1px 2px -1px black)",
  "drop-shadow(1px 2px rgb(0deg,0,0))",
  "drop-shadow(1px 2px none)",
]) {
  test(`未対応または不正filter ${filter}はrejectする`, () => {
    rejects(
      mutate((root) => root.setAttribute("style", `filter:${filter}!important`)),
      "unsupported:",
    );
  });
}
