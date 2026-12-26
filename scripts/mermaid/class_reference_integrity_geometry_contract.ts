import { expect, test } from "bun:test";
import { type Element as XmlElement } from "@xmldom/xmldom";
import { inspectClassReference } from "./class-reference-integrity";
import { current, elements, group, mutate, rejects } from "./class_reference_integrity_contract_support";

for (const language of ["ja", "en"] as const) {
  test(`${language} 公式継承fixtureは4box・全5member/6method・3hollow親edgeを持つ`, () => {
    const result = inspectClassReference(current(language), language);
    expect(result.reasons).toEqual([]);
    expect(result.accepted).toBe(true);
    expect(result.nodes).toHaveLength(4);
    expect(result.nodes.flatMap((node) => node.anchors)).toHaveLength(15);
    expect(result.edges).toBe(3);
  });
}

test("同じ壊れたreferenceとcandidateは各々rejectされる", () => {
  const broken = mutate((root) => {
    const nodes = elements(root, "g").filter((element) => group(element, "node"));
    for (const node of nodes) node.setAttribute("transform", "translate(0,0)");
  });
  rejects(broken, "invalid:node-overlap");
  expect([broken, broken].map((svg) => inspectClassReference(svg, "en").accepted)).toEqual([
    false,
    false,
  ]);
});

test("memberを1つ失った同寸法SVGをrejectする", () => {
  const broken = mutate((root) => {
    const members = elements(root, "g").find((element) =>
      group(element, "members-group"),
    ) as XmlElement;
    const text = elements(members, "text")[0] as XmlElement;
    text.parentNode?.removeChild(text);
  });
  rejects(broken, "invalid:content:members-group");
});

test("node outerboxが重なるworld配置をrejectする", () => {
  rejects(
    mutate((root) => {
      const nodes = elements(root, "g").filter((element) => group(element, "node"));
      nodes[1]?.setAttribute("transform", nodes[0]?.getAttribute("transform") ?? "");
    }),
    "invalid:node-overlap",
  );
});

test("親のhollowmarkerを塗りつぶすとrejectする", () => {
  rejects(
    mutate((root) => {
      const edge = elements(root, "path").find(
        (element) => element.getAttribute("data-edge") === "true",
      ) as XmlElement;
      const id = edge.getAttribute("marker-start")?.match(/#([^)]*)/)?.[1];
      const marker = elements(root, "marker").find(
        (element) => element.getAttribute("id") === id,
      ) as XmlElement;
      const shape = Array.from(marker.childNodes).find(
        (child) => child.nodeType === 1,
      ) as XmlElement;
      shape.setAttribute("style", "fill:red !important;stroke-width:2");
    }),
    "invalid:marker-not-hollow",
  );
});

test("親edgeを1本失うとrejectする", () => {
  rejects(
    mutate((root) => {
      const edge = elements(root, "path").find(
        (element) => element.getAttribute("data-edge") === "true",
      ) as XmlElement;
      edge.parentNode?.removeChild(edge);
    }),
    "invalid:edge-count",
  );
});

test("text anchorがboxを出るとrejectする", () => {
  rejects(
    mutate((root) => {
      const label = elements(root, "g").find((element) =>
        group(element, "label-group"),
      ) as XmlElement;
      label.setAttribute("transform", "translate(100000,0)");
    }),
    "invalid:text-anchor-outside",
  );
});

test("累積worldtranslateとpositive scaleは図の相対契約を維持する", () => {
  const svg = mutate((root) => {
    root.setAttribute("transform", "translate(120,-50) scale(2,3)");
  });
  expect(inspectClassReference(svg, "en").reasons).toEqual([]);
  const local = inspectClassReference(current("en"), "en").nodes[0]?.box;
  const world = inspectClassReference(svg, "en").nodes[0]?.box;
  expect(world?.left).toBe((local?.left ?? 0) * 2 + 120);
  expect(world?.top).toBe((local?.top ?? 0) * 3 - 50);
});

test("未知transformは未対応としてrejectする", () => {
  rejects(
    mutate((root) => root.setAttribute("transform", "rotate(10)")),
    "unsupported:transform",
  );
});

test("未知arc edge schemaは未対応としてrejectする", () => {
  rejects(
    mutate((root) => {
      const edge = elements(root, "path").find(
        (element) => element.getAttribute("data-edge") === "true",
      ) as XmlElement;
      edge.setAttribute("d", "M0,0 A20,20 0 0,1 30,30");
    }),
    "unsupported:path-command:A",
  );
});

test("parent endpointがmarker実寸法から外れるとrejectする", () => {
  rejects(
    mutate((root) => {
      const edge = elements(root, "path").find(
        (element) => element.getAttribute("data-edge") === "true",
      ) as XmlElement;
      edge.setAttribute("transform", "translate(0,100000)");
    }),
    "invalid:edge-endpoint",
  );
});

test("child endpointはnode境界から離れるとrejectする", () => {
  rejects(
    mutate((root) => {
      const edge = elements(root, "path").find(
        (element) => element.getAttribute("data-edge") === "true",
      ) as XmlElement;
      edge.setAttribute("d", `${edge.getAttribute("d")} l0,1`);
    }),
    "invalid:edge-endpoint",
  );
});

test("method欠落をmemberとは独立にrejectする", () => {
  rejects(
    mutate((root) => {
      const methods = elements(root, "g").find((element) =>
        group(element, "methods-group"),
      ) as XmlElement;
      const text = elements(methods, "text")[0] as XmlElement;
      text.parentNode?.removeChild(text);
    }),
    "invalid:content:methods-group",
  );
});

test("隠されたmemberの文字列と座標が残ってもrejectする", () => {
  rejects(
    mutate((root) => {
      const members = elements(root, "g").find((element) =>
        group(element, "members-group"),
      ) as XmlElement;
      members.setAttribute("style", "display:none");
    }),
    "invalid:element-invisible",
  );
});

test("親nodeが子の下にある配置をrejectする", () => {
  rejects(
    mutate((root) => {
      const node = elements(root, "g").find((element) => group(element, "node")) as XmlElement;
      node.setAttribute("transform", "translate(0,100000)");
    }),
    "invalid:parent-not-above",
  );
});

test("未対応CSStransformと不正XMLを未対応でrejectする", () => {
  rejects(
    mutate((root) => root.setAttribute("style", "transform:rotate(0deg)")),
    "unsupported:css-transform",
  );
  rejects(current("en").replace("</svg>", "</g>"), "unsupported:xml");
});

test("軸に平行なworldmatrixと色変更は正しい構造を保つ", () => {
  const svg = mutate((root) => {
    root.setAttribute("transform", "matrix(2,0,0,3,120,-50)");
    for (const style of elements(root, "style"))
      style.textContent = (style.textContent ?? "").replace(/#[a-fA-F0-9]{6}\b/g, "#123456");
  });
  expect(inspectClassReference(svg, "en").reasons).toEqual([]);
});
