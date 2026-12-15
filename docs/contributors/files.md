# HighTex Files

HighTex uses document, chapter, snapshot, and category package formats.

## `.hxc`

A HighTex category package supplies academic format rules, sheet templates,
layout settings, and citation resources. A `.hightex` file refers to its
category by ID. Desktop records the last applied HXC revision in the workspace
and in v3 archives. [HXC category package guide](./hxc/index.md).

## `.hightex`

The portable HighTex document format is a ZIP archive containing a manifest,
document configuration, chapters and assets. The editor keeps its working draft in
IndexedDB and reads the archive when reopening a file-backed document.

Desktop reads **v2** and **v3** archives. Both record the category ID in
`document.category`. Version 3 also records the last applied HXC release in
`document.categoryFormat`, with `resourceVersion` and the SHA-256 `digest`.
The HXC package comes from the installer or the category catalog.

With the catalog's latest-release policy enabled, Desktop verifies and applies
the required release before opening a working document. Files record that
revision on the next Save. Older files and categories served by the legacy
directory can still use v2.

Opening a `.hightex` routes its document ID and path to `EditorWindow`. An already
open editor is focused without replacing its draft or changing its active file.
For a new editor session, `DocumentFileSource` reads the source before mounting the
editable chapter. If that ID already exists, IndexedDB remains authoritative; the
archive is only a comparison and save baseline. If the ID is new, the archive is
imported once into IndexedDB. Chapter navigation reuses that session. Documents
without a source path and historical versions keep their existing storage flow.

Opening an existing document never creates an automatic recovery branch. Older
recovery copies remain available in **Recovery** in the dashboard and editor save
menu; they can be opened, exported through a save dialog, or deleted through the
existing confirmation flow. **Use file version** in a save conflict is explicit:
after its warning, the file replaces the IndexedDB draft and the editor reloads
without creating a recovery branch. Save a copy first to keep both.

The file is never rewritten by opening it. A missing, unreadable, invalid, or
identity-mismatched source leaves an existing IndexedDB document open and marks
the file unavailable. A new document still requires a valid archive to import.
`FileBaselines` records the source file's content revision in the existing `file`
table; Save status reports whether the local draft differs from the file. File
fingerprints and normalized editor fingerprints remain separate in `EditorWindow`:
asset ID remapping and editor normalization do not cause a save prompt on a clean
reopen, while source changes remain detectable. Save uses the existing atomic file
write and then records the exact saved revision. Workspace author identity and
cached cloud academic ownership retain their existing policies.

The save button has a menu for **Save As** (`Ctrl/Cmd+Shift+S`) and **Locate source
file**. Save As writes the same document ID to a selected path and makes it the
active file only after a successful write; the previous file remains untouched.
Canceling or failing a write preserves the current binding.

File moves are not tracked automatically. The missing-source notification offers
Locate source file, which is also available from the save menu. The selected
archive must have the same document ID. Reconnecting changes the file binding and
compares the local draft against the selected archive without importing it. If
Save discovers that the active file is missing,
it asks for a destination instead of silently recreating the old path. These
actions are available while viewing generated/static sections as well.

Before replacing an active file, `DocumentFileService` compares its current archive
revision with the version opened or last saved. A changed file offers three native
window-modal choices: save a separate copy, use the file version, or keep editing.
The copy path must differ from the source. Using the file flushes the latest
editor and settings draft first, replaces the IndexedDB draft from the archive,
and reopens the renderer. No recovery branch is created. The same behavior applies
to Save from the toolbar and Save while closing the editor. Reload waits until the
close guard completes and unlocks before replacing the renderer.

The destination revision is checked again after writing the temporary file and
before renaming it. This detects changes during serialization/writing; it is not an
OS-level lock against other applications writing concurrently with the final rename.
Save As to a different location remains the way to preserve both versions. Native
permission, full-disk, unavailable-location and write errors are returned as typed
save outcomes. A failure updating IndexedDB after the file write is reported as a
local-cache failure, with the saved file path retained.

`DocumentSaving` owns the renderer's save state across chapter navigation. The save
menu shows the active path, last save time and whether the current document matches
the saved version. References, variables, images, metadata, workspace identity and
unsaved settings participate, along with the active editor buffer. Status compares
snapshots through the shared render model rather than building a ZIP per keystroke.
External file changes are checked when saving; status is not a live file watcher.
File-path changes remain with the save/reconnect owner, so an older settings draft
cannot switch the document back to its former location after Save As.

The dashboard observes the document table with Dexie `liveQuery`, so imports and
recovery copies committed in another editor window appear without an app restart.

### Renderer owners

File operations live in `src/editor/document/files/`:

| Module          | Responsibility                                                                                  |
| --------------- | ----------------------------------------------------------------------------------------------- |
| `source.ts`     | Load the source once per session, preserve differing autosaves, and reconnect a moved file.     |
| `baselines.ts`  | Persist and compare saved revisions, including pending settings and editor content.             |
| `revision.ts`   | Compute the authored-content revision independently of archive metadata.                        |
| `archive.ts`    | Flush pending chapter writes and capture the same archive for toolbar Save and close-save.      |
| `saving.ts`     | Own save state, source observation, native save outcomes, and reload across chapter navigation. |
| `recoveries.ts` | Preserve and list recovery documents with their provenance.                                     |
| `contracts.ts`  | Define file status, persisted baselines, recovery documents, and the editing-chapter interface. |

`useSaveDocument` connects the current editor through `EditingChapter.snapshot`
and `EditingChapter.flush`; `DocumentSaving` does not own a Tiptap instance.
`DocumentSaveActions` and `DocumentFileStatus` present that state and route user
commands through the hook. `useDocumentRecoveries` owns the recovery subscription
and actions; `RecoveryDialog` and `RecoveryEntry` render the list and controls.
Native dialogs, source-file checks, and atomic writes remain in the Electron file
service and editor window.

## `.ht`

HighTex document written in the **HighTex Document Language**.

> **Status:** Currently unavailable

## `.htx`

HighTex document in an **XML-like format**.

This format must be compiled into a `.hightex` archive before it can be loaded by the editor.

> **Status:** Currently unavailable

## `.hts`

HighTex **snapshot document archive**.

Used to store a complete snapshot of a document together with its related resources in an archived format.
