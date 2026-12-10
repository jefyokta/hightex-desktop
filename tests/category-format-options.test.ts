import { expect, test } from "bun:test";
import { strFromU8, strToU8, zipSync } from "fflate";
import { CategoryFormat } from "../src/document-engine/category";
import { AppendixPageLabels } from "../src/document-engine/appendix-page-labels";
import type { DocumentRenderModel } from "../src/types/document-snapshot";
import { categoryFixtureFiles } from "./helpers/category-archive.cjs";

const numericStyle = `
<style xmlns="http://purl.org/net/xbiblio/csl" version="1.0" class="in-text">
  <info><title>Numeric fixture</title><id>urn:hightex:test:numeric</id><category citation-format="numeric"/></info>
  <citation><layout><text variable="citation-number" prefix="[" suffix="]"/></layout></citation>
  <bibliography><layout><text variable="citation-number" prefix="[" suffix="] "/><text variable="title"/></layout></bibliography>
</style>`;

async function numericCategory(firstSection?: string, stylesheet?: string, documentStylesheet?: string) {
  const entries = categoryFixtureFiles();
  const manifest = JSON.parse(strFromU8(entries["manifest.json"]));
  const format = JSON.parse(strFromU8(entries["format.json"]));
  manifest.assets.push("citation/numbered.csl");
  entries["manifest.json"] = strToU8(JSON.stringify(manifest));
  entries["citation/numbered.csl"] = strToU8(numericStyle);
  format.citation = {
    mode: "numeric-csl", style: "citation/numbered.csl",
    locale: "citation/id-ID.xml", fallbackLocale: "citation/en-US.xml",
  };
  format.print.frontMatterOrder = [
    "cover", "validity", "toc", "consent", "haki", "statement", "presentation",
    "foreword", "abstract", "abstract-en", "tot", "tof", "toa",
  ];
  format.print.appendix.pages = { sequence: "per-appendix", numberOnOpeningPage: false };
  if (firstSection) format.print.frontMatterOrder[0] = firstSection;
  if (stylesheet !== undefined || documentStylesheet !== undefined) {
    format.presentation = "presentation.json";
    manifest.assets.push("presentation.json");
    if (stylesheet !== undefined) manifest.assets.push("styles/sheets.css");
    if (documentStylesheet !== undefined) manifest.assets.push("styles/document.css");
    entries["manifest.json"] = strToU8(JSON.stringify(manifest));
    entries["presentation.json"] = strToU8(JSON.stringify({
      paper: "A4",
      defaults: { marginsMm: { right: 25 } },
      groups: { content: { marginsMm: { left: 40 }, repeatTableCaption: false } },
      sections: { "1": { marginsMm: { top: 35 }, pageNumber: { visible: false } } },
      templateStyles: stylesheet !== undefined ? ["styles/sheets.css"] : undefined,
      documentStyles: documentStylesheet !== undefined ? ["styles/document.css"] : undefined,
    }));
    if (stylesheet !== undefined) entries["styles/sheets.css"] = strToU8(stylesheet);
    if (documentStylesheet !== undefined) entries["styles/document.css"] = strToU8(documentStylesheet);
  }
  entries["format.json"] = strToU8(JSON.stringify(format));
  const bytes = zipSync(entries, { level: 0 });
  return await CategoryFormat.read(bytes, await CategoryFormat.identify(bytes));
}

test("academic scope and description remain part of the HXC revision", async () => {
  const entries = categoryFixtureFiles();
  const original = JSON.parse(strFromU8(entries["format.json"]));
  const description = "Format tugas akhir Program Studi Sistem Informasi.";
  const academicScope = {
    slug: "si-uin-suska",
    institution: "UIN Sultan Syarif Kasim Riau",
    studyProgram: "Sistem Informasi",
  };
  entries["format.json"] = strToU8(JSON.stringify({ ...original, description, academicScope }));
  const revised = zipSync(entries);
  const format = await CategoryFormat.read(revised, await CategoryFormat.identify(revised));
  expect(format.category).toMatchObject({ id: 1, description, academicScope });

  entries["format.json"] = strToU8(JSON.stringify({
    ...original, academicScope: { ...academicScope, slug: "SI UIN Suska" },
  }));
  const malformed = zipSync(entries);
  await expect(CategoryFormat.read(malformed, await CategoryFormat.identify(malformed)))
    .rejects.toThrow("academicScope/slug");
});

