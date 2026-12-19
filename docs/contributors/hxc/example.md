# Example HXC thesis package

This example defines a thesis format for a fictional study program. It includes a fixed cover, an approval sheet for one or two supervisors, an editable abstract with keywords, all four indexes, one chapter, a bibliography, an appendix, and a generated CV. It sets margins once and overrides numbering by group. It uses numeric in-text citations.

Use a disposable category in your local Admin to try it. Replace `101` with that category's ID if it differs. The one-chapter structure is intended for a sample document. Use the matching [shipped baseline](./index.md#shipped-compatibility-packages) as your starting point for an existing category.

## Files

Save each block under the indicated path. The two locale XML files come from a shipped archive using the commands at the end.

```text
manifest.json
format.json
settings.json
presentation.json
styles/sheets.css
templates/cover.html
templates/approval.html
templates/approval-two.html
templates/abstract.html
templates/toc.html
templates/tot.html
templates/tof.html
templates/toa.html
templates/bibliography.html
templates/appendix.html
templates/cv.html
citation/numeric.csl
citation/id-ID.xml
citation/en-US.xml
```

### `manifest.json`

```json
{
  "format": "hightex-category",
  "schemaVersion": 1,
  "categoryId": 101,
  "resourceVersion": "1.0.0-demo.1",
  "entrypoint": "format.json",
  "assets": [
    "citation/en-US.xml",
    "citation/id-ID.xml",
    "citation/numeric.csl",
    "presentation.json",
    "settings.json",
    "styles/sheets.css",
    "templates/abstract.html",
    "templates/appendix.html",
    "templates/approval-two.html",
    "templates/approval.html",
    "templates/bibliography.html",
    "templates/cover.html",
    "templates/cv.html",
    "templates/toa.html",
    "templates/toc.html",
    "templates/tof.html",
    "templates/tot.html"
  ]
}
```

### `format.json`

```json
{
  "name": "Sistem Informasi",
  "description": "Contoh format tugas akhir Program Studi Sistem Informasi.",
  "variant": "thesis",
  "academicScope": {
    "slug": "si-universitas-contoh",
    "institution": "Universitas Contoh",
    "studyProgram": "Sistem Informasi"
  },
  "minimumDocument": false,
  "keywords": { "autoOrder": true },
  "settings": "settings.json",
  "presentation": "presentation.json",
  "navigation": [
    { "id": "abstract", "title": "ABSTRAK", "editor": "front-matter" },
    { "id": "1", "title": "PENDAHULUAN", "editor": "chapter" },
    { "id": "attachment", "title": "LAMPIRAN", "editor": "appendix" },
    { "id": "abbreviations", "title": "DAFTAR SINGKATAN", "editor": "abbreviations" },
    { "id": "cv", "title": "DAFTAR RIWAYAT HIDUP", "editor": "cv" }
  ],
  "print": {
    "styles": ["styles/sheets.css"],
    "front": [
      { "id": "cover", "template": "templates/cover.html" },
      {
        "id": "approval",
        "template": "templates/approval.html",
        "cases": [
          {
            "when": { "field": "hasSecondAdvisor", "equals": true },
            "template": "templates/approval-two.html"
          }
        ]
      },
      { "id": "abstract", "content": "abstract", "template": "templates/abstract.html" }
    ],
    "frontMatterOrder": ["cover", "approval", "abstract", "toc", "tot", "tof", "toa"],
    "indexes": [
      { "generator": "contents", "anchor": "toc", "template": "templates/toc.html" },
      { "generator": "tables", "anchor": "tot", "template": "templates/tot.html" },
      { "generator": "figures", "anchor": "tof", "template": "templates/tof.html" },
      { "generator": "abbreviations", "anchor": "toa", "template": "templates/toa.html" }
    ],
    "chapters": ["1"],
    "bibliography": { "anchor": "biblio", "template": "templates/bibliography.html" },
    "appendix": {
      "content": "attachment",
      "anchor": "attachment",
      "template": "templates/appendix.html",
      "pages": { "sequence": "per-appendix", "numberOnOpeningPage": false }
    },
    "afterPagination": [
      { "generator": "cv", "template": "templates/cv.html" }
    ]
  },
  "citation": {
    "mode": "numeric-csl",
    "style": "citation/numeric.csl",
    "locale": "citation/id-ID.xml",
    "fallbackLocale": "citation/en-US.xml"
  }
}
```

