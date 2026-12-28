import { expect, test } from "bun:test";
import { Schema } from "@tiptap/pm/model";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/core";
import * as scanner from "@hightex/scanner";
import { loadSource } from "./helpers/load-source";

interface FocusChain {
  focus(): FocusChain;
  setTextSelection(value: { from: number; to: number }): FocusChain;
  setNodeSelection(from: number): FocusChain;
  scrollIntoView(): FocusChain;
  run(): boolean;
}
function fixture() {
  const schema = new Schema({
    nodes: {
      doc: { content: "paragraph+" },
      paragraph: { content: "text*" },
      text: {},
    },
  });
  const content = [
    { type: "paragraph", content: [{ type: "text", text: "Source text" }] },
  ];
  let state = EditorState.create({
    doc: schema.nodeFromJSON({ type: "doc", content }),
  });
  const calls: string[] = [];
  const chain: FocusChain = {
    focus() {
      calls.push("focus");
      return chain;
    },
    setTextSelection() {
      return chain;
    },
    setNodeSelection() {
      return chain;
    },
    scrollIntoView() {
      return chain;
    },
    run() {
      return true;
    },
  };
  const editor = {
    isDestroyed: false,
    get state() {
      return state;
    },
    chain: () => chain,
  } as unknown as Editor;
  let release!: (hash: string) => void, reject!: (error: Error) => void;
  const hash = new Promise<string>((resolve, fail) => {
    release = resolve;
    reject = fail;
  });
  const navigation = loadSource<typeof import("../src/scanner/navigation")>(
    new URL("../src/scanner/navigation.ts", import.meta.url),
    {
      "@hightex/scanner": scanner,
      "@/utils/htx/import-model": { archiveSha256: () => hash },
      "@/editor/buffer": {
        getEditorChapterBuffer: () => ({ id: "doc.1", content }),
      },
    },
    { TextEncoder },
  );
  const diagnostic = {
    code: "fixture",
    pluginId: "fixture",
    severity: "warning" as const,
    message: "Finding",
    chapterId: "doc.1",
    path: [0],
  };
  const source = {
    chapterId: "doc.1",
    sourceRevision: "a".repeat(64),
    from: 0,
    to: state.doc.child(0).nodeSize,
  };
  return {
    editor,
    calls,
    navigation,
    diagnostic,
    source,
    release,
    reject,
    moveCaret: () => {
      state = state.apply(
        state.tr.setSelection(TextSelection.create(state.doc, 3)),
      );
    },
  };
}

test("cancelled source hash navigation never focuses the editor after its wait completes", async () => {
  const f = fixture(),
    controller = new AbortController();
  const result = f.navigation.focusEditorDiagnostic(
    f.editor,
    { ...f.diagnostic, source: f.source },
    controller.signal,
  );
  controller.abort();
  f.release("a".repeat(64));
  expect(await result).toBeFalse();
  expect(f.calls).toEqual([]);
});

test("an authored-chapter check cannot replace a newer caret while the hash is pending", async () => {
  const f = fixture();
  const result = f.navigation.focusEditorDiagnostic(f.editor, {
    ...f.diagnostic,
    chapterRevision: "a".repeat(64),
  });
  f.moveCaret();
  f.release("a".repeat(64));
  expect(await result).toBeFalse();
  expect(f.calls).toEqual([]);
  expect(f.editor.state.selection.from).toBe(3);
});

test("a current checked chapter still focuses, while unexpected hash failures retain their cause", async () => {
  const f = fixture();
  const result = f.navigation.focusEditorDiagnostic(f.editor, {
    ...f.diagnostic,
    chapterRevision: "a".repeat(64),
  });
  f.release("a".repeat(64));
  expect(await result).toBeTrue();
  expect(f.calls).toEqual(["focus"]);
  const failed = fixture(),
    cause = Error("Fixture hash failure");
  const failure = failed.navigation.focusEditorDiagnostic(failed.editor, {
    ...failed.diagnostic,
    source: failed.source,
  });
  failed.reject(cause);
  await expect(failure).rejects.toBe(cause);
  expect(failed.calls).toEqual([]);
});
