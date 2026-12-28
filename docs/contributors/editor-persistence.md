# Editor and Document Persistence

The editor persists its working document in the renderer's IndexedDB database.
Portable `.hightex` archives are a separate interchange format; they are
created from a consistent view of the local database and are not the live
editing database.

## Editor platform adapters

Editor code uses the adapters in `src/workspaces/editor/` for desktop operations.
Keep preload lookup there. A frame may provide its own API for one namespace
while borrowing another from its immediate parent. Resolve each operation
through `useIPC` and release subscriptions through the original unsubscribe
function. A flush response goes back to the session that requested it.

| Module | Responsibility |
| --- | --- |
| `archives.ts` | Read, locate, save, reveal and export document archives. Apply the configured folder and dialog preference during export. |
| `windows.ts` | Open editor windows, check active documents and coordinate flush and close requests. |
| `catalog.ts` | Fetch category packages, watch updates and hold the active format. |
| `identity.ts` | Read the workspace author profile and invalidate cached details on profile or session changes. |
| `references.ts` and `cloud.ts` | Access citation sources, remote versions and submissions. |
| `images.ts` and `clipboard.ts` | Allocate image URLs and write text or PNG data to the clipboard. |
| `pdf.ts` and `diagnostics.ts` | Submit PDF requests, open saved files and receive desktop errors. |

The owner of an image resource releases it when the view or snapshot is
disposed. Consumers that borrow a snapshot URL must leave its lifetime to
the snapshot. A paste event still belongs to the extension that understands
the content. Confirmation prompts use the existing `ConfirmProvider`.

## Editor entry points

Desktop uses these internal TypeScript modules. Import the one that owns the
operation so non-React callers can read content without mounting a view.

| Module | Responsibility |
| --- | --- |
| `@/editor/session` | Open and close a document route, observe metadata, select generated sheets and apply format changes. |
| `@/editor/react` | Bind Tiptap to a chapter, publish the ready view and dispose its context menu and listeners. |
| `@/editor/buffer` | Read the bound chapter and committed content for navigation, scanning and review. |
| `@/editor/navigation` | Resolve heading targets, remember chapter positions and scroll the editor viewport. |
| `@/editor/files` | Create the file services, flush edits, capture archives and expose the buffer to save tracking. |
| `@/editor/notifications` | Subscribe to typed application events and release each subscription through its returned function. |

The Desktop workspace owns the deletion dialog, progress feedback and deletion
notifications in `src/workspaces/delete-documents.ts`. The document repository
resolves branch membership and removes each confirmed target.

## Editor session ownership

The route creates one `EditorSession` per document ID and supplies the
`EditorSessionHost` from `src/workspaces/editor-session.ts`. Opening a draft
loads its file and refreshes academic data. Version reads skip both steps.
`open` returns a chapter, an explicit redirect when fallback is allowed, or
no result if a newer request or route cleanup superseded the load. The router
owns URL changes. The session loads with `activate: false` and calls
`doc.activate(chapter)` once the request is still current and the chapter exists.
`activeDocument` publishes both objects together before listeners receive
`document:warmed` and `chapter:created`. React reads this selection through
`useChapterStore`. The static document and chapter accessors read the same state.

The page calls `session.close()` on replacement or unmount. A generated sheet
may reuse the loaded document. A second load of the same ID has a different
owner, so late cleanup of the first load cannot clear the new selection.
Background imports and previews leave the selection alone. Each loaded document
keeps its own abbreviation hints and repositories.

An editor binding lasts until that editor is destroyed. File tracking lasts
across chapter navigation. When the file session ends, cancellation releases
its subscriptions and prevents delayed reads from changing the next session.
A write confirmed by the host still records the captured file and baseline.

## Desktop file access

`src/workspaces/editor-files.ts` uses `createEditorFiles` to create one `DocumentFileSource` and one
`DocumentSaving` per renderer. The editor page, save commands and close handler
share these instances across chapter changes.

`DocumentSourceHost` handles path lookup, archive reads, file selection and
reloading the editor. `DocumentFileSource` checks the archive identity before
linking a file to the local draft. `WriteDocumentArchive` receives the captured
bytes, suggested name and save mode. Only a successful write lets
`DocumentSaving` update the linked path and saved baseline.

## IndexedDB ownership

