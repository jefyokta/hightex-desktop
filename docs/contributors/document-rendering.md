# Document Rendering Pipeline

HighTex renders documents in the renderer and has one canonical layout path for
editable sections and PDF output. Paged.js, the legacy print pipeline and the
legacy `hightex:pdf` export IPC have been removed.

## Pipeline overview

1. Source preparation freezes the input. `prepareEditorExport` waits for pending
   editor saves and captures the committed Tiptap source; `prepareDocumentExport`
   reads the stored document and workspace profile without an active editor.
2. `DocumentRenderSession` builds sections and runs `DocumentEngine` with the
   shared layout compiler. Editable sections use `EditorSectionRenderer`;
   generated templates use `TemplateSectionRenderer`.
3. `DocumentResources` owns fonts, images and the captured stylesheet snapshot.
   Layout waits for required resources before recording geometry and resolves
   recoverable content fallbacks as diagnostics without mutating source.
4. `captureDocumentContexts` serializes canonical contexts and ordered physical
   pages into an `EditorPDFSnapshot`. The snapshot contains immutable render
   output and source identity, not a live editor or measuring view.
5. Renderer callers submit the snapshot through `experimental:editor-pdf:*` to
   `EditorPDFExperimentalService`, which installs it in the print host, prints
   native page batches, assemblies vector pages and saves the file atomically.

The live editor uses the same layout compiler through its pagination adapter.
See [the canonical PDF flow](./editor-pdf-experimental.md) and the
[document engine](./document-engine.md) for the detailed owners and contracts.

## Print view and CLI transport

`PDFService` is the hidden-window transport used by the CLI and category preview
commands. It opens `/document/:id/print/:waterMark?` with a request UUID. The
`PrintLayout` route renders `DocumentDraftPreview`, which calls
`captureDocumentPDF` and returns a `DocumentDraftPrintPayload` on the
document/request IPC channel. `PDFService` validates document and payload kind,
then delegates to `EditorPDFExperimentalService.generate` under a timeout and
cancels or cleans up the window, listeners and guards on completion or failure.

Category preview binds the same hidden window to the requested category package
through `hxcPreview=1` and the request-scoped `hightex:category-format:preview`
IPC handler; the payload kind must be `category-draft`.

## Export boundary

The renderer sends a document-scoped payload using the channels created by
`src/utils/print-request.ts`. Electron coordinates window lifecycle, native PDF
printing, page assembly, metadata and file writing. Keep renderer layout work and
main-process file writing in their respective processes; avoid saving files
directly from the renderer.

Progress and completion events remain associated with the matching document and
request so concurrent exports cannot consume each other's results. Failures,
cancellation, timeout and window cleanup are covered by
`tests/pdf-generation.test.ts`.

## How to verify rendering changes

- Run relevant unit tests, including `tests/pdf-generation.test.ts` and the
  bounded fixtures selected in [editor pagination](./editor-pagination.md).
- Check both a single chapter and a full document when a change affects both
  editor layout and PDF output.
- Verify images and fonts have loaded before assessing pagination.
- Compare output page counts, page breaks, table of contents, figure/table
  lists, references, and CV/profile content where relevant.
- Test cancellation or a failed resource load for new asynchronous behavior.
- Use a fixture or sample document, not a contributor's private document.

Visual layout can depend on fonts, browser version, and platform. Record the
environment and distinguish a rendering regression from an environment-only
difference when reporting results.
