# Author and release an HXC in Admin

Use **Format HXC** at `/document/formats` with the `manage categories` permission. Open the row for the numeric category ID the format serves. New formats need a category ID in the server directory so Desktop can list and install the release. Admin uses that ID for compatibility. The file package defines the Desktop structure, templates, and styling independently of the **Kategori lama** chapter editor.

## Author a draft

1. Open **Draf**. Start with **Buat draf** from a starter, or use **Impor paket atau folder** to bring in your own source. For a revision that should preserve the look of an existing category, start with that category's corresponding HXC.
2. Use the file tree and code editor for JSON, HTML, CSS, CSL, and XML. For changes that span files, use **Impor / ekspor sumber** to work in VS Code or another editor and import the revised source. Keep `format.json` at the source root.
3. Edit the name, description, variant, and optional academic scope in the format information. Use **Pengaturan halaman** for supported layout controls or edit the referenced presentation file. Set a new **Versi rilis** for any change to published files.
4. Select **Simpan draf**. If another admin has updated the stored draft, reload the latest revision and reapply your edits before saving.

| Import form | Contents |
| --- | --- |
| `.hxc` | A complete ZIP with `manifest.json`, matching category ID, and resource version |
| Source folder | `format.json` at the root plus its resources, with the release version supplied in Admin. The server builds the manifest. |

**Ekspor sumber** downloads a ZIP of the working files. Extract it before importing through the folder picker. Keep the unpacked source files together for version control and use a fresh archive when assembling an HXC for review. [Complete source example](./example.md).

## Review a candidate on Desktop

1. Select **Tinjau** after saving. Admin validates the draft and shows the source-file changes against the active release when one exists.
2. Select **Unduh .hxc**. Keep this reviewed archive together with the revision you plan to publish.
3. Use a sample thesis already stored in Desktop with the same category ID. Close the running app before starting the Desktop command. Run the installed Desktop executable, or set `hightex_executable` to its absolute path.

```sh
hightex_executable=/Applications/HighTex.app/Contents/MacOS/HighTex
"$hightex_executable" documents
"$hightex_executable" compile "sample-document-id" \
  --category-format="/path/to/kategori-101-draf-1.hxc" \
  --out="/path/to/sample-preview.pdf"
```

The CLI takes the document ID from the current workspace. The supplied HXC applies to that PDF request. The document's saved revision and the installed format selection stay in place. A package for a different category fails the preview. [Desktop CLI](../../../electron/service/cli-service.ts), [preview renderer](../../../src/document-export/category-draft-preview.tsx).

Review representative samples that reflect the scope of the change.

- For a compatibility-only update, compare the candidate against the existing output for the same document, profile, fonts, and assets. Check page breaks, text and image placement, page labels, index links, and reference destinations.
- For a template change, check missing optional data, long titles, both supervisor cases where applicable, editable content slots, and the contents of generated sheets.
- For layout or citation changes, check chapter and appendix boundaries, a multi-page table, and citations with multiple sources. Confirm that the bibliography and index links lead to the intended entries.
- After installing a candidate on a local catalog, use a new sample document to review the editor's sheet list and view the same content in PDF. Check document editing and viewer controls separately from the PDF.

## Publish and activate

Select **Versi minimum HighTex Desktop** in the draft before reviewing or
publishing. The selector shows stable releases whose binding lists have
synced. Choose the oldest available release that supports all bindings and
features in the package. Admin checks bindings against that release during
review and publication and includes the selected minimum in the archive and
catalog. You can save an incomplete draft while waiting for a release to sync.

When `HIGHTEX_CATEGORY_LATEST_ONLY=true`, use **Terbitkan dan aktifkan** in
**Tinjau**. Enter a higher stable version and review the current draft first.
Publishing verifies the reviewed digest, switches the catalog to that archive,
and removes earlier release rows for the same category in one transaction.
Desktop applies the new format when a document is opened. If a release needs
to be rolled back, publish the earlier source as a higher version.

The compatibility workflow uses separate publication and activation steps.

1. Return to **Tinjau** and select **Simpan rilis** for the saved draft you reviewed. Admin verifies the revision and the SHA-256 of the rebuilt archive before storing it. Every published resource version is reserved for that category.
2. Open **Rilis** and select **Aktifkan** for the intended version. This changes the active catalog entry. It is a separate action from saving the release.
3. In the Desktop sidebar, open **Kategori dokumen**, select **Periksa pembaruan**, then **Perbarui** on the selected category. Desktop verifies package size, digest, category, version, and its runtime definition before using it for new documents.
4. Create a sample document to confirm the selected format. A previously pinned document opens with its original digest.