### `settings.json`

The displayed approving supervisors come from the workspace profile. `hasSecondAdvisor` selects the alternate sheet when a second supervisor name is set. `values.institution` is the cover's printed wording. `academicScope.institution` describes the format in the Desktop picker and Admin.

```json
{
  "values": {
    "institution": "Universitas Contoh",
    "studyProgram": "Program Studi Sistem Informasi"
  },
  "fields": {
    "institution": { "type": "text", "from": ["category.institution"] },
    "studyProgram": { "type": "text", "from": ["category.studyProgram"] },
    "title": { "type": "text", "from": ["document.title"] },
    "author": { "type": "text", "from": ["profile.name"], "default": "Nama penulis" },
    "advisor": { "type": "text", "from": ["profile.advisorName"], "default": "Nama pembimbing" },
    "secondAdvisor": { "type": "text", "from": ["profile.secondAdvisor.name"] },
    "hasSecondAdvisor": {
      "type": "boolean",
      "from": ["profile.secondAdvisor.name"],
      "format": "present",
      "default": false
    },
    "approvalDate": { "type": "date", "from": ["document.config.consentDate"], "format": "date-id" },
    "keywords": { "type": "text-list", "from": ["document.keywords.indonesian"], "default": [] }
  }
}
```

### `presentation.json`

Roman numbers apply to the introductory group. Chapters inherit decimal numbers. Tables repeat headers on continuation pages. The cover and approval sheet hide page labels without repeating the group's margins or number format.

```json
{
  "paper": "A4",
  "defaults": {
    "marginsMm": { "top": 30, "right": 30, "bottom": 30, "left": 40 },
    "pageNumber": { "format": "decimal", "position": "bottom-center", "visible": true },
    "repeatTableHeader": true,
    "repeatTableCaption": false
  },
  "groups": {
    "introduction": { "pageNumber": { "format": "roman-lower" } },
    "content": { "pageNumber": { "position": "bottom-right" } }
  },
  "sections": {
    "cover": { "pageNumber": { "visible": false } },
    "approval": { "pageNumber": { "visible": false } }
  },
  "body": { "sizePt": 12, "lineHeight": 1.5 },
  "templateStyles": ["styles/sheets.css"]
}
```

### `styles/sheets.css`

```css
.hxc-example-cover {
  text-align: center;
}

.hxc-example-heading {
  margin: 0 0 16pt;
  text-align: center;
}

.hxc-example-index {
  font-size: 11pt;
}

.hxc-example-bibliography {
  line-height: 1.4;
}

.hxc-example-keywords {
  margin-top: 12pt;
}
```

### `templates/cover.html`

```html
<section class="hxc-example-cover">
  <h1 class="hxc-example-heading">{{title}}</h1>
  <p>TUGAS AKHIR</p>
  <p>{{author}}</p>
  <p>{{studyProgram}}</p>
  <p>{{institution}}</p>
</section>
```

### `templates/approval.html`

```html
<section>
  <h1 class="hxc-example-heading">PERSETUJUAN</h1>
  <p>{{title}}</p>
  <p>{{approvalDate}}</p>
  <p>Pembimbing</p>
  <p>{{advisor}}</p>
</section>
```

### `templates/approval-two.html`

```html
<section>
  <h1 class="hxc-example-heading">PERSETUJUAN</h1>
  <p>{{title}}</p>
  <p>{{approvalDate}}</p>
  <p>Pembimbing I</p>
  <p>{{advisor}}</p>
  <p>Pembimbing II</p>
  <p>{{secondAdvisor}}</p>
</section>
```

