# HighTex category packages (.hxc)

A category package describes the rules of an academic document format. It supplies the order of chapters and front matter, templates for fixed and generated sheets, bindings to document data, layout options, and citation resources. Format maintainers can publish a new revision through Admin when a study program changes its writing guide.

| Guide | What it covers |
| --- | --- |
| [Field reference](./reference.md) | Every field's allowed values, required fields, defaults, and runtime behavior |
| [Settings and bindings](./reference.md#settings-and-editable-data) | Field types, all `from` paths, fallback behavior, and formatting options |
| [Complete example](./example.md) | A thesis package with source files in Markdown and commands to assemble it |
| [Admin and releases](./admin.md) | Authoring, validation, PDF review, activation, and compatibility checks |
| [Desktop guide](../../users/id/format-naskah.md) | Choosing a format, checking for updates, and editing sheets |

## What belongs in the package

| Data | Owner |
| --- | --- |
| Format name, description, variant, campus and study program, chapter structure | `format.json` |
| Required wording and layout for cover, approval, declaration, and other fixed sheets | Package HTML, CSS, and assets |
| Which document or profile fields appear on a sheet | Package settings and template bindings |
| Title, keywords, author information, dates, chapter prose, figures, and references | The document or its workspace profile, according to the binding |
| Lists of contents, tables, figures, abbreviations, references, and CV | HighTex generates entries from the document or profile and places them in package templates |
| Local choice of a particular format revision for a document | Desktop workspace metadata |

An editable abstract illustrates the boundary. The package supplies its heading, keywords row, and layout. The author edits the abstract prose in the editor. Changing the abstract template in Admin creates a candidate format revision. Saving the abstract prose changes the document.

The study-program slug describes where the format applies, for example `si-uin-suska`. The integer category ID remains the lookup key used in documents, archives, and release endpoints. The legacy category directory still provides IDs and fallback metadata. The HXC supplies its own chapter structure and presentation. [File formats](../files.md), [package metadata schema](../../../shared/category-format.schema.json).

## Identity and compatibility

The archive uses schema version `1`. Its `resourceVersion` identifies a release within a category. Desktop verifies the category ID, resource version, and SHA-256 digest of the exact ZIP bytes. The [schema file](../../../shared/category-format.schema.json) declares `https://hightex.jefyokta.dev/schema/category-format.schema.json` as its JSON Schema identity. The installed validator loads the schema from the application.

A portable `.hightex` v2 file records the category ID for format lookup. Its archive carries the user's document data. A pinned HXC revision lives in the local workspace, and Desktop caches the verified HXC bytes by digest.

| Situation | How Desktop resolves the format |
| --- | --- |
| Open a local document with a pinned revision | Load that digest from the cache or recover the exact package from the server. A recovery failure surfaces as an error. |
| Open an existing document without a pin | Use the shipped HXC for that category when present. The legacy directory provides the fallback for categories without a shipped package. |
| Create a document | Use the revision selected locally through format updates, or the shipped package for that category when available. |
| Import a portable file into an existing local document of the same category | Retain the existing local pin. |
| Import a portable file into a fresh workspace | Resolve by the category ID using the shipped format or legacy fallback. |
| Install a format update or activate a server release | Installing changes the local selection for new documents. Existing pins still resolve their own digest. |

Keep the exact HXC revision with material that requires reproducing a custom layout in another workspace. A portable document alone provides category-level lookup. [Local format resolution](../../../src/editor/storage/document-category-format.ts), [package storage](../../../electron/service/category-package-store.ts).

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