test("a HXC profile validates custom order and resolves inline numbers and stable bibliography targets together", async () => {
  const format = await numericCategory();
  expect(format.print.frontMatterOrder?.slice(0, 4)).toEqual(["cover", "validity", "toc", "consent"]);
  const cite = (keys: string, manual = false) => ({ type: "cite", attrs: { cite: keys, manual } });
  const main = [cite("second", true), cite("first"), cite("second|first"), cite("missing|first")];
  const model: Pick<DocumentRenderModel, "chapters" | "references"> = {
    references: {
      first: "@book{importKey,author={Sari, Ana},title={First book},year={2024}}",
      second: "@book{importKey,author={Tio, Andi},title={Second book},year={2025}}",
    },
    chapters: [
      { id: "attachment", content: [cite("first")] },
      { id: "1", content: main },
    ],
  };
  const before = format.documentCitations(model)!;
  const inline = (key: string) => before.citations.get(CategoryFormat.citationGroup(key.split("|")))?.tokens.map(({ text }) => text).join("");
  expect(inline("first")).toBe("[1]");
  expect(inline("second|first")).toBe("[2][1]");
  expect(inline("missing|first")).toBe("[1], [?]");
  expect(before.bibliography?.html).toContain("First book");
  const anchor = before.citations.get(CategoryFormat.citationGroup(["first"]))?.tokens.find((token) => token.anchor)?.anchor;
  expect(anchor).toBe(before.bibliography?.anchors[0]);
  main.unshift(cite("second"));
  const after = format.documentCitations(model)!;
  expect(after.citations.get(CategoryFormat.citationGroup(["first"]))?.tokens).toContainEqual({ text: "2", reference: "first", anchor });
  expect(after.bibliography?.anchors[1]).toBe(anchor);
});

test("invalid section orders fail package validation before creating a document", async () => {
  await expect(numericCategory("unknown-section")).rejects.toThrow("frontMatterOrder");
});

test("Desktop rejects binding sources its resolver does not support", async () => {
  const entries = categoryFixtureFiles();
  const format = JSON.parse(strFromU8(entries["format.json"]));
  const settings = JSON.parse(strFromU8(entries[format.settings]));
  settings.fields.faculty = { type: "text", from: ["profile.facultyName"] };
  entries[format.settings] = strToU8(JSON.stringify(settings));
  const bytes = zipSync(entries);

  await expect(CategoryFormat.read(bytes, await CategoryFormat.identify(bytes)))
    .rejects.toThrow("Field faculty uses an unsupported binding source: profile.facultyName");
});

test("category presentation resolves shared options and scopes sheet CSS to its own digest", async () => {
  const format = await numericCategory(undefined, "#toc { color: navy; }");
  expect(format.sectionOptions("content", "1")).toEqual({
    margins: { right: 25, left: 40, top: 35 },
    repeatTableCaption: false,
    pageNumber: { visible: false },
  });
  expect(format.sectionOptions("introduction", "cover")?.margins).toEqual({ right: 25 });
  expect(format.presentation?.css).toContain(`@scope ([data-hxc-template="${format.identity.digest}"]) to ([data-section-composition-body])`);
  expect(format.presentation?.css).toMatch(/\[data-hxc-anchor=(?:"toc"|toc)\]/);
  await expect(numericCategory(undefined, "@page { margin: 0; }")).rejects.toThrow("styles/sheets.css");
});

test("HXC document styles are scoped to chapter content and template markup", async () => {
  const stylesheet = "p { letter-spacing: 1px; }";
  const format = await numericCategory(undefined, undefined, stylesheet);
  const { digest } = format.identity;
  expect(format.presentation?.css).toContain(
    `@scope ([data-hxc-paper="${digest}"] .tiptap, [data-hxc-template="${digest}"]) {\n${stylesheet}\n}`,
  );
  await expect(numericCategory(undefined, undefined, "@page { margin: 0; }")).rejects.toThrow("styles/document.css");
});

