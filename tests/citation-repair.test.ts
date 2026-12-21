import { expect, test } from "bun:test";
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { history, redo, undo } from "@tiptap/pm/history";
import {
  chapterCitationLocations,
  citationRepairTransaction,
} from "../src/editor/extensions/citation/repair";

const schema = new Schema({
  nodes: {
    doc: { content: "paragraph+" },
    paragraph: { content: "inline*" },
    text: { group: "inline" },
    cite: {
      inline: true, atom: true, group: "inline",
      attrs: { id: {}, cite: {}, citeA: { default: false }, manual: { default: false } },
    },
  },
  marks: { em: {} },
});
const replacement = { key: "new", bib: "@book{new,title={First}}" };
const second = { key: "other", bib: "@book{other,title={Second}}" };
const records = [replacement, second];
const assignments = new Map([["a", replacement], ["b", second]]);
const doc = schema.node("doc", null, [
  schema.node("paragraph", null, [
    schema.text("Example "),
    schema.node("cite", { id: "one", cite: "keep|a|b|new", citeA: true }, undefined, [schema.mark("em")]),
    schema.node("cite", { id: "two", cite: "a|unassigned", manual: "false" }),
  ]),
  schema.node("paragraph", null, [
    schema.node("cite", { id: "three", cite: "a", manual: "true" }),
    schema.node("cite", { id: "four", cite: "b", manual: true }),
  ]),
]);

test("repair groups repeated sources in one undo step and leaves manual citations untouched", () => {
  let state = EditorState.create({ doc, plugins: [history()] });
  const locations = chapterCitationLocations(doc);
  expect(locations.get("a")?.map(({ index }) => index)).toEqual([1, 0]);
  expect(locations.get("b")).toHaveLength(1);
  const tr = citationRepairTransaction(state, doc, assignments, records)!;
  expect(tr.steps).toHaveLength(2);
  const repaired = state.apply(tr);
  expect(repaired.selection.eq(state.selection)).toBe(true);
  const first = repaired.doc.child(0).child(1);
  expect(first.attrs).toEqual({ id: "one", citeA: true, cite: "keep|new|other", manual: false });
  expect(first.marks).toEqual(doc.child(0).child(1).marks);
  expect(repaired.doc.child(0).child(2).attrs.cite).toBe("new|unassigned");
  expect(repaired.doc.child(1)).toBe(doc.child(1));
  state = repaired;
  expect(undo(state, change => { state = state.apply(change); })).toBe(true);
  expect(state.doc.eq(doc)).toBe(true);
  expect(redo(state, change => { state = state.apply(change); })).toBe(true);
  expect(state.doc.eq(repaired.doc)).toBe(true);
});

test("repair refuses all changes when the chapter or a source changed after preview", () => {
  const state = EditorState.create({ doc });
  const changed = state.apply(state.tr.insertText("More ", 1));
  expect(citationRepairTransaction(changed, doc, assignments, records)).toBeUndefined();
  expect(citationRepairTransaction(state, doc, assignments, [second])).toBeUndefined();
  expect(citationRepairTransaction(state, doc, assignments, [
    ...records, { key: "a", bib: "available again" },
  ])).toBeUndefined();
  expect(citationRepairTransaction(state, doc, assignments, [
    replacement, { ...second, bib: "edited" },
  ])).toBeUndefined();
  expect(citationRepairTransaction(state, doc, new Map(), records)).toBeUndefined();
});