### `templates/abstract.html`

```html
<section>
  <h1 class="hxc-example-heading">ABSTRAK</h1>
  <div data-hxc-slot="content"></div>
  <p class="hxc-example-keywords" data-abstract-keywords>
    <strong>Kata kunci</strong>
    <span data-hxc-slot="keywords" data-hxc-format="comma-italics"></span>
  </p>
</section>
```

### `templates/toc.html`

```html
<section class="hxc-example-index">
  <h1 id="toc" class="hxc-example-heading">DAFTAR ISI</h1>
  <template data-hxc-slot="entries"></template>
</section>
```

### `templates/tot.html`

```html
<section class="hxc-example-index">
  <h1 id="tot" class="hxc-example-heading">DAFTAR TABEL</h1>
  <template data-hxc-slot="entries"></template>
</section>
```

### `templates/tof.html`

```html
<section class="hxc-example-index">
  <h1 id="tof" class="hxc-example-heading">DAFTAR GAMBAR</h1>
  <template data-hxc-slot="entries"></template>
</section>
```

### `templates/toa.html`

```html
<section class="hxc-example-index">
  <h1 id="toa" class="hxc-example-heading">DAFTAR SINGKATAN</h1>
  <template data-hxc-slot="entries"></template>
</section>
```

### `templates/bibliography.html`

```html
<section class="hxc-example-bibliography">
  <h1 id="biblio" class="hxc-example-heading">DAFTAR PUSTAKA</h1>
  <template data-hxc-slot="entries"></template>
</section>
```

### `templates/appendix.html`

```html
<section>
  <h1 id="attachment" class="hxc-example-heading">LAMPIRAN</h1>
  <template data-hxc-slot="content"></template>
</section>
```

### `templates/cv.html`

```html
<section>
  <h1 class="hxc-example-heading">DAFTAR RIWAYAT HIDUP</h1>
  <template data-hxc-slot="profilePicture"></template>
  <template data-hxc-slot="profileCv"></template>
</section>
```

### `citation/numeric.csl`

This small CSL style brackets each source number. Its bibliography prints the number and title. A university package can carry a fuller style with names, year, and publication details.

```xml
<?xml version="1.0" encoding="utf-8"?>
<style xmlns="http://purl.org/net/xbiblio/csl" version="1.0" class="in-text">
  <info>
    <title>HighTex Numeric Example</title>
    <id>urn:hightex:styles:numeric-example</id>
    <updated>2026-01-01T00:00:00Z</updated>
  </info>
  <citation>
    <layout delimiter=" ">
      <text variable="citation-number" prefix="[" suffix="]"/>
    </layout>
  </citation>
  <bibliography>
    <layout>
      <text variable="citation-number" prefix="[" suffix="] "/>
      <text variable="title"/>
    </layout>
  </bibliography>
</style>
```

## Assemble the archive

Set `baseline` to the absolute path of `database/seeders/fixtures/category-formats/category-1.hxc` in the server checkout. Run the commands from the example source folder. Use a fresh archive path each time so removed files stay out of the ZIP.

```sh
baseline=/path/to/hightex/database/seeders/fixtures/category-formats/category-1.hxc
mkdir -p citation
unzip -p "$baseline" citation/id-ID.xml > citation/id-ID.xml
unzip -p "$baseline" citation/en-US.xml > citation/en-US.xml
zip -X ../sample-thesis.hxc manifest.json format.json settings.json presentation.json \
  styles/sheets.css templates/*.html citation/*.xml citation/numeric.csl
unzip -l ../sample-thesis.hxc
```

Import the archive under the matching category ID in [Admin](./admin.md). To use folder import, select a source directory with the same files and omit `manifest.json` so Admin can generate it. [Package constraints](./reference.md#manifest-and-archive-paths).
