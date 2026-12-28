import { expect, test } from "bun:test";
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import {
  applyPaginationTransaction,
  createPaginationState,
  paginationKey,
} from "../src/editor/pagination/state";
import { loadSource } from "./helpers/load-source";
import { paginationReport } from "../src/editor/pagination/report-error";
import { paginationDiagnostic } from "../src/editor/pagination/diagnostic";
import { ShouldReport } from "../src/exception/should-report";
import { EditorPDFStateError } from "../src/exception/editor-pdf-state-error";
import { DocumentEngineError } from "../src/exception/document-engine-error";

interface FailureView {
  prototype: {
    reportFailure(error: unknown, chapter: { getId(): string }): void;
  };
}
const { PaginationView } = loadSource<{ PaginationView: FailureView }>(
  new URL("../src/editor/pagination/view.ts", import.meta.url),
  {
    "../event": {},
    "@/pagination-engine/options": {},
    "./state": {},
    "./surface": {},
    "./caret": {},
    "./section-context": {},
    "@/document-engine/composition/section-composition": {},
    "@/document-engine/layout/chapter-compiler": {},
    "../chapter/read-only-chapter": {},
    "../chapter/layout-source": {},
    "../document/layout-cache": {},
    "./report-error": { paginationReport },
    "./diagnostic": { paginationDiagnostic },
    "@/utils/section-options": {},
  },
);

test("a failed chapter cannot inherit another chapter's layout or a reset presentation", () => {
  const schema = new Schema({ nodes: { doc: { content: "text*" }, text: {} } });
  const editor = EditorState.create({ schema });
  const visible = {
    ...createPaginationState({}),
    enabled: true,
    displayedSection: "doc.1",
    layout: { pages: 5, breaks: [] },
    numbering: { labels: ["i", "ii", "iii", "iv", "v"], pending: false },
  };
  const reset = applyPaginationTransaction(
    editor.tr.setMeta(paginationKey, { options: { margins: { top: 40 } } }),
    visible,
  );
  for (const previous of [visible, reset]) {
    const failure = applyPaginationTransaction(
      editor.tr.setMeta(paginationKey, { failedSection: previous === visible ? "doc.2" : "doc.1" }),
      previous,
    );
    expect(failure.displayedSection).toBeUndefined();
    expect(failure.layout).toEqual({ pages: 1, breaks: [], error: true });
    expect(failure.numbering).toBeUndefined();
    expect(failure.result).toBeUndefined();
    expect(failure.pending).toBe(false);
  }
});

test("pagination view throws the report object with its stable ID, cause and diagnostic", () => {
  const cause = new DocumentEngineError(
    {
      runId: "report-regression",
      documentId: "doc",
      sectionId: "4",
      stage: "section",
    },
    Error("Native layout reason"),
  );
  const updates: { failedSection: string; diagnostic: unknown }[] = [];
  let failure: unknown;
  try {
    PaginationView.prototype.reportFailure.call(
      { dispatch: (update: (typeof updates)[number]) => updates.push(update) },
      cause,
      { getId: () => "doc.4" },
    );
  } catch (error) {
    failure = error;
  }
  expect(failure).toBeInstanceOf(ShouldReport);
  const report = failure as ShouldReport;
  expect(report.id).toBe("pagination-layout:doc.4");
  expect(report.cause).toBe(cause);
  expect(report.description).toContain("Native layout reason");
  expect(report.description).toContain('"runId":"report-regression"');
  expect(updates).toHaveLength(1);
  expect(updates[0].failedSection).toBe("doc.4");
  expect(updates[0].diagnostic).toEqual(paginationDiagnostic(cause));
});

test("pagination view does not turn retryable states or recovered warnings into bug reports", () => {
  const receiver = { dispatch: () => {} };
  for (const cause of [
    new EditorPDFStateError("Source changed"),
    new DOMException("Cancelled", "AbortError"),
    new DocumentEngineError(
      { runId: "warning", documentId: "doc", stage: "references" },
      Error("Missing reference"),
      { level: "warning", code: "reference.missing" },
    ),
  ]) {
    expect(() =>
      PaginationView.prototype.reportFailure.call(receiver, cause, {
        getId: () => "doc.4",
      }),
    ).not.toThrow();
  }
});

test("retryable capture states keep their classification when the document engine wraps them", () => {
  for (const cause of [
    new EditorPDFStateError("Styles changed while the menu closed"),
    new DOMException("Cancelled", "AbortError"),
  ]) {
    const wrapped = new DocumentEngineError(
      {
        runId: "capture",
        documentId: "doc",
        sectionId: "presentation",
        stage: "section",
      },
      cause,
    );
    expect(paginationReport(wrapped, "Workspace export")).toBeUndefined();
  }
});