To roll back catalog selection, activate an earlier released version in **Rilis**. **Gunakan paket awal** removes the active server revision so Desktop can use its bundled baseline or directory fallback after refreshing. Existing pins continue to refer to their saved revisions. The server keeps inactive release bytes available by digest. [Desktop update flow](../../../src/components/settings/category-section.tsx), [catalog verification](../../../electron/service/category-format-catalog.ts).

## Local server and API

After publishing a Desktop release, CI submits the resolver's binding list
through the authenticated release snapshot endpoint. The server saves the
list with the Desktop release and uses it for HXC validation. A version is
available for selection once its binding list is saved.

The Laravel server owns format drafts, releases, and active pointers in the `category_format_drafts`, `category_format_releases`, and `category_format_active` tables. Each release stores the archive bytes and digest. The Admin workflow rebuilds archives with sorted file paths and fixed ZIP timestamps so the saved review can be compared by digest. The server asset validator runs Bun via `SCANNER_BUN_BINARY` and checks scoped styles and CSL rendering.

On an initialized **local** server with the matching category rows, run the baseline command from the server checkout. By default it checks the archives. Add `--write` on the local database to store them as starter releases and keep the active catalog selection in place.

```sh
php artisan category-formats:baseline
```

To initialize an empty release catalog, add `--write --activate`. The command
uses the original bundled bytes and refuses to replace a different active
release, an Admin-published release, or a conflicting digest at the same version.

| Endpoint | Contract |
| --- | --- |
| `GET /api/categories` | Legacy directory and fallback metadata |
| `GET /api/category-formats` | Active release metadata includes `categoryId`, `resourceVersion`, `digest`, `size`, and the optional ISO timestamp `publishedAt`. An empty active catalog returns an empty array. |
| `GET /api/category-formats/{category}/{digest}` | Exact archived bytes with media type `application/x-hightex` and an immutable cache policy. The digest is lowercase hexadecimal SHA-256. |
| `GET /category/{category}/format/draft/{revision}` | Authenticated Admin review download. `X-HighTex-Format-Digest` identifies the reviewed bytes. |

The main server owners are `CategoryFormatController`, `CategoryFormatArchive`, `CategoryFormatAssetValidator`, and the `category-formats:baseline` Artisan command. Desktop uses `CategoryFormatService` to combine directory, bundled, and installed metadata, and `CategoryPackageStore` to persist verified archives. [Desktop format service](../../../electron/service/category-format-service.ts), [Desktop package store](../../../electron/service/category-package-store.ts).

## Installer category snapshot

The release workflow reads active revisions from `GET /api/category-formats`,
then downloads each archive from `GET /api/category-formats/{category}/{digest}`.
The script checks size, SHA-256, category ID, resource version, and the Desktop
format definition.
The workflow also fetches `GET /api/categories` for the offline directory.
All platform builds use the same `category-snapshot.tar.gz`, which is attached
to the GitHub release so the tag can be rebuilt with the same category versions.

CI writes the `category-formats/catalog.sql` seed after it validates the
downloaded archives. Desktop imports the identities and layout compatibility
flags into the existing `hightex.db` through `CategoryFormatCatalogModel`.
The installer seed and the synced catalog have separate records in the same
table. Desktop can open bundled packages offline and keeps a newer verified
revision that is already installed.

For a local installer build, download a snapshot from the configured server
into `.installer-categories.local` before packaging.

```sh
bun scripts/create-category-snapshot.ts .installer-categories.local
```

[Release workflow](../../../.github/workflows/release.yml).

## Resolve common failures

| Symptom | Check |
| --- | --- |
| Admin cannot import a package | Confirm that the manifest category ID matches the Admin row, files are directly under the ZIP root, and every asset is declared. Check file count, size, and case-sensitive paths. |
| Review fails for a template | Check the named file, one root element, known field names, required slots, and the correct anchor. Apply the same requirements to alternate templates. |
| Review fails for a style or CSL file | Inspect the named file and validation message. Check that CSS references package assets and that both locale files and an in-text CSL style are present. |
| Admin reports the asset validator is unavailable | Check that the server can execute Bun and resolve the dependencies of `scripts/categories/validate-assets.mjs`. |
| The draft has changed or the version is already published | Reload the stored draft. Use a new resource version and review it again before saving a release. |
| Desktop shows no update | Check that the release is active for the category, then refresh the directory and format catalog. The Settings action appears when the advertised digest differs from the current one. |
| A pinned document cannot load its format | Restore access to the matching archive by digest. Installing the currently active revision does not recover an older pinned archive. |
