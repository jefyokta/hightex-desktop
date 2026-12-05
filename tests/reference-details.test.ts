import { expect, test } from "bun:test";
import { CiteUtils } from "bibtex.js";
import {
  referenceBibtex,
  referenceDetails,
  referenceDoi,
  referenceSourceUrl,
} from "../src/utils/reference-details";

test("DOI access normalizes identifiers and resolver URLs without changing DOI suffixes", () => {
  for (const input of [
    "10.1234/ABC.2026",
    " doi: 10.1234/ABC.2026 ",
    "http://dx.doi.org/10.1234/ABC.2026",
    "https://DOI.ORG/10.1234/ABC.2026",
  ]) {
    expect(referenceDoi(input)).toEqual({
      label: "10.1234/ABC.2026",
      url: "https://doi.org/10.1234/ABC.2026",
    });
  }
  expect(referenceDoi("10.1234/a?b#c")?.url).toBe(
    "https://doi.org/10.1234/a%3Fb%23c",
  );
  expect(referenceDoi("https://doi.org/10.1234/a%3Fb%23c")?.label).toBe(
    "10.1234/a?b#c",
  );
  for (const input of [
    "",
    "javascript:alert(1)",
    "https://doi.org.evil.example/10.1234/test",
    "https://user@doi.org/10.1234/test",
    "10.1234/has spaces",
    "10.1234/test\nunsafe",
    "https://doi.org/%zz",
  ]) {
    expect(referenceDoi(input)).toBeUndefined();
  }
});

test("source actions follow the existing HTTPS-only external-link contract", () => {
  expect(
    referenceSourceUrl("https://publisher.example/paper?q=1#abstract"),
  ).toBe("https://publisher.example/paper?q=1#abstract");
  for (const input of [
    "",
    "http://publisher.example",
    "javascript:alert(1)",
    "file:///tmp/paper.pdf",
    "https://user:secret@publisher.example",
    "publisher.example/paper",
  ]) {
    expect(referenceSourceUrl(input)).toBeUndefined();
  }
});

test("reference details display publication metadata and preserve source and stored identity", () => {
  const citation = new CiteUtils(`@article{original,
    title={A complete reference},author={Doe, Jane and {Research Group}},year={2026},
    journal={Journal of Research},volume={12},number={3},pages={10--24},
    doi={10.1234/example},url={https://publisher.example/paper},abstract={Research summary}
  }`).setId("stored-key");
  const before = JSON.stringify(citation.getCite());
  expect(referenceDetails(citation)).toMatchObject({
    key: "stored-key",
    year: "2026",
    authors: "Jane Doe, Research Group",
    publication: "Journal of Research",
    volume: "12",
    issue: "3",
    pages: "10-24",
    sourceLink: "https://publisher.example/paper",
  });
  expect(referenceDetails(citation)).not.toHaveProperty("abstract");
  expect(new CiteUtils(referenceBibtex(citation)).getId()).toBe("stored-key");
  expect(JSON.stringify(citation.getCite())).toBe(before);
});

test("sparse and editor-only records retain metadata even when links cannot open", () => {
  const citation = new CiteUtils({
    id: "sparse",
    type: "book",
    title: "Book",
    editor: [{ literal: "Editorial Board" }],
    URL: "http://publisher.example",
    DOI: "unresolved",
  });
  expect(referenceDetails(citation)).toMatchObject({
    editors: "Editorial Board",
    authors: "",
    year: "",
    publication: "",
    rawDoi: "unresolved",
    sourceUrl: "http://publisher.example",
    sourceLink: undefined,
    doi: undefined,
  });
});
