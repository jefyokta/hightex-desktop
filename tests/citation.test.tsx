import { expect, test } from "bun:test";
import { parseBibtexInput, isCitationValid } from "../src/utils/citation";
import { citationFallback } from "../src/editor/extensions/citation/resolve";
import { CiteUtils } from "bibtex.js";
import {
  bibliographyWithAuthors,
  citationAuthors,
} from "../src/utils/citation-authors";

test("unresolved citations hide internal archive identifiers but keep authored keys", () => {
  const branch = "branch_0c6eeccc-735b-46c0-9624-da01406956e8_cite82";
  const missing = "local_bd236797-43ac-4da0-a32a-8f502d0bc45f_1267f57c52d7ec64_missing_cite_" + branch;
  expect(citationFallback(missing)).toBe("[?]");
  expect(citationFallback(branch)).toBe("[?]");
  expect(citationFallback("Doe2025|" + missing)).toBe("[Doe2025; ?]");
  expect(citationFallback("local_history_2025")).toBe("[local_history_2025]");
});

test("parseBibtexInput normalizes keys and parses valid BibTeX entries", () => {
  const bib = `@article{My Key 1,
  author={Jane Doe},
  title={A Test Article},
  year={2025}
}`;
  const result = parseBibtexInput(bib);

  expect(result.errors).toHaveLength(0);
  expect(result.entries).toHaveLength(1);
  expect(result.entries[0].key).toBe("My_Key_1");
  expect(result.entries[0].bib).toContain("@article{My_Key_1");
});

test("isCitationValid rejects entries missing a required field", () => {
  const bib = `@article{missingFields,
  title={No Author or Year}
}`;
  const { entries } = parseBibtexInput(bib);

  expect(entries).toHaveLength(1);
  expect(isCitationValid(entries[0].cite)).toBe(false);
});

test("parseBibtexInput ignores Zotero-only fields and preserves valid BibTeX fields used by citation-js", () => {
  const bib = `@article{myZoteroEntry,
  author={Jane Doe},
  title={Zotero Export},
  year={2025},
  url={https://example.com},
  abstractNote={This is ignored},
  file={path/to/file.pdf}
}`;

  const result = parseBibtexInput(bib);

  expect(result.errors).toHaveLength(0);
  expect(result.entries).toHaveLength(1);
  expect(result.entries[0].bib).toContain("@article{myZoteroEntry");
  expect(result.entries[0].bib).toContain("url = {https://example.com}");
  expect(result.entries[0].bib).not.toContain("abstractNote");
  expect(result.entries[0].bib).not.toContain("file=");
});

test("citation imports exclude abstracts from both metadata and stored BibTeX", () => {
  const { entries, errors } = parseBibtexInput(
    "@article{source,title={Title},author={Writer},year={2026},abstract={Do not store},abstractNote={Do not store either},doi={10.1234/source}}",
  );
  expect(errors).toEqual([]);
  expect(entries).toHaveLength(1);
  expect(entries[0].bib).not.toMatch(/abstract/i);
  expect(entries[0].cite.getCite()).not.toHaveProperty("abstract");
  expect(entries[0].cite.getCite()).not.toHaveProperty("abstractNote");
  expect(entries[0].bib).toContain("10.1234/source");
});

test("author editing supports people and organization names without changing publication metadata", () => {
  const citation = new CiteUtils({
    id: "source",
    type: "book",
    title: "Original title",
    DOI: "10.1234/example",
    issued: { "date-parts": [[2026]] },
    author: [{ given: "Jane", family: "Doe" }, { literal: "Research Group" }],
  }).setId("stored-owner");
  expect(citationAuthors(citation)).toEqual([
    { firstName: "Jane", lastName: "Doe" },
    "Research Group",
  ]);
  const before = JSON.stringify(citation.getCite());
  const bib = bibliographyWithAuthors(citation, [
    { firstName: " Updated ", lastName: " Writer " },
    " New Research Group ",
  ]);
  const updated = new CiteUtils(bib);
  expect(updated.getCite()).toMatchObject({
    title: "Original title",
    DOI: "10.1234/example",
    issued: { "date-parts": [[2026]] },
  });
  expect(citationAuthors(updated)).toEqual([
    { firstName: "Updated", lastName: "Writer" },
    "New Research Group",
  ]);
  expect(citation.getId()).toBe("stored-owner");
  expect(JSON.stringify(citation.getCite())).toBe(before);
});

test("empty author edits are rejected before producing a replacement bibliography", () => {
  const citation = new CiteUtils(
    "@book{key,author={Writer},title={Book},year={2026}}",
  );
  for (const authors of [[], [" "], [{ firstName: "", lastName: " " }]]) {
    expect(() => bibliographyWithAuthors(citation, authors)).toThrow();
  }
});
