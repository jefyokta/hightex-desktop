import { expect, test } from "bun:test";
import { Schema } from "@tiptap/pm/model";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { ShouldReport } from "../src/exception/should-report";
import { paginationReport } from "../src/editor/pagination/report-error";
import { loadSource } from "./helpers/load-source";

async function editing() {
  const reports: ShouldReport[] = [];
  const viewport = loadSource<typeof import("../src/editor/pagination/caret-viewport")>(
    new URL("../src/editor/pagination/caret-viewport.ts", import.meta.url),
    { "./report-error": { paginationReport } },
    { window: { reportError: (error: ShouldReport) => reports.push(error) } },
  );
  const { PaginationCaret } = loadSource<typeof import("../src/editor/pagination/caret")>(
    new URL("../src/editor/pagination/caret.ts", import.meta.url),
    {
      "./state": { paginationKey: { getState: () => ({ result: {} }) } },
      "./caret-viewport": viewport,
      "@tiptap/pm/state": { TextSelection },
      "@tiptap/pm/history": {},
    },
    { queueMicrotask },
  );
  const schema = new Schema({ nodes: { doc: { content: "text*" }, text: {} } });
  const port = Object.assign(new EventTarget(), {
    scrollTop: 100,
    contains: () => true,
    getBoundingClientRect: () => ({ top: 0, bottom: 600 }),
    querySelector: () => ({ getBoundingClientRect: () => ({ bottom: 60 }) }),
    scrollBy({ top }: { top: number }) { this.scrollTop += top; },
  });
  const view = {
    dom: Object.assign(new EventTarget(), { closest: () => port }),
    state: EditorState.create({ schema }),
    hasFocus: () => true,
    editable: true,
    composing: false,
    coordsAtPos: () => ({ top: 100, bottom: 120 }),
  };
  const caret = new PaginationCaret(view as unknown as EditorView);
  caret.track();
  await Promise.resolve();
  return { caret, port, view, reports };
}

test("a hidden caret or IME composition cannot take over the viewport", async () => {
  for (const top of [20, 600]) {
    const { caret, view } = await editing();
    view.coordsAtPos = () => ({ top, bottom: top + 20 });
    expect(caret.capture()).toBeUndefined();
  }
  const { caret, view } = await editing();
  view.composing = true;
  expect(caret.capture()).toBeUndefined();
});

test("a pointer gesture or a replacement document cancels the pending correction", async () => {
  for (const type of ["pointerdown", "touchstart"]) {
    const { caret, port } = await editing();
    port.dispatchEvent(new Event(type));
    expect(caret.capture()).toBeUndefined();
  }
  const { caret, view, port } = await editing();
  const restore = caret.capture()!;
  view.state = view.state.apply(view.state.tr.insertText("a"));
  view.coordsAtPos = () => ({ top: 300, bottom: 320 });
  restore();
  expect(port.scrollTop).toBe(100);
});

test("caret measurement failure reaches ShouldReport without failing publication", async () => {
  for (const phase of ["before", "after"]) {
    const { caret, view, port, reports } = await editing();
    const cause = Error("Caret rectangle unavailable");
    const restore = phase === "after" ? caret.capture() : undefined;
    view.coordsAtPos = () => { throw cause; };
    if (restore) restore();
    else expect(caret.capture()).toBeUndefined();
    expect(port.scrollTop).toBe(100);
    expect(reports).toHaveLength(1);
    expect(reports[0]).toBeInstanceOf(ShouldReport);
    expect(reports[0].cause).toBe(cause);
    expect(reports[0].description).toContain("Editor pagination caret at 0");
  }
});

test("manual scrolling during font loading hands control back to the reader", async () => {
  const { caret, view, port } = await editing();
  caret.clear();
  caret.resourceChanged();
  port.scrollTop += 30;
  view.coordsAtPos = () => ({ top: 70, bottom: 90 });
  port.dispatchEvent(new Event("scroll"));
  view.coordsAtPos = () => ({ top: 300, bottom: 320 });
  caret.fontsReady();
  expect(caret.capture()).toBeUndefined();
  expect(port.scrollTop).toBe(130);
});
