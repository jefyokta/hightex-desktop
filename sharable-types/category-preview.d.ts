export {};

declare global {
  interface CategoryDraftPrintPayload {
    kind: "category-draft";
    snapshot: EditorPDFSnapshot;
  }
}
