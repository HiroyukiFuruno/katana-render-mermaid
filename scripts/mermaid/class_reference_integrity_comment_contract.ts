import { expect, test } from "bun:test";
import { inspectClassReference } from "./class-reference-integrity";
import { nodeCommentSvg, rejects } from "./class_reference_integrity_contract_support";

test("引用属性value内のcomment風literalを削除せず非表示selectorを適用する", () => {
  rejects(
    nodeCommentSvg('.node[data-comment="/*literal*/"]{display:none!important}'),
    "invalid:element-invisible",
  );
});

for (const method of ["inline", "stylesheet"] as const) {
  test(`コメント境界でproperty識別子を結合しない ${method}`, () => {
    const value = "display:none!important;dis/**/play:inline!important";
    rejects(
      nodeCommentSvg(
        method === "stylesheet" ? `.node{${value}}` : "",
        method === "inline" ? value : undefined,
      ),
      "unsupported:css-comment",
    );
  });
  test(`コメント境界でvalue識別子を結合しない ${method}`, () => {
    const value = "display:none!important;display:in/**/line!important";
    rejects(
      nodeCommentSvg(
        method === "stylesheet" ? `.node{${value}}` : "",
        method === "inline" ? value : undefined,
      ),
      "unsupported:css-comment",
    );
  });
  test(`token外コメントも保守未対応として拒否する ${method}`, () => {
    const value = "/*before*/display/**/:/**/none/**/!important/*after*/";
    rejects(
      nodeCommentSvg(
        method === "stylesheet" ? `.node{${value}}` : "",
        method === "inline" ? value : undefined,
      ),
      "unsupported:css-comment",
    );
  });
}

test("selector内コメント境界でclass名を推測して結合しない", () => {
  rejects(nodeCommentSvg(".no/**/de{display:none!important}"), "unsupported:css-comment");
});

test("閉じないコメントはstylesheetを未対応として拒否する", () => {
  rejects(nodeCommentSvg(".node{display:none!important}/*unclosed"), "unsupported:css-comment");
});

test("引用文字列内の偽declarationを分割して採用しない", () => {
  rejects(
    nodeCommentSvg(
      '.node{display:none!important;font-family:"x;display:inline!important;--tail:y"}',
    ),
    "unsupported:css-string",
  );
});

test("escaped quote後のcomment風literalをcommentとして削除しない", () => {
  rejects(
    nodeCommentSvg('.node[data-comment="\\"/*literal*/"]{display:none!important}'),
    "unsupported:css-selector",
  );
});

test("compound selector内コメントを空白へ変換して非表示を見落とさない", () => {
  rejects(
    nodeCommentSvg(".node/**/[data-comment]{display:none!important}"),
    "unsupported:css-comment",
  );
});

test("quote内comment風literalを持つfont metadataはbytesを保持して扱う", () => {
  const result = inspectClassReference(
    nodeCommentSvg('.node{font-family:"font/*literal*/family"}'),
    "en",
  );
  expect(result.reasons).toEqual([]);
  expect(result.accepted).toBe(true);
});
