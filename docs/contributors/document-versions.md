# Storage and version summary

The editor's save menu opens **Storage and versions**. Workspace data, an external
`.hightex` file, cloud content, and an immutable submission have separate owners.

| Area          | Owner and meaning                                                                                                                                                                                                 |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Workspace     | Existing `flushDocumentChanges` and serialized writes confirm current editor changes when Check local save is selected. Settings drafts remain explicit.                                                          |
| External file | `useSaveDocument`, `DocumentSaving` and `DocumentFileSource` retain the file path, outcome, missing/external-change state and baseline comparison.                                                                |
| Cloud         | `readDocumentVersions` reads the session, local binding and current server commit. Matching the binding means cloud has not changed since the last accepted transfer; it does not compare current editor content. |
| Submission    | The existing history client returns immutable receipts. The summary shows the newest server record per recipient, with its own status and timestamp.                                                              |

Local confirmation waits for the source observer's initial baseline and the
existing flush/write promises. An editor update or observed source change clears
it, including when the external file was already dirty. A document settings draft
remains visible. There is no additional persistence queue, polling, archive export
or fingerprint for this panel. Checking local save can persist pending editor
changes through their owner. It does not apply settings drafts or write an
external file, cloud version or submission.

Remote reads start while the summary is open. Session/workspace changes and
offline transitions discard remote receipts. Changed session/binding responses
are rejected. Failed history remains unknown rather than empty. Available,
parseable dates and the last-check time do not promise permanent synchronization.

Save reuses the file action. Open cloud workspace/Open submissions focus the main
window through `EditorHandler` and `Application`; IPC requires an editor sender
and accepts only `cloud` or `submissions`. Existing transfer, comparison, conflict
and submission checks remain with their owners. Navigation does not upload,
submit or close the editor automatically.

```sh
bun test tests/document-versions.test.ts tests/editor-workspace-navigation.test.ts
bun run test:integration:document-versions
```

The DOM fixture uses the actual component, native IndexedDB and fixture IPC in a
temporary Chrome profile. It covers local invalidation, file/remote separation,
recipient summaries, offline/error/account states, narrow layout and live ID/EN.
It does not run packaged Electron. It needs the
sibling server's installed Puppeteer and a local Chrome executable; pass
`--server-dir`/`--chrome-path` if needed. The default executable path is macOS
specific. The fixture does not install/download a browser.

The new navigation IPC can also be checked with one isolated native fixture:

```sh
env -u ELECTRON_RUN_AS_NODE ./node_modules/.bin/electron tests/integration/editor-workspace-navigation.cjs
```

It uses the actual preload, IPC handler, shared route table, React subscriber and
real BrowserWindows. It verifies creating/showing, restoring/reusing, recreating,
rejecting other senders/targets and consuming a route received before subscription.
The three production Application navigation methods are extracted unchanged into
the test host; the rest of application startup/createWindow is a fixture adapter.
It uses temporary userData and developer transforms, builds no application or
installer, and runs sequentially with other native/browser fixtures. This is
bounded IPC/window evidence on the host platform, not packaged-app acceptance.

## Continue local writing

The document actions menu also offers **Changes since submission** for a student
cloud workspace. It opens the existing shared comparator on demand; multiple
recipients require a choice. This does not add change counters or guess at local
equivalence from update dates. See [submission comparison](./guidance-revisions.md#comparisons)
for binding, retention, session and read-only snapshot rules.

The local document list's **Continue writing** action opens the most recently
updated authored main document through existing `editor.open(id, file)` IPC.
The button shows the target document's title on a truncated second line; its
native tooltip and accessible label retain the full title.
`recentDocuments` in `utils/document-list.ts` also supplies sidebar recents, with
the same exclusions for branches, recovery copies and missing/invalid timestamps.
This selects by update history, rather than last-opened history. Once opened, the
editor independently resumes the last successfully displayed chapter through its
workspace-local [reading preference](./editor-persistence.md#reading-position-and-recovery-branches).

The action uses the list's pending guard and existing failure notice, stays out
of selection/search/category-filter contexts, and follows its IndexedDB updates.
It adds no authored metadata, new database, login or cloud prerequisite. Import
and new-document actions remain available. A failed category refresh does not
block local continuation.

Cloud and review clients own separate session nonces for the same server/account.
Version summaries request review context before reading submission history and
verify it again afterwards. Unavailable review context leaves submissions unknown;
it does not turn a valid cloud receipt into an empty successful submission history.

```sh
bun test tests/recent-documents.test.ts
bun run test:integration:continue-writing
```

The UI check uses the actual local Dashboard/DocumentList and native IndexedDB
with fixture IPC in temporary Chrome. It covers source preservation, duplicate
clicks, live deletion, offline/category failure, handled open failure, ID/EN and
390 px. It verifies the IPC arguments; it does not launch a real editor window or
prove packaged application startup. Existing editor/window verification retains
its separate scope.