`Storage.instance` resolves the repositories and chapter write queue for the
currently bound database. A private preview gets its own storage. Restoring
the workspace binding restores its original queue, including pending writes.
Each `Document` retains its `DocumentStorage` for the lifetime of its chapters.
Use that binding for chapter reads, writes and observations.

- `DocumentRepository` owns metadata, settings, file paths and deletion.
  Archive capture and installation delegate to the existing transaction helpers.
- `ChapterRepository` reads chapters, creates missing rows, stores graphs and
  commits identity repairs before the editor updates its reservations.
- `DocumentAssets` manages variables, abbreviations and images.
- `ReferenceRepository` reads citation groups in print order and their
  bibliography entries in the same read transaction.
- `RecoveryRepository` checks for unchanged recoveries and installs a new
  recovery in one write transaction. The editor publishes the update after commit.

Repository observers return a cleanup function. Call it when the owning view
unmounts or switches documents. Keep Dexie queries in `src/editor/storage/`.

`HighTexDB` in `src/editor/storage/hightex-db.ts` is the Dexie database adapter.
It owns document metadata and related records such as chapters, references,
images, variables, aliases, and chapter graphs. Schema upgrades are versioned
in the database constructor. Existing data must be migrated deliberately rather
than cleared or reconstructed from the active user's settings.

The current schema history includes:

- Version 2 moves legacy variables into `documentVariables`, keyed by document
  and variable name.
- Version 3 migrates legacy committee assignments into the document profile.
- Version 4 adds `parentId` to document records for branch relationships.

Keep schema upgrades idempotent and safe for real user data. Add tests for both
the new data and the legacy records that must be preserved.

## Editing and autosave

### Chapter tabs and titles

The optional `editor.chapterTabs` preference defaults to off. Only navigation
keys and labels survive chapter switches within one document and version.
Closing a tab navigates to the most recently visited remaining chapter. The
existing route owns the active editor, its pending writes and pagination.

For regular chapters, `Chapter.sourceContent` projects the format title onto
the first heading for editing and export. The editor keeps the title read-only.
When saving body changes it preserves a previously authored heading's content
and uses the current identity. An appendix starts without a synthetic heading.
Typing `#` and a space creates the first appendix. Empty-body hints live in
ProseMirror decorations and never enter the chapter JSON.

### Reading position and recovery branches

`ChapterReadingPosition` stores the last successfully displayed chapter in local
storage (`hightex:reading:v1:<document ID>`), within the workspace origin already
isolated by the main process. It does not modify document records, timestamps,
archives, undo, autosave or recovery baselines. `useChapterResume` writes only after
editable chapter initialization or generated-section readiness. Historical snapshot
versions do not replace the authored document's target. Storage failures are an
optional preference failure and cannot block document opening.

A document-only editor route resolves this preference before mounting the live
editor, then replaces the route with a canonical explicit chapter path. Explicit
chapter links keep priority. If an automatic target no longer exists in the warmed
scheme, the route falls back to chapter 1, the first editable section, or the first
available section. A missing explicit target retains the existing load error.
Query/hash-only changes do not rebuild the active editor. Existing scroll offsets
remain window-session state; this preference restores the chapter, not the caret
or pixel scroll position across restarts. `editorChapterPath` owns encoded chapter
routes for continuation and ordinary chapter navigation.

`DocumentRecoveries.preserve` uses `prepareDocumentBranch`: recovery belongs under
the source's main document. When the source is already a branch, recovery stays
in that main document's branch family and records the exact source in
`recovery.sourceDocumentId`. New names include the local creation date and time
to seconds, for example `Autosave recovery · 2026-12-04 14.30.05`; `createdAt` uses
the same timestamp. Sibling collisions retain the existing numeric suffix rule.
Untouched identical copies are reused with their original creation time/name;
edited recoveries stay intact. Previously stored names are not rewritten by this
change. The branch list and existing recovery dialog retain their current owners.

Focused new checks:

```sh
bun test tests/chapter-resume.test.ts tests/recovery-branch-time.test.ts
env -u ELECTRON_RUN_AS_NODE HIGHTEX_CHAPTER_RESUME=1 ./node_modules/.bin/electron tests/integration/editor-pagination.cjs
```

The opt-in native mode only runs the chapter-resume scenarios through the existing
isolated editor host: renderer reload/localStorage/IndexedDB, explicit and missing
targets, historical versions, generated CV, preference failure and unchanged source.
It does not run the historical pagination scenarios or export PDF. Recovery tests
exercise the actual branch/import/export/recovery owner with fixture IndexedDB.

