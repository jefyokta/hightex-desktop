const { plugins } = require("@citation-js/core");
require("@citation-js/plugin-csl");
const { strToU8, zipSync } = require("fflate");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

/** Generate a small test package independent of the server's published archives. */
function categoryFixtureFiles(categoryId = 1, resourceVersion = "1.0.0") {
  const section = "section.html";
  const content = "content.html";
  const indexes = [
    ["contents", "toc"], ["tables", "tot"], ["figures", "tof"], ["abbreviations", "toa"],
  ];
  const editable = ["presentation", "foreword", "abstract", "abstract-en"];
  const chapters = ["1", "2", "3", "4", "5", "6"];
  const format = {
    name: "Test thesis",
    variant: "thesis",
    minimumDocument: false,
    settings: "settings.json",
    navigation: [
      ...editable.map((id) => ({ id, title: id, editor: "front-matter" })),
      ...chapters.map((id) => ({ id, title: "Chapter " + id, editor: "chapter" })),
      { id: "attachment", title: "Appendix", editor: "appendix" },
    ],
    print: {
      styles: ["print.css"],
      front: [
        ...["cover", "consent", "validity", "haki", "statement"].map((id) => ({ id, template: section })),
        ...editable.map((id) => ({ id, template: content, content: id })),
      ],
      indexes: indexes.map(([generator, anchor]) => ({ generator, anchor, template: anchor + ".html" })),
      chapters,
      bibliography: { anchor: "biblio", template: "biblio.html" },
      appendix: { content: "attachment", anchor: "attachment", template: "attachment.html" },
      afterPagination: [{ generator: "cv", template: "cv.html" }],
    },
    citation: {
      style: "citation/apa.csl",
      locales: { inline: "citation/id-ID.xml", bibliography: "citation/en-US.xml" },
    },
  };
  const csl = plugins.config.get("@csl");
  const files = {
    "format.json": strToU8(JSON.stringify(format)),
    "settings.json": strToU8('{"fields":{}}'),
    "print.css": strToU8("section { color: black; }"),
    [section]: strToU8("<section>Fixture</section>"),
    [content]: strToU8('<section><div data-hxc-slot="content"></div></section>'),
    ...Object.fromEntries([...indexes.map(([, anchor]) => anchor), "biblio"].map((anchor) => [
      anchor + ".html", strToU8('<section><h1 id="' + anchor + '">' + anchor + '</h1><template data-hxc-slot="entries"></template></section>'),
    ])),
    "attachment.html": strToU8('<section id="attachment"><div data-hxc-slot="content"></div></section>'),
    "cv.html": strToU8('<section><div data-hxc-slot="profilePicture"></div><div data-hxc-slot="profileCv"></div></section>'),
    "citation/apa.csl": strToU8(csl.templates.get("apa")),
    "citation/id-ID.xml": new Uint8Array(readFileSync(join(__dirname, "../../src/assets/locales-id-ID.xml"))),
    "citation/en-US.xml": strToU8(csl.locales.get("en-US")),
  };
  return {
    ...files,
    "manifest.json": strToU8(JSON.stringify({
      format: "hightex-category",
      schemaVersion: 1,
      categoryId,
      resourceVersion,
      entrypoint: "format.json",
      assets: Object.keys(files).filter((file) => file !== "format.json"),
    })),
  };
}

function categoryFixture(...args) {
  return zipSync(categoryFixtureFiles(...args));
}

module.exports = { categoryFixtureFiles, categoryFixture };
