# External references

The Chrome connector lives in the separate `../hightex-ext` project. Its UI and Chrome entry points are under `src/connector/`; capture uses the
existing registry and scraper classes under `src/translator/`. The connector reuses its React UI controls, BibTeX edit/copy/citation
workflow, background task pattern and Scholar export action. The new capture
reads the rendered page through `activeTab`/`scripting`, preferring Highwire,
Dublin Core and JSON-LD metadata. Missing names/dates remain missing.

## Direct browser connector

`shared/reference-connector.ts` owns discovery and direct saving through the
loopback service at `http://127.0.0.1:23120`. Both projects carry a versioned copy.
`ReferenceConnectorServer` binds only to loopback, checks Host and extension
origin/identity, provides a random per-process session token, bounds request
bodies and requires the expected active workspace on every save. The Chrome
worker has explicit host permission for loopback. Ordinary web origins cannot
use the endpoint.

The save request enters ExternalReferenceInbox with its client-generated ID and
`save: true`. ExternalReferenceDialog's guarded receiver processes these requests
without displaying a second form. It uses the existing citation validation and
ReferenceRepository.importBibtex with equivalent reuse. Main replies with a
saved receipt only after the main-frame renderer confirms the committed key.
Receipts are persisted before removing requests. Lost acknowledgements reuse the
request ID; repository equivalence also covers a crash between database commit
and acknowledgement. Validation and persistence failures never acknowledge a save.

The extension keeps explicit deliveries in its browser history. Saved state is
bound to the same request ID, exact BibTeX revision and confirmed workspace/key.
Offline delivery remains queued, resumes on connection discovery/background alarm,
and cannot silently move to another workspace. A save action can request opening
`hightex://reference/connect`; this starts or focuses Desktop without a review
form. Editing newer fields while an older save is pending preserves the newer
draft. Capture alone prepares the editor and does not claim to save a reference.

## Legacy URL compatibility

Protocol version 1 remains available for older external senders:

```text
hightex://reference/add?v=1&data=<URLSearchParams-encoded JSON>
```

`data` contains normalized metadata or a single `{format: "bibtex", bibtex: "..."}`.
The full URL is limited to 7500 characters and BibTeX input to 6000 characters.
Both projects carry `shared/external-reference.ts`. Legacy links retain their
review form and may be dismissed. The browser connector uses the direct transport.
The inbox retains up to 20 pending requests and the last 200 save receipts; the
worker serializes batch delivery instead of filling the inbox. Workspace switching
and migration are guarded at both transport and IPC boundaries. Main-window,
main-frame ownership is required for pending/dismiss/complete IPC. Document text
is not modified by saving references to the library.

`citation-serialization.ts` scopes citation-js's Unicode output configuration to
a synchronous conversion and restores it afterwards. Imported metadata and edits
use this serializer because the bundled legacy converter drops unsupported
Unicode scripts in ASCII mode. BibTeX imports retain publication properties
that CSL cannot represent, while filtering abstracts and internal Zotero fields.

## Workspace ownership

`ReferenceRepository` matches each import against the current workspace and
the earlier entries in its batch inside one Dexie write transaction. Both CSL
metadata and additional BibTeX fields participate. A matching DOI alone cannot
establish equivalence. Unreadable archive entries match only identical bytes.
New records have no document owner. Existing keys and legacy ownership markers
remain intact. Only the library's usage-checked cleanup may remove them.

Document imports remap grouped citations before storing chapters. Portable
snapshots include the keys used across all stored chapter versions. The live
editor also resolves references in its unsaved buffer. Edits to shared metadata
affect every local consumer, including branches and recovery copies. Opening a
shared snapshot continues to use its own archived metadata.

## Verification

Focused tests cover protocol validation, malformed/oversized input, workspace
and frame ownership, durable queue semantics, import/retry and source integrity:

```sh
bun test tests/reference-connector.test.ts tests/external-reference.test.ts tests/external-reference-ipc.test.ts tests/reference-repository.test.ts tests/document-deep-link.test.ts
```

The bounded native fixture uses temporary app data and a Chrome API shim. It
checks the real Electron main IPC, renderer, IndexedDB, library updates, save
failure/retry, Unicode, cancellation and popup handoff. Build its isolated host
module, then launch it sequentially:

```sh
bun build tests/integration/external-reference-host.ts --target=node --format=cjs --external electron --outdir /tmp/hightex-reference-host
env -u ELECTRON_RUN_AS_NODE HIGHTEX_REFERENCE_HOST=/tmp/hightex-reference-host/external-reference-host.js node_modules/.bin/electron tests/integration/external-reference.cjs
```

`HIGHTEX_CHROME_EXTENSION` can override the sibling connector path. These fixtures
do not establish real Chrome permissions, OS protocol delivery, installed-app
launch, live publisher metadata or Scholar network availability. Verify those
manually with the unpacked extension and an updated Desktop installation.

Chrome API references: [activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab),
[scripting](https://developer.chrome.com/docs/extensions/reference/api/scripting),
[tabs](https://developer.chrome.com/docs/extensions/reference/api/tabs).
