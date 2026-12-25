import { afterEach, expect, test } from "bun:test";
import { Editor, type JSONContent } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { ChapterExtensions } from "../src/editor/chapter/chapter-extensions";
import {
  normalizeMathSelection,
  selectionMathInfo,
  transformSelectionToMath,
} from "../src/editor/utils/transform-math";

const editors: Editor[] = [];

afterEach(() => {
  editors.splice(0).forEach((editor) => editor.destroy());
});

function editorWith(content: JSONContent[]) {
  const editor = new Editor({
    element: null,
    extensions: ChapterExtensions.contentSchema("attachment"),
    content: { type: "doc", content },
  });
  editors.push(editor);
  return editor;
}

function paragraphEditor(text: string) {
  return editorWith([
    { type: "paragraph", content: [{ type: "text", text }] },
  ]);
}

function select(editor: Editor, from: number, to: number) {
  editor.view.updateState(
    editor.state.apply(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, from, to)),
    ),
  );
}

test("text selection becomes inline math while surrounding text is preserved", () => {
  const editor = paragraphEditor("before x^2 after");
  select(editor, 8, 11);
  expect(selectionMathInfo(editor.state)).toEqual({
    from: 8,
    to: 11,
    latex: "x^2",
    inline: true,
    block: true,
  });

  let changed = 0;
  editor.on("transaction", ({ transaction }) => {
    if (transaction.docChanged) changed += 1;
  });
  expect(transformSelectionToMath(editor, "inline")).toBe(true);
  expect(changed).toBe(1);

  const paragraph = editor.state.doc.firstChild!;
  expect(paragraph.textContent).toBe("before  after");
  expect(paragraph.childCount).toBe(3);
  expect(paragraph.child(1).type.name).toBe("mathInline");
  expect(paragraph.child(1).attrs.latex).toBe("x^2");
  expect(paragraph.child(0).text).toBe("before ");
  expect(paragraph.child(2).text).toBe(" after");
  editor.state.doc.check();
});

test("wrappers around selected LaTeX are stripped before conversion", () => {
  expect(normalizeMathSelection("  $x^2$  ")).toBe("x^2");
  expect(normalizeMathSelection("$$ x^2 $$")).toBe("x^2");
  expect(normalizeMathSelection("\\(x^2\\)")).toBe("x^2");
  expect(normalizeMathSelection("\\[x^2\\]")).toBe("x^2");
  expect(normalizeMathSelection("$x$ + $y$")).toBe("$x$ + $y$");
  expect(normalizeMathSelection("\\(a\\) + \\(b\\)")).toBe("\\(a\\) + \\(b\\)");

  const editor = paragraphEditor("use $$a+b$$ here");
  select(editor, 5, 12);
  expect(selectionMathInfo(editor.state)?.latex).toBe("a+b");
  expect(transformSelectionToMath(editor, "inline")).toBe(true);
  expect(editor.state.doc.firstChild!.child(1).attrs.latex).toBe("a+b");
  editor.state.doc.check();
});

test("block conversion inside a paragraph splits it around one block equation", () => {
  const editor = paragraphEditor("before x^2 after");
  select(editor, 8, 11);
  expect(transformSelectionToMath(editor, "block")).toBe(true);

  const doc = editor.state.doc;
  expect(doc.childCount).toBe(3);
  expect(doc.child(0).type.name).toBe("paragraph");
  expect(doc.child(0).textContent).toBe("before ");
  expect(doc.child(1).type.name).toBe("blockMath");
  expect(doc.child(1).attrs.latex).toBe("x^2");
  expect(doc.child(2).type.name).toBe("paragraph");
  expect(doc.child(2).textContent).toBe(" after");
  doc.check();
});

test("a whole paragraph becomes a bare block equation", () => {
  const editor = paragraphEditor("$$E = mc^2$$");
  select(editor, 1, editor.state.doc.firstChild!.nodeSize - 1);
  expect(transformSelectionToMath(editor, "block")).toBe(true);

  expect(editor.state.doc.childCount).toBe(1);
  expect(editor.state.doc.firstChild!.type.name).toBe("blockMath");
  expect(editor.state.doc.firstChild!.attrs.latex).toBe("E = mc^2");
  editor.state.doc.check();
});

test("invalid LaTeX is still converted to the existing math node", () => {
  const editor = paragraphEditor("before \\frac{ after");
  select(editor, 8, 14);
  expect(transformSelectionToMath(editor, "inline")).toBe(true);
  expect(editor.state.doc.firstChild!.child(1).attrs.latex).toBe("\\frac{");
});

test("selections across paragraphs, empty text and inline objects cannot convert", () => {
  const across = editorWith([
    { type: "paragraph", content: [{ type: "text", text: "first" }] },
    { type: "paragraph", content: [{ type: "text", text: "second" }] },
  ]);
  select(across, 2, 10);
  expect(selectionMathInfo(across.state)).toBeNull();
  const beforeAcross = across.getJSON();
  expect(transformSelectionToMath(across, "inline")).toBe(false);
  expect(across.getJSON()).toEqual(beforeAcross);

  const inlineObject = editorWith([
    {
      type: "paragraph",
      content: [
        { type: "text", text: "a" },
        { type: "mathInline", attrs: { latex: "x" } },
        { type: "text", text: "b" },
      ],
    },
  ]);
  select(inlineObject, 1, 4);
  expect(selectionMathInfo(inlineObject.state)).toBeNull();
  expect(transformSelectionToMath(inlineObject, "block")).toBe(false);
  inlineObject.state.doc.check();

  const blank = paragraphEditor("before   after");
  select(blank, 8, 10);
  expect(selectionMathInfo(blank.state)).toBeNull();
  expect(transformSelectionToMath(blank, "inline")).toBe(false);
});
