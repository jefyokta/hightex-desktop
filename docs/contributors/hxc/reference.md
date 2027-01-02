# HXC field reference

Use these tables to look up a field before editing an HXC. **Required** means the property must be present in its containing object. Optional fields describe what happens when they are omitted. The format objects reject unknown properties. `fields`, `values`, and `sections` accept keys under the rules documented below. [JSON Schema](../../../shared/category-format.schema.json).

- [Manifest and archive paths](#manifest-and-archive-paths)
- [Format metadata, navigation, and print order](#format-structure)
- [Settings, all binding sources, and transforms](#settings-and-editable-data)
- [HTML elements, attributes, and slots](#template-html)
- [Presentation, numbering, and CSS](#presentation-and-css)
- [Citation modes and resources](#citation)

## Manifest and archive paths

An HXC is a ZIP with `manifest.json` and `format.json` at the root. The manifest requires every field in the table except `minDesktopVersion`.

| Field | Accepted values |
| --- | --- |
| `format` | `"hightex-category"` |
| `schemaVersion` | `1` |
| `categoryId` | Integer from `1` to `9007199254740991`. Match the category ID in Admin. |
| `resourceVersion` | `N.N.N`, optionally followed by `-` and one or more alphanumeric parts separated by dots or hyphens. Maximum 64 characters. For example, `1.2.0` or `1.2.0-review.1`. |
| `minDesktopVersion` | Optional stable HighTex Desktop version, for example `1.12.0`. Set it to the first release that supports every binding and feature required by the package. Desktop shows an app-update prompt when the installed version is below this minimum. |
| `entrypoint` | `"format.json"` |
| `assets` | Unique paths for all files other than `manifest.json` and `format.json`, including settings, presentation, templates, and all resources. |

Use case-sensitive, relative paths separated by `/`. Each segment starts with a letter or digit and can contain letters, digits, dots, underscores, and hyphens. Package references are relative to the ZIP root unless a template or stylesheet resolves its own asset URL. Use `.json`, `.html`, `.css`, `.csl`, or `.xml` for UTF-8 text. Admin accepts `.png`, `.jpg`, `.jpeg`, `.webp`, `.woff`, `.woff2`, `.ttf`, and `.otf` as binary assets. Store their raw bytes in the ZIP. Admin's draft representation uses Base64 for binary assets.

For Admin, use at most 200 source files including `format.json`, plus the generated manifest. The ZIP and expanded data each have an 8 MiB limit. Include file entries directly, without separate directory entries or hidden metadata. The release catalog carries the SHA-256 of the ZIP bytes. [Desktop archive reader](../../../src/document-engine/category/archive.ts), [Admin workflow](./admin.md).

## Format structure

### Metadata and file references

| Field in `format.json` | Required | Accepted values and effect |
| --- | --- | --- |
| `name` | Yes | Nonempty display name for the format. |
| `keywords` | No | Set `{"autoOrder": false}` to display keywords in the author's input order. The default is `true`. |
| `description` | No | 1–500 characters with at least one non-whitespace character. Shown with the selected format in the Desktop picker. |
| `variant` | Yes | `thesis` for Tugas Akhir, `proposal` for Proposal, or `intern` for Kerja Praktik. |
| `academicScope` | No | Object with all three keys below. Adds the program and campus to the format's metadata. |
| `academicScope.slug` | In scope | Lowercase letters and digits separated by single hyphens, up to 80 characters. For example, `si-uin-suska`. The numeric category ID still identifies the archive. |
| `academicScope.institution` | In scope | Campus name, 1–160 characters with at least one non-whitespace character. |
| `academicScope.studyProgram` | In scope | Program name, 1–160 characters with at least one non-whitespace character. |
| `minimumDocument` | Yes | `true` skips static chapter construction in the legacy compiler. `false` uses the regular path. All six bundled formats use `false`. |
| `settings` | Yes | Path to a `.json` file with binding definitions and optional constants. |
| `presentation` | No | Path to a `.json` file with page and template presentation options. Omission leaves those options to the application. |
| `navigation` | Yes | Nonempty array of source entries. |
| `print` | Yes | Section order, templates, and print resources. |
| `citation` | Yes | Citation mode and resources. |

[Format schema](../../../shared/category-format.schema.json), [Desktop format picker](../../../src/components/local/document-dialog.tsx), [legacy static chapter builder](../../../src/compiler/builder/static-chapter-builder.ts).

### Navigation entries

Each entry requires a unique `id`, a nonempty `title`, and an `editor` value. An ID starts with a letter or digit and can contain letters, digits, and hyphens. Keep IDs stable on revisions of an existing format so stored content retains its section identity.

| `navigation[].editor` | When to use it |
| --- | --- |
| `front-matter` | Editable front matter like an abstract or foreword. Reference its ID from `print.front[].content`. |
| `chapter` | A numbered body chapter. Include its ID in `print.chapters` to print it. |
| `appendix` | Editable appendix source. Use the ID `attachment`. |
| `abbreviations` | Associates the abbreviations index viewer with a navigation entry for managing aliases. |
| `cv` | Associates the generated CV viewer with a navigation entry. Its contents come from the profile. |

Static sheets and generated indexes enter the editor's sheet list from the print definitions. A static cover needs its template in `print.front`. [Editor navigation](../../../src/editor/document/category-navigation.ts).

### Print composition

| Field under `print` | Required | Accepted values and effect |
| --- | --- | --- |
| `styles` | Yes | One or more distinct `.css` paths for the legacy print host. |
| `front` | Yes | One or more front sheets, each with a distinct `id` and an HTML `template`. |
| `front[].content` | No | ID of a `front-matter` source. Use each source once. Omit for a sheet rendered from template and bindings alone. |
| `front[].when` | No | Condition object. The sheet is included in print if the condition matches. Omit to include it without a condition. |
| `front[].cases` | No | Nonempty array of distinct objects, each with a `when` condition and a `.html` `template`. The first match wins. HighTex falls back to the main template. |
| `frontMatterOrder` | No | Array containing every `front[].id` and every index anchor exactly once. The default order is all front sheets followed by all indexes. |
| `indexes` | Yes | Four entries, one for each generator in the table below. Each requires `generator`, `anchor`, and a `.html` `template`. |
| `chapters` | Yes | Ordered array of distinct chapter IDs. Each is a string from `"1"` to `"9999"` without leading zeroes and must match a `chapter` source. An empty array is valid. |
| `bibliography` | Yes | Object with `anchor: "biblio"` and `.html` `template`. The presentation section ID is `bibliography`. |
| `appendix` | Yes | Object with `content: "attachment"`, `anchor: "attachment"`, a `.html` `template`, and optional `pages`. |
| `afterPagination` | Yes | Exactly one object with `generator: "cv"` and a `.html` `template`. Optional `cases` use the same first-match rules as front sheets. |

Section IDs are unique across front sheets, indexes, chapters, bibliography, appendix, and CV. A condition requires both `field` and `equals`. Set `field` to a settings binding declared with `type: "boolean"`. Set `equals` to `true` or `false`. A missing value only behaves like false if the binding itself resolves to false, for example through `format: "present"`.

| `indexes[].generator` | Required `indexes[].anchor` | Generated sheet |
| --- | --- | --- |
| `contents` | `toc` | Daftar Isi |
| `tables` | `tot` | Daftar Tabel |
| `figures` | `tof` | Daftar Gambar |
| `abbreviations` | `toa` | Daftar Singkatan |

[Format validation](../../../src/document-engine/category/format.ts), [template selection](../../../src/document-engine/category/templates.ts).

### Appendix page policy

`print.appendix.pages` is optional. With it omitted, the standard appendix numbering uses a letter and page number, such as `A - 1`.

| Field under `print.appendix.pages` | Required | Accepted values and effect |
| --- | --- | --- |
| `sequence` | Yes | `per-appendix` restarts numbering at each first-level appendix heading, for example `A - 1`, `A - 2`, `B - 1`. `continue-body` continues the body's count. |
| `numberOnOpeningPage` | Yes | `true` shows the label on each appendix's opening page, subject to page-number visibility. `false` hides that label on the page while retaining it for references. |
| `boundary` | No | Only `"heading-1"` is accepted. The canonical layout identifies starts by first-level headings. |
| `label` | No | Only `"{appendix} - {page}"` is accepted. This is the pattern used by `per-appendix`. |

[Appendix label implementation](../../../src/document-engine/appendix-page-labels.ts), [document numbering](../../../src/document-engine/numbering.ts).

## Settings and editable data

The JSON file referenced by `format.settings` requires `fields` and accepts an optional `values` object. Both allow an empty object. Field keys start with a letter or digit and may include hyphens. Constant keys start with a letter and may include digits or hyphens. Constants accept a string, a boolean, or an array of strings. Use `category.<key>` in `from` to read one.

### Field properties

| Field under `fields.<key>` | Required | Accepted values and effect |
| --- | --- | --- |
| `type` | Yes | `text`, `text-list`, `boolean`, `date`, or `person`. See the type table below. |
| `from` | Yes | Nonempty array of distinct dot-separated source paths. Each segment starts with a letter and may contain letters, digits, underscores, or hyphens. The first available value wins. |
| `format` | No | One of the six transforms below. Omit to return the resolved value as supplied. |
| `empty` | No | `keep` (default) accepts an empty string as a value. `missing` skips an empty string and continues to the next source. Both skip null and undefined. Boolean `false` and an empty list still count as present. |
| `default` | No | String, boolean, or array of strings. Used if all sources are missing, then passed through the same transform. With omission, a missing value remains undefined before transformation. |
| `label` | No | Nonempty descriptive string. Editor controls come from the existing application UI. |

| `type` | What it describes | Typical use |
| --- | --- | --- |
| `text` | Single string | Title, name, NIM, or text constant |
| `text-list` | Array of strings | Keywords with a `comma-italics` or `comma-spans` slot |
| `boolean` | True or false | `when` and `cases`. Use a boolean source or a transform like `present`. |
| `date` | Date supplied by the app | A document date with a date transform |
| `person` | Profile or person object | Presence check with `present`. Bind an individual name path to display a name. |

The resolver preserves the source value's type and applies `format` after choosing a value. A string date default, for example, still reaches a date formatter as a string. Plain template interpolation displays strings and numbers. Conditions compare the resolved value to a boolean. [Field resolver](../../../src/document-engine/category/fields.ts), [template renderer](../../../src/document-engine/category/templates.ts).

### Binding sources supported by Desktop

Admin validates the path syntax, checks that template fields are declared, and
checks binding sources against the selected Desktop release before publishing.
Each `category.<key>` binding must have a key in `settings.values` during review.
Desktop checks binding support again when it loads the package. For a newly
introduced source, select the first supported release as the Desktop minimum.

| Value in `from` | Source value |
| --- | --- |
| `document.title` | Document title |
| `document.altTitle` | Alternate title |
| `document.keywords.indonesian` | Indonesian keyword list |
| `document.keywords.english` | English keyword list |
| `document.config.consentDate` | Approval date |
| `document.config.defenseDate` | Final defense date for both abstracts. Legacy files without this field display the statement date. An explicitly cleared date stays blank. |
| `document.config.validityDate` | Ratification date |
| `document.config.statementDate` | Statement date |
| `document.config.kaprodi.name` | Head of study program's name |
| `document.config.kaprodi.nip` | Head of study program's NIP |
| `document.config.intern.onsite_at` | Internship site or organization |
| `document.config.intern.advisor.name` | Internship supervisor's name |
| `document.config.intern.advisor.nip` | Internship supervisor's NIP |
| `document.config.intern.validity` | Internship validation date |
| `profile` | Resolved author profile object |
| `profile.name` | Author's name |
| `profile.nim` | Author's NIM |
| `profile.advisorName` | Primary supervisor's name |
| `profile.advisorNip` | Primary supervisor's NIP |
| `profile.secondAdvisor` | Second supervisor object, when present |
| `profile.secondAdvisor.name` | Second supervisor's name |
| `profile.secondAdvisor.nip` | Second supervisor's NIP |
| `profile.committee.chair.name` | Committee chair's name |
| `profile.committee.examiner1.name` | First examiner's name |
| `profile.committee.examiner2.name` | Second examiner's name |
| `print.inFrame` | Boolean supplied by the rendering host |
| `print.watermarked` | `true` when the PDF export includes HighTex's watermark; false in editor and ordinary renders |
| `clock.date` | Date when the template fields are resolved |
| `category.<key>` | Constant from `settings.values`. The key matches `[A-Za-z][A-Za-z0-9-]*`. |

Authors edit supported values through the existing document, profile, and viewer controls. Package constants are edited in Admin. Use a saved document date when the printed date needs to be reproducible on a different day. [Binding schema](../../../shared/category-format.schema.json), [document and config types](../../../src/types/storage.d.ts).

### Keyword order

The optional `keywords.autoOrder` boolean in `format.json` applies to both document keyword lists. When omitted or true, the editor and PDF show each list in alphabetical order using its own language. Capitalization and italic markers do not affect the order. Ties keep their input order. Editing always uses the original list, so switching formats preserves the author's order and markup. Other text lists retain their original order.

Older Desktop validators reject unknown format properties. Set the manifest's `minDesktopVersion` to the first compatible release when specifying `keywords`. Existing packages can omit the property to use automatic ordering.

### Field transformations

| `fields.<key>.format` | Output |
| --- | --- |
| `name-period` | Adds a final period to a nonempty name when it lacks one. Missing or non-string input produces an empty string. |
| `present` | Converts by JavaScript truthiness. Missing values, empty strings, and false produce false. Objects and arrays, including empty arrays, produce true. |
| `date-id` | Indonesian date with a two-digit day, full month, and year, for example `03 Mei 2026`. |
| `year` | Four-digit year for ordinary document dates, for example `2026`. |
| `month-day-en` | English month and two-digit day, for example `May 03`. |
| `ordinal-en` | Day suffix only, such as `st`, `nd`, `rd`, or `th`. |

The date transforms expect a Date from the application. A missing or non-Date input produces an empty string. [Date and ordinal helpers](../../../src/utils/date.ts).

## Template HTML

Use one root element, such as `<section>`. Bind text using `{{fieldName}}` or a same-named `data-hxc-slot`. Text bindings are inserted as text, so angle brackets in a value do not become HTML. Place slots and required anchors on descendants of the root.

| Element group | All allowed tags |
| --- | --- |
| Structure and headings | `section`, `div`, `h1`, `h2`, `h3`, `h4`, `p` |
| Inline | `span`, `sup`, `sub`, `strong`, `em`, `b`, `i`, `small`, `br` |
| Lists | `dl`, `dt`, `dd`, `ol`, `ul`, `li` |
| Tables | `table`, `thead`, `tbody`, `tr`, `th`, `td` |
| Resources and slots | `img`, `template` |

| Attribute | Accepted values and effect |
| --- | --- |
| `class`, `id`, `style`, `lang`, `colspan`, `rowspan`, `alt`, `role` | Standard HTML attributes for allowed elements. Use the required IDs for generated sections. |
| `data-static-image` | Marker accepted for compatibility with existing sheet markup. |
| `data-abstract-keywords` | Marks the keywords area so the editor can attach its keyword control. |
| `data-hxc-asset` | Package image path on an `img`, for example `assets/logo.png`. The renderer supplies the image source. |
| `data-hxc-profile-picture` | On an `img`, inserts the current author's profile photo when rendering a watermarked document. The template owns its position and size. The element is omitted if no profile photo is set. |
| `data-hxc-slot` | Name of a declared settings field or one of the generated slots below. |
| `data-hxc-format` | Optional field-slot formatting choice. `italics` interprets italic markup in a string. `comma-italics` does the same for a comma-separated string list. `comma-spans` builds a comma-separated list of plain spans. Omitting it inserts plain text for a scalar field. |

| Sheet | Required slots and anchors |
| --- | --- |
| Fixed front sheet | No required content slot. It can use declared field bindings. |
| Editable front sheet | One permanent `content` slot, for example `<div data-hxc-slot="content"></div>`. |
| Index | One `entries` slot and the matching `toc`, `tot`, `tof`, or `toa` ID. |
| Bibliography | One `entries` slot and `id="biblio"`. |
| Appendix | One `content` slot and `id="attachment"`. |
| CV | One `profileCv` slot and one `profilePicture` slot. |

A slot on `<template>` is replaced by its generated nodes. Use a regular element if a styled wrapper should remain. Generated entry links come from the app's renderers. The allowlist excludes authored `a` tags, raw image `src`, scripts, and event-handler attributes. [Template renderer](../../../src/document-engine/category/templates.ts).

## Presentation and CSS

| Field in the presentation file | Required | Accepted values and effect |
| --- | --- | --- |
| `paper` | Yes | `"A4"` only, 210 × 297 mm. |
| `defaults` | No | Section options shared across the document. |
| `groups` | No | Overrides for `introduction` (front sheets and indexes), `content` (chapters, bibliography, and CV), or `appendix` (`attachment`). Supply any subset. |
| `sections` | No | Overrides keyed by an existing front sheet ID, index anchor, chapter ID, `bibliography`, `attachment`, or `cv`. |
| `documentStyles` | No | Distinct paths to `.css` files for chapter content and template markup in the editor and its PDF export. |
| `templateStyles` | No | Distinct paths to `.css` files with scoped template styling. |
| `fonts` | No | Array of declared font faces. See the font table below. |
| `body` | No | Typography overrides for paginated content. See the font table below. |

The merge order is application options → `defaults` → group → section. Each layer changes only the properties it supplies. For example, overriding `marginsMm.left` in one group retains the other margins.

| Section option in `defaults`, `groups.<group>`, or `sections.<id>` | Accepted values | Effect when omitted from all package layers |
| --- | --- | --- |
| `marginsMm.top`, `right`, `bottom`, `left` | Finite numbers ≥ 0 in millimetres. Combined margins must leave at least 20 mm of horizontal and vertical content area. | Inherits the application geometry. The base is 30 mm on each side. |
| `pageNumber.position` | `top-left`, `top-center`, `top-right`, `bottom-left`, `bottom-center`, `bottom-right` | Standard placement is bottom-center for front matter and bottom-right for chapters and appendices. |
| `pageNumber.format` | `decimal` (`1`), `roman-upper` (`I`), `roman-lower` (`i`), `alpha-upper` (`A`), `alpha-lower` (`a`) | Standard format is lower-case Roman for the introductory group and decimal elsewhere. This changes the displayed form of the counter. |
| `pageNumber.visible` | `true` allows the label on numbered sections. `false` hides it from the page and keeps it available to reference targets. | Existing visibility rules apply. Unnumbered sheets remain unnumbered. |
| `repeatTableHeader` | Boolean. `true` repeats existing header rows when a table continues on another page. | Inherits application behavior, with a base of `true`. |
| `repeatTableCaption` | Boolean. `true` repeats an existing table caption on continuation pages. | Inherits application behavior, with a base of `true`. |

| Typography field | Required | Accepted values |
| --- | --- | --- |
| `fonts[].name` | In each face | Starts with a lowercase letter and can contain lowercase letters, digits, and hyphens. |
| `fonts[].file` | In each face | Package path ending in `.woff`, `.woff2`, `.ttf`, or `.otf`. |
| `fonts[].weight` | In each face | `100`, `200`, `300`, `400`, `500`, `600`, `700`, `800`, or `900`. |
| `fonts[].style` | In each face | `normal` or `italic`. Each name, weight, and style combination must be unique. |
| `body.font` | No | A family name declared in `fonts`. Omit to keep the application's font family. |
| `body.sizePt` | No | Number from 8 to 24 pt. Omit to keep the application's body size. |
| `body.lineHeight` | No | Unitless number from 1 to 3. Omit to keep the application's line height. |

List a shared stylesheet such as `styles/document.css` in `presentation.documentStyles` to style chapter content and generated sheets in the editor and its PDF export. Select a minimum Desktop release that supports `documentStyles`. Use `presentation.templateStyles` for rules specific to package markup. Those rules stop at the editable composition body. Use flat CSS rules and image URLs relative to the CSS file, and reference declared font families as `var(--hxc-font-<name>)`. Set page geometry and numbering through the presentation options. Scoped CSS rejects at-rules, nested rules, CSS escapes, HTML delimiters, and unsupported image or binding functions. `print.styles` remains the list of category stylesheets validated and embedded for category print output. [Presentation resolver](../../../src/document-engine/category/presentation.ts), [CSS and font validator](../../../src/document-engine/category/styles.ts), [pagination defaults](../../../src/pagination-engine/options.ts), [placement defaults](../../../src/pagination-engine/presentation/page-number.ts).

### Overriding Desktop styles

Use ordinary selectors in `documentStyles` for chapter text, headings, captions and tables. The same rules apply when HighTex measures the document for PDF export. To cap the width of a table, use `max-width` with a percentage or a length that resolves to pixels. HighTex fits the columns within that limit and the available space while preserving the saved column widths.

```css
h2 { font-size: 13pt; }
table { max-width: 95%; }
table p { font-size: 11pt; }
figcaption { text-align: left; }
```

Keep Desktop content defaults in the CSS `base` layer. Use `hightex-variants` for defaults that take precedence over the general rules, such as appendix labels and borderless grids. Both layers yield to scoped HXC rules. Reserve `!important` for internal layout constraints such as measured page gaps and fitted image dimensions.

Use `templateStyles` for generated rows, profile photos and bibliography entries. The profile picture class applies to the image inserted into the CV's `profilePicture` slot. A template can still set the size of the surrounding frame. Normal CSS specificity applies between HXC rules, including rules from `documentStyles`.

```css
.hxc-abbreviation-row { line-height: 1.75; }
.hxc-profile-picture { object-fit: contain; }
.csl-entry { text-indent: -1cm; padding-left: 1cm; }
.bibliography-warning { color: #974115; }
```

### Styling generated indexes

Ordinary rules in `templateStyles` override the built-in index defaults in the editor and PDF.

The table of contents and the lists of figures and tables share the same row classes. To change only the table of contents, give its template root a class such as `contents` and use it in the stylesheet.

```css
.contents .toc-row { margin-top: 3px; }
.contents .toc-text { font-weight: normal; text-transform: none; }
.contents .toc-page { font-weight: bold; }
```

## Citation

| `citation.mode` | Required resources | Inline behavior |
| --- | --- | --- |
| Omitted or `legacy-author-date` | `style` (`.csl`), `locales.inline` (`.xml`), `locales.bibliography` (`.xml`) | Preserves the citation behavior of shipped baseline formats. |
| `author-date-csl` | `style` (`.csl`), `locale` (`.xml`), `fallbackLocale` (`.xml`) | Citeproc renders `cite` (`@`) as parenthetical and `cite-a` (`#`) as narrative. |
| `numeric-csl` | `style` (`.csl`), `locale` (`.xml`), `fallbackLocale` (`.xml`) | Citeproc gives both actions the same numeric form, for example `[1]`. |

All paths refer to files in the package. `style` controls the inline format and bibliography. In legacy mode `locales.inline` and `locales.bibliography` localize their respective renderers. In the two shared CSL modes, `locale` supplies the primary language and `fallbackLocale` supplies fallback localization. Use `xml:lang` on locale roots and an in-text style with citation and bibliography definitions. Numeric styles preserve one number per source and reject collapsed ranges. Author-date styles reject repeated-citation position rules, including `position`, `et-al-subsequent-min`, and `et-al-subsequent-use-first`.

The shared CSL modes use document-wide citation order and link entries by reference key. An unresolved citation renders `[?]` with a diagnostic. BibTeX parsing remains in use. [CSL validation](../../../src/document-engine/category/format.ts), [citation processor](../../../src/document-engine/category/citation-processor.ts).

## Validation

JSON Schema checks the value shapes. Desktop and Admin also check file references, unique section IDs, the required generators and anchors, and valid boolean conditions. Admin checks HTML and required slots for packages with explicit presentation. Review the resulting layout with a sample document in [Admin and Desktop](./admin.md). Use the [complete source example](./example.md) to see how the files fit together.
