import { expect, test } from "bun:test";
import {
  externalReferenceLink,
  parseExternalReferenceLink,
  validateExternalReference,
} from "../shared/external-reference";
import { ExternalReferenceInbox } from "../electron/service/external-reference-inbox";
import {
  externalReferenceBibliography,
  externalReferenceCitation,
} from "../src/utils/external-reference";
import { referenceEditValues } from "../src/utils/reference-edit";
import { citationAuthors } from "../src/utils/citation-authors";
import { CiteUtils } from "bibtex.js";
import type { ExternalReferenceRequest } from "../shared/external-reference";

const reference = () =>
  validateExternalReference({
    title: "Penelitian & pengujian 日本語 + 100%",
    url: "https://example.org/article?a=1&b=%25#section",
    type: "article-journal",
    authors: [{ firstName: "Jane", lastName: "Doe" }, "Research Group"],
    year: "2026",
    publication: "Research Journal",
    doi: "10.1234/example",
    volume: "12",
    pages: "1--9",
  });
const request = (): ExternalReferenceRequest => ({
  id: "request-1",
  workspaceId: "first",
  reference: reference(),
});

test("versioned external reference link preserves Unicode, percent signs and source query/fragment", () => {
  const original = reference();
  expect(parseExternalReferenceLink(externalReferenceLink(original))).toEqual(
    original,
  );
  expect(original).not.toHaveProperty("abstract");
  expect(
    validateExternalReference({
      ...original,
      abstract: "Omit this",
      attachments: ["private"],
    }),
  ).toEqual(original);
});

test("external reference boundary rejects malformed, oversized and unsupported input", () => {
  for (const data of [
    null,
    [],
    {},
    { ...reference(), url: "javascript:alert(1)" },
    { ...reference(), url: "https://user:pass@example.org" },
    { ...reference(), url: "file:///tmp/article" },
    { ...reference(), title: " " },
    { ...reference(), title: "a".repeat(3001) },
    { ...reference(), type: "unknown" },
    { ...reference(), year: "0" },
    { ...reference(), year: "yesterday" },
    { ...reference(), authors: [" "] },
    { ...reference(), authors: new Array(41).fill("Writer") },
    { ...reference(), authors: [{ given: "Jane" }] },
  ]) {
    expect(() => validateExternalReference(data)).toThrow();
  }
  for (const value of [
    "hightex://reference/add?v=2&data={}",
    "hightex://reference/add?v=1&data=invalid",
    "hightex://reference/add?v=1&data={}&data={}",
    "hightex://reference/add?v=1&v=1&data={}",
    "hightex://reference/remove?v=1&data={}",
    "https://reference/add?v=1&data={}",
    "hightex://user@reference/add?v=1&data={}",
    `${externalReferenceLink(reference())}#fragment`,
    "a".repeat(7501),
  ]) {
    expect(() => parseExternalReferenceLink(value)).toThrow();
  }
  expect(() =>
    externalReferenceLink({ ...reference(), title: "日".repeat(3000) }),
  ).toThrow("limit");
});

test("incomplete web metadata stays incomplete until reviewed and corporate names survive conversion", () => {
  const incomplete = {
    ...request(),
    reference: validateExternalReference({
      title: "Source",
      url: "http://example.org",
    }),
  };
  const citation = externalReferenceCitation(incomplete);
  const values = referenceEditValues(citation);
  expect(values.year).toBe("");
  expect(values.authors).toEqual([]);
  expect(() => externalReferenceBibliography(citation, values)).toThrow();
  expect(() =>
    externalReferenceBibliography(citation, { ...values, year: "2026" }),
  ).toThrow();
  const bib = externalReferenceBibliography(citation, {
    ...values,
    year: "2026",
    authors: ["Research Group"],
  });
  const complete = new CiteUtils(bib);
  expect(complete.getTitle()).toBe("Source");
  expect(citationAuthors(complete)).toEqual(["Research Group"]);
  expect(referenceEditValues(complete).year).toBe("2026");
  const original = externalReferenceCitation(request());
  const roundTrip = new CiteUtils(
    externalReferenceBibliography(original, referenceEditValues(original)),
  );
  expect(citationAuthors(roundTrip)).toEqual([
    { firstName: "Jane", lastName: "Doe" },
    "Research Group",
  ]);
  expect(roundTrip.getTitle()).toBe(reference().title);
  expect(referenceEditValues(roundTrip)).toMatchObject({
    publication: "Research Journal",
    doi: "10.1234/example",
    volume: "12",
    pages: "1-9",
  });
});

test("inbox persists across owner recreation, deduplicates deliveries and isolates workspaces", () => {
  let stored: ExternalReferenceRequest[] = [];
  const storage = {
    get: () => structuredClone(stored),
    set: (next: ExternalReferenceRequest[]) => {
      stored = structuredClone(next);
    },
  };
  const inbox = new ExternalReferenceInbox(storage);
  const first = inbox.enqueue("first", reference());
  expect(inbox.enqueue("first", reference()).id).toBe(first.id);
  expect(stored).toHaveLength(1);
  const second = inbox.enqueue("second", reference());
  const reopened = new ExternalReferenceInbox(storage);
  expect(reopened.pending("first")).toEqual(first);
  reopened.dismiss("second", first.id);
  expect(reopened.pending("first")).toEqual(first);
  reopened.dismiss("first", first.id);
  expect(reopened.pending("first")).toBeNull();
  expect(reopened.pending("second")).toEqual(second);
  expect(() => reopened.dismiss("second", {})).toThrow("id");
});

test("inbox caps outstanding requests and storage failure does not acknowledge delivery", () => {
  let stored: ExternalReferenceRequest[] = [];
  let fail = false;
  const inbox = new ExternalReferenceInbox({
    get: () => stored,
    set: (next) => {
      if (fail) throw Error("write failed");
      stored = next;
    },
  });
  fail = true;
  expect(() => inbox.enqueue("first", reference())).toThrow("write failed");
  expect(inbox.pending("first")).toBeNull();
  fail = false;
  for (let index = 0; index < 20; index++)
    inbox.enqueue("first", { ...reference(), title: `Reference ${index}` });
  expect(() => inbox.enqueue("first", reference())).toThrow("maximum 20");
  expect(stored).toHaveLength(20);
});