### Replacing a changed main document

The branch comparison offers an explicit overwrite after the main document
diverges from the branch base. Search and status filters only affect navigation.
The operation replaces the entire local document, retaining its file binding
and Cloud academic data. The main editor must be closed and the category and
format must match.

A reviewed overwrite skips only the base revision comparison. The review binds
both document IDs, the recorded branch base and both content revisions. The
writer saves a recovery copy and checks both sources again inside the install
transaction. A stale comparison requires a refresh and new confirmation.

### Authored content

`Document` warms the document model and its chapters before the editor becomes
ready. Chapter content is stored as editor JSON. The editor event setup in
`src/editor/event/index.ts` waits for the persisted chapter before making the
editor editable; only initialized editor sessions are eligible to autosave.

`chapterTrailingContent` prepares the schema's default trailing block before
live initialization and immutable snapshot ID allocation. This preserves the
editing behavior of StarterKit's TrailingNode without mounting its plugin in
read-only renderers. Heading-only and final non-paragraph content therefore have
the same source shape in the editor and cold export. Existing authored empty
paragraphs remain intact. Initialization does not persist this normalization;
ordinary edit/save/flush ownership still decides when content is stored.

An editor session retains the raw stored source and its normalized initial
ProseMirror document. Repeated flushes of an untouched source do not persist
generated headings, trailing paragraphs, or presentation IDs. Real edits use
the existing chapter writer; undo to the initial document restores the raw
source through the same serialized storage owner. A failed write remains
retryable. `getEditorChapterBuffer` uses that raw source for the untouched/undone
case, so file status compares the content that would actually be saved.

The save-status owner observes the committed restoration and reconciles the
whole document again even when an earlier status read became stale. Returning
one chapter to its initial source does not mark other chapters or pending
settings clean. Ordinary typing still marks dirty without repeatedly hashing
or exporting an archive. A navigation-only close leaves the source file
unchanged. Autosaved edits remain in IndexedDB across reopen; file differences do
not create recovery branches automatically.

`ChapterExtensions` owns the live editor and immutable rendering schemas.
Subscript and superscript are registered in both regular chapter and front-matter
extensions; snapshot serialization must retain these marks rather than dropping
them or defining a separate pagination-only schema.

`Chapter.setContent` normalizes chapter content and stores it through
`Storage.setChapter`. `Storage` serializes writes to the same chapter and
provides `waitForChapter` and `waitForDocument` so callers can wait for pending
writes. Avoid writing the same chapter directly from a component or starting a
second persistence path that bypasses these guarantees.

When an editor is closed, exported, or otherwise needs a final consistent
snapshot, use the existing editor flush handshake. The main process requests a
flush from the owning editor window; the renderer waits for pending document
writes and returns the result. A failed flush, closed editor, or timeout must
remain a failure, not silently produce a stale archive.

## Document settings drafts

`useDocumentSettings` owns loading, workspace-profile/category subscriptions,
pending metadata, and saving for the editor's settings panel. The panel composes
the controls under `src/components/editor/document-settings/`; those controls
receive values and typed patches rather than database access or React setters.
Author details remain a read-only view of the workspace profile. Cloud academic
locks and source-file ownership remain enforced by their existing services.

Unsaved settings register in `documentDrafts` so archive capture can include
them without silently committing the panel. Cleanup removes only the draft
registered by that hook instance. The saved baseline retains a typed document;
profile refresh updates both the editable copy and baseline, without making a
clean panel dirty or discarding metadata edits. A completed save accepts its
captured document as the baseline; edits made during that write remain pending.

The settings owner observes the document record across windows. It rebases local
edits against the last accepted record: untouched fields adopt incoming values,
while edited fields remain pending. Nested configuration fields merge separately,
so changing a local official's name does not overwrite a new NIP from another
window. Saves and archive snapshots apply that same merge inside the existing
document transaction/read snapshot. The main details dialog uses its opening/latest
record as the baseline and treats keyword languages as independently editable;
the sidebar continues to preserve keywords saved on the abstract paper.

`DocumentMetadataObserver` belongs to the mounted editor document. Record and
category-catalog changes refresh its metadata and chapter scheme through
`Document.refreshMetadata`, retaining live `Chapter` objects and their editor
bindings. Newly included chapters load graphs and identity reservations without
repairing or writing authored content. The subscription stops on chapter/document
unmount; metadata updates never call `warm()` over a running editor. If a category
excludes the active chapter, it remains editable with its history and stored source,
and the pagination status explains that it is excluded from the document's PDF.

