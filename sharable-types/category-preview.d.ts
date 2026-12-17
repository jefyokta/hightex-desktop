export {};

declare global {
  interface CategoryDraftPrintPayload {
    kind: "category-draft";
    snapshot: EditorPDFSnapshot;
  }

  interface CategoryCompileError {
    message: string;
    path?: string;
    reason?: string;
    causes?: string[];
  }

  interface CategoryCompileResult {
    ok: boolean;
    documentId: string;
    output?: string;
    categoryId?: number;
    resourceVersion?: string;
    digest?: string;
    error?: CategoryCompileError;
  }
}
