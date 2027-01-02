# HighTex category packages (.hxc)

A category package describes the rules of an academic document format. It supplies the order of chapters and front matter, templates for fixed and generated sheets, bindings to document data, layout options, and citation resources. Format maintainers can publish a new revision through Admin when a study program changes its writing guide.

| Guide | What it covers |
| --- | --- |
| [Field reference](./reference.md) | Every field's allowed values, required fields, defaults, and runtime behavior |
| [Settings and bindings](./reference.md#settings-and-editable-data) | Field types, all `from` paths, fallback behavior, and formatting options |
| [Complete example](./example.md) | A thesis package with source files in Markdown and commands to assemble it |
| [Admin and releases](./admin.md) | Authoring, validation, PDF review, activation, and compatibility checks |
| [VS Code extension](./vscode.md) | Workspace-local commands for validation, diagnostics, and live preview |
| [Desktop guide](https://hightex.jefyokta.dev/docs/format-naskah) | Choosing a format, checking for updates, and editing sheets |

## What belongs in the package

| Data | Owner |
| --- | --- |
| Format name, description, variant, campus and study program, chapter structure | `format.json` |
| Required wording and layout for cover, approval, declaration, and other fixed sheets | Package HTML, CSS, and assets |
| Which document or profile fields appear on a sheet | Package settings and template bindings |
| Title, keywords, author information, dates, chapter prose, figures, and references | The document or its workspace profile, according to the binding |
| Lists of contents, tables, figures, abbreviations, references, and CV | HighTex generates entries from the document or profile and places them in package templates |
| Last applied format revision | Workspace metadata and the v3 document manifest |

An editable abstract illustrates the boundary. The package supplies its heading, keywords row, and layout. The author edits the abstract prose in the editor. Changing the abstract template in Admin creates a candidate format revision. Saving the abstract prose changes the document.

The study-program slug describes where the format applies, for example `si-uin-suska`. The integer category ID remains the lookup key used in documents, archives, and release endpoints. The legacy category directory still provides IDs and fallback metadata. The HXC supplies its own chapter structure and presentation. [File formats](../files.md), [package metadata schema](../../../shared/category-format.schema.json).

Maintainers can validate and visually preview an unpacked source folder without saving or publishing it. `bun run hxc:validate <folder> --category=<id>` checks the source in memory, and `bun run hxc:dev <folder> --document=<id> --category=<id>` re-renders a PDF in the OS temp directory as files change. Add `--preview=html` for a standalone HTML preview or use the default live HTML panel in VS Code. Admin remains the owner of drafts, releases, and publication. [Admin and releases](./admin.md#review-a-candidate-on-desktop). The same workflow is available inside VS Code through the workspace-local [extension](./vscode.md).

## Identity and compatibility

The archive uses schema version `1`. Its `resourceVersion` identifies a release within a category. Desktop verifies the category ID, resource version, and SHA-256 digest of the exact ZIP bytes. The [schema file](../../../shared/category-format.schema.json) declares `https://hightex.jefyokta.dev/schema/category-format.schema.json` as its JSON Schema identity. The installed validator loads the schema from the application.

A portable `.hightex` v2 file records the category ID. Version 3 also records the last applied resource version and digest. Neither embeds the HXC archive. Desktop caches verified packages by digest.

| Situation | Resolution under the latest-release policy |
| --- | --- |
| Create, import or open for editing | Select the latest known compatible release from the installer, local installation and catalog. Reject downgrades and conflicting digests for the same version. |
| Update a category with open editors | Notify affected windows. Keep the superseded download until its last window switches or closes. Each editor can defer independently and continue saving with its active revision. |
| Reload with a newer revision | Flush edits and validate authored sections before changing the pin. A conflicting structure leaves the draft intact. |
| Switch to another category | Confirm the plan, keep exact IDs, then match remaining chapters by print position. Commit chapter changes, graph removal and the target revision in one transaction. Version snapshots keep their original rows. |
| Category without an HXC release | Resolve the legacy directory entry where available. A required missing package blocks opening. |

[Local format resolution](../../../src/editor/storage/document-category-format.ts), [category changes](../../../src/editor/storage/document-category-change.ts), [package storage](../../../electron/service/category-package-store.ts).

## Editor and export

Desktop composes a document from editable sources, static templates, and generated sections. Static and generated sheets have DOM viewers in the editor and participate in navigation. Some viewers expose controls for their source data, such as keywords and abbreviations. The editor stores editable source content and builds generated views on demand.

A custom package supplies the format to both the editor and whole-document PDF composition, including section order, layout options, sheet templates, and citation rules. The shipped compatibility packages use the existing Desktop layout on the main export path. Check page breaks, page labels, index destinations, and content placement in Desktop when reviewing a new release. A schema pass confirms the package contract and leaves rendering behavior to that review. [Category entry point](../../../src/document-engine/category/index.ts), [editor navigation](../../../src/editor/document/category-navigation.ts), [document export](../../../src/document-export/document-render.ts).

## Shipped compatibility packages

The server checkout stores six compatibility archives at resource version
`1.0.0` under `database/seeders/fixtures/category-formats/`. Use the matching
archive as the reference for section IDs, order, assets, and citation behavior.
The server records their compatibility status with each release. The installer
snapshot includes that status for the packages it ships.

| Category ID | Format | Variant | Source archive |
| --- | --- | --- | --- |
| 1 | Rancang Bangun | Tugas Akhir | `category-1.hxc` |
| 2 | Rancang Bangun | Proposal | `category-2.hxc` |
| 3 | Analisa | Tugas Akhir | `category-3.hxc` |
| 4 | Analisa | Proposal | `category-4.hxc` |
| 5 | Rancang Bangun | Kerja Praktik | `category-5.hxc` |
| 6 | Analisa | Kerja Praktik | `category-6.hxc` |

Run these commands from the server checkout to inspect a compatibility archive.

```sh
baseline=database/seeders/fixtures/category-formats/category-1.hxc
unzip -l "$baseline"
unzip -p "$baseline" format.json
unzip -p "$baseline" settings.json
unzip -p "$baseline" templates/cover.html
```
