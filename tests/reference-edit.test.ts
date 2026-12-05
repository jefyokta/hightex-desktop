import { expect, test } from "bun:test";
import { CiteUtils } from "bibtex.js";
import {
  bibliographyWithDetails,
  referenceEditValues,
} from "../src/utils/reference-edit";
import { referenceDetails } from "../src/utils/reference-details";

const bib = `@article{source,
  title={Original title}, author={Doe, Jane and {Research Group}},
  year={2026},month={may},day={12},journal={Journal of Research},
  abstract={Keep this abstract},note={A preserved note},customfield={Keep {THIS} too},
  doi={10.1234/original},url={https://publisher.example/original}
}`;
const source = () => new CiteUtils(bib).setId("stored-key");

test("editing strips abstracts while preserving custom fields, names and dates", () => {
  const citation = source();
  const before = JSON.stringify(citation.getCite());
  const values = { ...referenceEditValues(citation), title: "Updated title" };
  const updated = bibliographyWithDetails(bib, citation, values);
  expect(new CiteUtils(updated).getTitle()).toBe("Updated title");
  for (const field of [
    "customfield = {Keep {THIS} too}",
    "month = {may}",
    "day = {12}",
    "author = {Doe, Jane and {Research Group}}",
  ])
    expect(updated).toContain(field);
  expect(JSON.stringify(citation.getCite())).toBe(before);
  expect(updated).not.toContain("abstract");
  expect(
    bibliographyWithDetails(bib, citation, referenceEditValues(citation)),
  ).not.toContain("abstract");
  const clean = bib.replace("abstract={Keep this abstract},", "");
  const cleanCitation = new CiteUtils(clean);
  expect(
    bibliographyWithDetails(
      clean,
      cleanCitation,
      referenceEditValues(cleanCitation),
    ),
  ).toBe(clean);
});

test("editing details round-trips plain text, names and source links", () => {
  const citation = source();
  const updated = new CiteUtils(
    bibliographyWithDetails(bib, citation, {
      ...referenceEditValues(citation),
      title: "Research & café #1 {draft}",
      year: "2027",
      publication: "New Journal",
      publisher: "New Publisher",
      publisherPlace: "Jakarta",
      authors: [
        { firstName: "Alice", lastName: "Writer" },
        "New Research Group",
      ],
      editors: ["Editorial Board"],
      volume: "9",
      issue: "2",
      pages: "40-50",
      edition: "2",
      language: "id",
      isbn: "978-1-4028-9462-6",
      issn: "1234-5678",
      doi: "10.1234/updated",
      url: "https://publisher.example/updated?q=1&x=2",
    }),
  );
  expect(referenceDetails(updated)).toMatchObject({
    title: "Research & café #1 {draft}",
    year: "2027",
    publication: "New Journal",
    publisher: "New Publisher",
    publisherPlace: "Jakarta",
    authors: "Alice Writer, New Research Group",
    editors: "Editorial Board",
    volume: "9",
    issue: "2",
    pages: "40-50",
    edition: "2",
    rawDoi: "10.1234/updated",
    sourceUrl: "https://publisher.example/updated?q=1&x=2",
  });
  expect(updated.getCite().issued).toEqual({ "date-parts": [[2027, 5]] });
  expect(
    bibliographyWithDetails(bib, citation, {
      ...referenceEditValues(citation),
      year: "2027",
    }),
  ).toContain("day = {12}");
});

test("editing a year preserves the rest of a full publication date", () => {
  const dated = bib.replace(
    "year={2026},month={may},day={12}",
    "date={2026-05-12}",
  );
  const citation = new CiteUtils(dated);
  const updated = new CiteUtils(
    bibliographyWithDetails(dated, citation, {
      ...referenceEditValues(citation),
      year: "2027",
    }),
  );
  expect(updated.getCite().issued).toEqual({ "date-parts": [[2027, 5, 12]] });
});

test("clearing optional fields removes old aliases and editor-only references remain valid", () => {
  const citation = source();
  const updated = new CiteUtils(
    bibliographyWithDetails(bib, citation, {
      ...referenceEditValues(citation),
      doi: "",
      url: "",
      authors: [],
      editors: ["Editorial Board"],
    }),
  );
  expect(referenceDetails(updated)).toMatchObject({
    rawDoi: "",
    sourceUrl: "",
    authors: "",
    editors: "Editorial Board",
  });
});

test("invalid required metadata is rejected without creating replacement bibliography", () => {
  const citation = source();
  for (const patch of [
    { title: " " },
    { year: "0" },
    { year: "abc" },
    { authors: [], editors: [] },
    { authors: [" "] },
  ]) {
    expect(() =>
      bibliographyWithDetails(bib, citation, {
        ...referenceEditValues(citation),
        ...patch,
      }),
    ).toThrow();
  }
});

test("changing publication type migrates publication metadata without dropping custom properties", () => {
  const citation = source();
  const updated = bibliographyWithDetails(bib, citation, {
    ...referenceEditValues(citation),
    type: "chapter",
  });
  expect(new CiteUtils(updated).getCite()).toMatchObject({
    type: "chapter",
    "container-title": "Journal of Research",
  });
  expect(updated).toContain("customfield = {Keep {THIS} too}");
  expect(updated).not.toContain("journal =");
});