PDF preparation resolves the category from the captured stored document's category
ID, including exports requested through a previously warmed/frozen `Document`.
The category cached when a window opened cannot choose the current PDF template.
Catalog notifications also invalidate layout/numbering and generated composition.
Internship fields follow the selected category variant; retained internship
settings do not force an unrelated category to behave as an internship.
The live variable API reads `title` and `altTitle` from the current document row,
matching snapshot rendering, rather than returning values cached during warm-up.

Keywords are saved independently on the abstract paper. The generated sheet marks
its existing keyword paragraph with `data-abstract-keywords`; the editing shell
adds click/keyboard activation without inserting controls into the measured line.
`KeywordEditor` uses a portal popover anchored to that paragraph; the regular
editor decorator uses the same form. Opening/hovering adds no layout space.
`useDocumentKeywords` patches only the selected language inside one document
transaction and notifies the existing document event owner. Cancel leaves storage
untouched. Settings saves and archive draft previews retain the latest saved
keywords, so older metadata drafts cannot replace them. The settings sidebar
links to the abstract pages instead of owning a second keyword editor.

## Citation library

`ReferenceRepository` in `src/editor/storage/reference-repository.ts` owns
reference reads, imports, author updates, usage checks and safe deletion.
Imports reserve keys in one transaction. Explicit imports retain separate keys;
inline Zotero selection may reuse an existing key only when the parsed publication
metadata is equivalent, excluding citation identifiers and parser provenance.
Matching a DOI alone does not establish equivalence or rewrite existing records.

Archive installation uses `ReferenceRepository.importDocument` inside the draft's
write transaction. It reuses a document-owned record only for byte-identical
BibTeX and remaps incoming citation keys, including nested/grouped citations,
before replacing chapters. Duplicate archive entries share that record. An archive
hash changing after Save must not allocate a new copy of every bibliography entry.
Different documents and recovery copies keep their own records; conflicting keys
never overwrite another publication. This rule does not merge explicit library
imports or discard previously stored references.

`useReferenceCatalog` subscribes to those reads with Dexie `liveQuery` and builds
the shared search index. The dashboard, sidebar and pickers update after reference
writes without a second manual reload path. Failed parsing exposes a retryable
load error and leaves stored records intact. Reading never deletes malformed
references. `useCitationLibrary` owns library actions and their user feedback.
`CitationPages` limits both workspace and editor library lists to 50 rows per
page; search still indexes the complete catalog. Existing unused-reference cleanup
is available from the library as well as Settings. It requires confirmation and
checks every stored chapter, including historical versions and recovery documents.

Before usage checks or deletion, the repository flushes open document chapter
buffers through the existing editor bridge. Usage includes grouped citations and
nested content across all locally stored chapters. Deletion rechecks usage in its
write transaction after confirmation. Failed flushes prevent deletion. This
protects the flushed/persisted state; it is not a workspace-wide editing lock.

`ReferencePicker` renders the shared search input and results in the caret popup,
insertion dialog and citation popover. `useReferencePicker` owns merging the local
and Zotero result sets, keyboard selection, import-before-insertion and pending
selection invalidation. The component receives a consistent result shape with its
source, key, title and description instead of interpreting storage/network records.
Local search ranks tokens across
title, author/editor, year, DOI and stored key, ignoring case and accents. Enabled
Zotero search uses its local API independently of the first imported item list,
with a debounce and stale-response suppression; unavailable Zotero does not block
local results. Selecting a Zotero result stores/reuses its reference before
insertion. Closing the picker or changing its query invalidates pending selection.
`ReferenceSuggestion` owns the caret popup's local search input state, so typing
there does not write search text into the document. Its content has a bounded
width inside the managed Tiptap mount, whose outer width is `max-content`;
Floating UI shifts the popup inside the viewport. Editor typing still updates the
query; Arrow/Enter work from either the editor or search input, and Escape from
the input closes the suggestion and returns focus to the editor.
The insertion dialog preserves its opening selection and does not insert into a
different document state. Pending network requests are not aborted by the picker.