test("numeric citations from editable front matter precede body citations", async () => {
  const format = await numericCategory();
  const model = {
    references: {
      front: "@book{front,author={Sari, Ana},title={Front matter},year={2024}}",
      body: "@book{body,author={Tio, Andi},title={Main body},year={2025}}",
    },
    chapters: [
      { id: "1", content: [{ type: "cite", attrs: { cite: "body" } }] },
      { id: "abstract", content: [{ type: "cite", attrs: { cite: "front" } }] },
    ],
  };
  const result = format.documentCitations(model)!;
  expect(result.citations.get(CategoryFormat.citationGroup(["body"]))?.tokens.map(({ text }) => text).join("")).toBe("[2]");
});

test("opt-in author-date CSL shares disambiguation across chapters and bibliography", async () => {
  const entries = categoryFixtureFiles();
  const original = JSON.parse(strFromU8(entries["format.json"]));
  const { style, locales } = original.citation;
  const legacy = zipSync(entries);
  expect((await CategoryFormat.read(legacy, await CategoryFormat.identify(legacy))).usesCslCitations).toBeFalse();
  entries["format.json"] = strToU8(JSON.stringify({
    ...original,
    citation: { mode: "author-date-csl", style, locale: locales.inline, fallbackLocale: locales.bibliography },
  }));
  const csl = strFromU8(entries[style]).replace(
    /(<citation\b[^]*?<layout\b[^>]*>\s*<group delimiter="), "/,
    '$1 "',
  );
  entries[style] = strToU8(csl);
  const bytes = zipSync(entries);
  const format = await CategoryFormat.read(bytes, await CategoryFormat.identify(bytes));
  const cite = (keys: string, citeA = false, manual = false) => ({ type: "cite", attrs: { cite: keys, citeA, manual } });
  const rendered = format.documentCitations({
    chapters: [
      { id: "1", content: [cite("first"), cite("first", true), cite("manual", false, true)] },
      { id: "2", content: [cite("second", true), cite("first|other", true), cite("other|missing")] },
    ],
    references: {
      first: "@book{importKey,author={Sari, Ana},title={First book},year={2024}}",
      second: "@book{importKey,author={Sari, Ana},title={Second book},year={2024}}",
      other: "@book{importKey,author={Tio, Andi},title={Other book},year={2025}}",
      manual: "@book{importKey,author={Sari, Ana},title={Discarded book},year={2024}}",
    },
  })!;
  const resolved = (keys: string, narrative = false) => CategoryFormat.resolvedCitation(rendered, keys.split("|"), narrative);
  const label = (keys: string, narrative = false) => resolved(keys, narrative)?.tokens.map(({ text }) => text).join("");
  expect(label("first")).toBe("(Sari 2024a)");
  expect(label("first", true)).toBe("Sari (2024a)");
  expect(label("second", true)).toBe("Sari (2024b)");
  expect(label("first|other", true)).toBe("Sari (2024a) dan Tio (2025)");
  expect(label("other|missing")).toBe("(Tio 2025), [?]");
  expect(resolved("other|missing")?.missing).toEqual(["missing"]);
  expect(rendered.bibliography?.html).toContain("First book");
  expect(rendered.bibliography?.html).toContain("Second book");
  expect(rendered.bibliography?.html).not.toContain("Discarded book");

  entries[style] = strToU8(csl.replace("<citation ", '<citation et-al-subsequent-min="2" '));
  const positionDependent = zipSync(entries);
  await expect(CategoryFormat.read(positionDependent, await CategoryFormat.identify(positionDependent)))
    .rejects.toThrow(style);
});

test("appendix labels retain the TOC label when the opening footer is hidden", () => {
  const labels = new AppendixPageLabels({ sequence: "per-appendix", numberOnOpeningPage: false }, 31);
  expect(labels.next(["appendix-a"])).toEqual({ label: "A - 1", footer: "" });
  expect(labels.next(["appendix-a"])).toEqual({ label: "A - 2", footer: "A - 2" });
  expect(labels.next(["appendix-b"])).toEqual({ label: "B - 1", footer: "" });
  const continued = new AppendixPageLabels({ sequence: "continue-body", numberOnOpeningPage: true }, 31);
  expect(continued.next(["appendix-a"])).toEqual({ label: "32", footer: "32" });
  expect(continued.next(["appendix-b"])).toEqual({ label: "33", footer: "33" });
});
