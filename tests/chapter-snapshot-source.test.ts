import { expect, test } from "bun:test";
import { Schema } from "@tiptap/pm/model";
import { chapterSnapshotSource } from "../src/editor/chapter/snapshot-source";

const schema = new Schema({
  nodes: {
    doc: { content: "paragraph+" },
    paragraph: {
      content: "text*",
      attrs: { id: { default: "shared-extension-default" } },
    },
    text: {},
  },
});

test("unopened chapters get deterministic private IDs without rewriting supplied anchors", () => {
  const input = [
    { type: "paragraph", content: [{ type: "text", text: "First" }] },
    {
      type: "paragraph",
      attrs: { id: "authored" },
      content: [{ type: "text", text: "Second" }],
    },
  ];
  const before = JSON.stringify(input);
  const first = chapterSnapshotSource(schema, input, "chapter.2");
  expect(first.eq(chapterSnapshotSource(schema, input, "chapter.2"))).toBe(
    true,
  );
  expect(first.firstChild?.attrs.id).toBe("snapshot-chapter.2-0");
  expect(first.lastChild?.attrs.id).toBe("authored");
  expect(
    chapterSnapshotSource(schema, input, "chapter.3").firstChild?.attrs.id,
  ).not.toBe(first.firstChild?.attrs.id);
  expect(JSON.stringify(input)).toBe(before);
  expect(
    chapterSnapshotSource(schema, input, "other-scope", first).eq(first),
  ).toBe(true);
  const edited = first.type.create(null, [
    first.firstChild!,
    schema.node("paragraph", { id: "authored" }, schema.text("Changed")),
  ]);
  expect(
    chapterSnapshotSource(schema, input, "other-scope", edited).eq(edited),
  ).toBe(false);
  expect(() =>
    chapterSnapshotSource(schema, [{ type: "unknown" }], "chapter.1"),
  ).toThrow("Unsupported");
});

test("capturing legacy grids uses the same native table conversion as opening the editor", () => {
  const tables = new Schema({
    nodes: {
      doc: { content: "table+" },
      table: { content: "tableRow+" },
      tableRow: { content: "tableCell+" },
      tableCell: {
        content: "paragraph+",
        attrs: { colspan: { default: 1 }, rowspan: { default: 1 } },
      },
      paragraph: { content: "text*" },
      text: {},
    },
  });
  const input = [
    {
      type: "grid",
      content: [
        {
          type: "gridRow",
          content: [
            {
              type: "gridCell",
              attrs: { colspan: 2, rowspan: 3 },
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Legacy table text" }],
                },
              ],
            },
          ],
        },
      ],
    },
  ];
  const before = JSON.stringify(input);
  const source = chapterSnapshotSource(tables, input, "chapter");
  expect(source.firstChild?.type.name).toBe("table");
  expect(source.firstChild?.firstChild?.firstChild?.attrs).toMatchObject({
    colspan: 2,
    rowspan: 3,
  });
  expect(source.textContent).toBe("Legacy table text");
  expect(JSON.stringify(input)).toBe(before);
});

const chapterSchema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: {
      group: "block",
      content: "text*",
      attrs: { id: { default: null } },
    },
    heading: {
      group: "block",
      content: "text*",
      attrs: { id: { default: null }, level: { default: 1 } },
    },
    figure: { group: "block", atom: true, attrs: { id: { default: null } } },
    list: {
      group: "block",
      content: "paragraph+",
      attrs: { id: { default: null } },
    },
    text: {},
  },
});

test("snapshot trailing content matches a heading-only editor without changing stored input", () => {
  const input = [
    {
      type: "heading",
      attrs: { id: "title" },
      content: [{ type: "text", text: "Empty chapter" }],
    },
  ];
  const before = JSON.stringify(input);
  const source = chapterSnapshotSource(chapterSchema, input, "chapter.2");
  expect(source.childCount).toBe(2);
  expect(source.lastChild?.type.name).toBe("paragraph");
  expect(source.lastChild?.attrs.id).toBe("snapshot-chapter.2-1");
  expect(source.firstChild?.attrs.id).toBe("title");
  expect(
    source.eq(
      chapterSnapshotSource(
        chapterSchema,
        source.toJSON().content,
        "chapter.2",
      ),
    ),
  ).toBe(true);
  expect(JSON.stringify(input)).toBe(before);
  const presented = chapterSchema.node("doc", null, [
    source.firstChild!,
    chapterSchema.node("paragraph", { id: "live-trailing" }),
  ]);
  expect(
    chapterSnapshotSource(chapterSchema, input, "chapter.2", presented).eq(
      presented,
    ),
  ).toBe(true);
  const changed = chapterSchema.node("doc", null, [
    source.firstChild!,
    chapterSchema.node(
      "paragraph",
      { id: "live-trailing" },
      chapterSchema.text("Unsaved change"),
    ),
  ]);
  expect(
    chapterSnapshotSource(chapterSchema, input, "chapter.2", changed).eq(
      changed,
    ),
  ).toBe(false);
});

test("snapshot trailing normalization preserves every authored blank and final block", () => {
  const blanks = [
    { type: "heading", attrs: { id: "title" } },
    { type: "paragraph", attrs: { id: "blank-one" } },
    { type: "paragraph", attrs: { id: "blank-two" } },
  ];
  const source = chapterSnapshotSource(chapterSchema, blanks, "chapter.3");
  expect(source.childCount).toBe(3);
  expect(source.child(1).attrs.id).toBe("blank-one");
  expect(source.child(2).attrs.id).toBe("blank-two");
  for (const final of [
    { type: "figure", attrs: { id: "last-figure" } },
    {
      type: "list",
      attrs: { id: "last-list" },
      content: [{ type: "paragraph", attrs: { id: "list-item" } }],
    },
  ]) {
    const input = [blanks[0], final];
    const before = JSON.stringify(input);
    const result = chapterSnapshotSource(chapterSchema, input, "chapter.4");
    expect(result.childCount).toBe(3);
    expect(result.child(1).type.name).toBe(final.type);
    expect(result.lastChild?.type.name).toBe("paragraph");
    expect(JSON.stringify(input)).toBe(before);
  }
});