The library surfaces share `useBibtexImport`, `useZoteroImport`, and the import dialogs
under `src/components/citation/`. Zotero uses the root config and selection
providers. Pending imports prevent repeated submissions and keep their dialog
open until the operation completes. Dialogs respect the editor titlebar bounds.
The Zotero import dialog has its own search input and can find items beyond its
initial list. Zotero item/connection payloads share `shared/zotero-contract.ts`
across the renderer and preload API.
`ZoteroHandler` only binds IPC channels; `ZoteroService` owns endpoint-specific HTTP
requests and response handling. Connection probes return their existing status
payload; item/search/BibTeX requests retain their HTTP or network failures. The
service accepts a fetch adapter for isolated checks without a running Zotero server.
`parseZoteroItems` validates the unknown HTTP payload before IPC: publications
need an exportable key, titles may be empty, and optional text/creator fields
must have their declared shape. Notes, attachments and annotations do not enter
the publication picker. Untitled publications remain selectable using their key;
the exported BibTeX still passes through the existing citation validation. Search
normalizes absent/non-text metadata to empty search fields and supports numeric
years without modifying the underlying records.

`useCitationAuthors` owns the author-editing interaction. Its conversion helpers
in `utils/citation-authors.ts` handle person and organization names, preserving
publication fields; the library updates the original record key and ownership.
The editor's citation cards retain their narrative/parenthetical copy commands,
and use `formatCitationBibliography` from the existing citation formatter.

## Archive import and export

`HighTexImporter` uses the importer package to validate/read an archive, then
prepares and installs the result through the desktop persistence adapter.
`Exporter` reads the document and its related records in one IndexedDB read
transaction before writing the archive. Keep importer parsing and desktop
database responsibilities separate.

Import overwrite and copy are different operations: overwrite targets the
archive document ID; copy creates a new local ID and title. Import preparation
captures the prior draft so failed installs can preserve existing data. The
archive writer must not accidentally include unrelated documents' images,
variables, citations, or aliases.

Workspace transfer snapshots are another distinct format. Their encoder
preserves values such as `Blob`, `Date`, and `Uint8Array`; restoration checks
table names and writes all tables transactionally. Do not treat a workspace
snapshot as a portable document archive.

## Data integrity checklist

- Add migrations instead of deleting or resetting existing databases.
- Keep document-scoped records scoped by document ID.
- Use transactions when multiple related tables must change together.
- Wait for pending chapter writes before producing a final document snapshot.
- Preserve author/profile, committee, cloud academic, and branch semantics at
  their existing boundaries; do not substitute active account data for stored
  document data without an explicit product rule.
- Test reopen, import/export round trips, interrupted writes, and rollback or
  failure behavior for persistence changes.

## Related tests

Start with the tests closest to the behavior being changed:

```sh
bun test tests/editor-persistence.test.ts tests/editor-save.test.ts tests/editor-export-flush.test.ts
bun test tests/document-drafts.test.ts tests/document-profile.test.ts
```

Test names and coverage evolve; inspect the current suite before relying on
these commands as exhaustive coverage.

## Document export presentation

The editor toolbar owns the single Export button. `DocumentPDFProvider` retains
one request per active source; its session surface owns the modal and temporarily
sets the existing editor non-editable while the request is busy, restoring its
prior editability on completion, cancellation or cleanup. Frozen pages also use
the toolbar. Paper content has no export/progress panel.

`PaginationStatus` shows a small toolbar indicator only while layout/numbering
works or needs attention. Its tooltip explains the state. Recoverable diagnostics
emit `DocumentPresentationError` through the existing ErrorEvent/ErrorSlave flow;
source actions reuse scanner navigation. Details open on demand. PDF results use
the same notification contract, with a separate details dialog and retry/source
actions. Unexpected export failures retain their original cause and diagnostic
context in ShouldReport, and reports remain explicit user actions. No layout
readiness guard or production PDF gate is changed by this presentation work.

The shared comparator refines each changed group in the selected chapter.
`comparison-inline.ts` pairs normalized blocks and their children, including
list items, table cells, captions and paragraph splits or merges.
`comparison-ranges.ts` tracks word and formatting changes across mark boundaries.
Each inline object occupies one position regardless of its generated label.
`comparison-highlights.ts` checks the mapping against the read-only DOM before
decorating text with `ins`/`del` or marking an object intact. Unpaired content
and blocks that fail this check retain whole-content highlighting. The comparison
leaves authored data, persistence and pagination untouched.
