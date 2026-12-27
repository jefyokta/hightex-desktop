import "fake-indexeddb/auto";
import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import Dexie from "dexie";
import { indexedDB, IDBKeyRange } from "fake-indexeddb";
import { HighTexDB } from "../src/editor/storage/hightex-db";
import { ReferenceRepository } from "../src/editor/storage/reference-repository";
import { CiteUtils } from "bibtex.js";
import { referenceEditValues } from "../src/utils/reference-edit";
import { citationAuthors } from "../src/utils/citation-authors";
import {
  externalReferenceBibliography,
  externalReferenceCitation,
  saveExternalReference,
} from "../src/utils/external-reference";
import { validateExternalReference, validateExternalReferenceInput } from "../shared/external-reference";

Dexie.dependencies.indexedDB = indexedDB;
Dexie.dependencies.IDBKeyRange = IDBKeyRange;
const db = HighTexDB.getInstance();
const references = new ReferenceRepository(db);
beforeAll(() => db.open());
beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()));
});
afterAll(() => db.delete());

const seed = async () => {
  await db.cite.bulkPut(
    ["first", "second", "other-document", "unused"].map((key) => ({
      key,
      bib: `@book{${key},title={Title},author={Author},year={2026}}`,
    })),
  );
  await db.chapters.bulkPut([
    {
      id: "a.1",
      content: [
        {
          type: "table",
          content: [
            {
              type: "tableRow",
              content: [
                {
                  type: "tableCell",
                  content: [
                    {
                      type: "paragraph",
                      content: [
                        { type: "cite", attrs: { cite: "first|second" } },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
    {
      id: "b.abstract",
      content: [{ type: "cite", attrs: { cite: "other-document" } }],
    },
  ]);
};

test("cleanup preserves grouped and nested citations across all documents", async () => {
  await seed();
  expect((await references.unused()).map((citation) => citation.key)).toEqual([
    "unused",
  ]);
  expect(
    await references.deleteUnused([
      "first",
      "second",
      "other-document",
      "unused",
    ]),
  ).toBe(1);
  expect(await db.cite.toCollection().primaryKeys()).toEqual([
    "first",
    "other-document",
    "second",
  ]);
  expect(await references.unused()).toEqual([]);
});

test("cleanup rechecks chapters after confirmation and only removes reviewed candidates", async () => {
  await seed();
  const reviewed = (await references.unused()).map((citation) => citation.key);
  await db.chapters.put({
    id: "c.1",
    content: [{ type: "cite", attrs: { cite: "unused" } }],
  });
  await db.cite.put({ key: "new-unused", bib: "@book{new,title={New}}" });
  expect(await references.deleteUnused(reviewed)).toBe(0);
  expect(await db.cite.get("unused")).toBeDefined();
  expect(await db.cite.get("new-unused")).toBeDefined();
});

test("cleanup handles an empty library and unused entries without chapters", async () => {
  expect(await references.unused()).toEqual([]);
  expect(await references.deleteUnused([])).toBe(0);
  await db.cite.put({ key: "unused", bib: "@book{unused,title={Unused}}" });
  expect(await references.deleteUnused([])).toBe(0);
  expect(await references.deleteUnused(["unused", "unused", "missing"])).toBe(
    1,
  );
  expect(await db.cite.count()).toBe(0);
});

test("cleanup rolls back every deletion if a write fails", async () => {
  await db.cite.bulkPut(
    ["a", "b"].map((key) => ({ key, bib: "@book{entry,title={Title}}" })),
  );
  const fail = (key: string) => {
    if (key === "b") throw new Error("write failed");
  };
  db.cite.hook("deleting", fail);
  try {
    await expect(references.deleteUnused(["a", "b"])).rejects.toThrow(
      "write failed",
    );
    expect(await db.cite.count()).toBe(2);
  } finally {
    db.cite.hook("deleting").unsubscribe(fail);
  }
});

test("usage identifies documents and chapters for nested and grouped citations", async () => {
  await seed();
  expect(await references.usage("second")).toEqual([
    { documentId: "a", title: "a", chapters: ["1"] },
  ]);
  expect(await references.usage("other-document")).toEqual([
    { documentId: "b", title: "b", chapters: ["abstract"] },
  ]);
  expect(await references.usage("unused")).toEqual([]);
});

test("equivalent imports reuse legacy metadata, preserve custom fields and count each input", async () => {
  const bib = "@book{source,author={Doe, Jane},title={Original},year={2026},doi={10.1234/source},custom={Alpha}}";
  await db.cite.put({ key: "legacy", documentId: "a", bib });
  const equivalent = '@book{other, title="Original", doi={10.1234/source}, date={2026}, custom={Alpha}, author={Jane Doe}}';
  const result = await references.importBibtex([
    equivalent, bib, bib.replace("Alpha", "Beta"), bib.replace("Original", "Revised"),
    bib.replace("Alpha", "Beta"), "@book{invalid,title={No author}}",
  ].join("\n"));
  expect(result).toMatchObject({ added: 2, reused: 3, skipped: 1, errors: [] });
  expect(result.records.map(({ key }) => key)).toEqual([
    "legacy", "legacy", "source", "source_1", "source",
  ]);
  expect((await db.cite.get("source"))?.bib).toContain("custom = {Beta}");
  expect(await db.cite.get("legacy")).toEqual({ key: "legacy", documentId: "a", bib });
  expect(await db.cite.count()).toBe(3);
  const retry = await references.importBibtex(equivalent);
  expect(retry).toMatchObject({ added: 0, reused: 1, skipped: 0, errors: [] });
});

test("a browser delivery and library import reuse escaped titles and preserve custom metadata", async () => {
  const bibtex = "@book{web,title={A \\& {B}},author={Jane Doe},date={2025},custom={研究},file={private.pdf}}";
  const request = {
    id: "browser", workspaceId: "workspace",
    reference: validateExternalReferenceInput({ format: "bibtex", bibtex }),
  };
  expect(await saveExternalReference(request, references)).toEqual({ key: "web" });
  const imported = await references.importBibtex(
    "@book{library,title={A & B},year={2025},author={Doe, Jane},custom={研究}}",
  );
  expect(imported).toMatchObject({ added: 0, reused: 1 });
  expect(imported.records[0].bib).toContain("custom = {研究}");
  expect(imported.records[0].bib).not.toContain("private.pdf");
  expect(await db.cite.count()).toBe(1);
});

test("concurrent library and archive imports share a single record", async () => {
  const bib = "@book{source,author={Writer},title={Title},year={2026}}";
  const [first, second, archive] = await Promise.all([
    references.importBibtex(bib), references.importBibtex(bib),
    references.importDocument([{ key: "archive", bib }]),
  ]);
  expect(first.added + second.added).toBe(1);
  expect(first.records[0].key).toBe(second.records[0].key);
  expect(archive.keys.get("archive")).toBe(first.records[0].key);
  expect(await db.cite.count()).toBe(1);
});

test("agent versions isolate staged keys from shared metadata and sibling versions", async () => {
  const source = { key: "shared", bib: "@book{shared,title={Original},author={Writer},year={2026}}" };
  await db.cite.put(source);
  const left = await references.importDocument([source], "left", true);
  const right = await references.importDocument([source], "right", true);
  expect(left.keys.get(source.key)).toBe("branch_left_cite0");
  expect(right.keys.get(source.key)).toBe("branch_right_cite0");
  expect((await references.importDocument([source], "left", true)).added).toBe(0);
  expect(await db.cite.get(source.key)).toEqual(source);
});

test("workspace keys take precedence without rewriting old duplicates or overwriting collisions", async () => {
  const bib = "@book{original,title={Preserved publication}}";
  const legacy = [
    { key: "existing", documentId: "a", bib },
    { key: "global", bib },
    { key: "other-global", bib },
    { key: "collision", documentId: "b", bib: "Other publication" },
  ];
  await db.cite.bulkPut(legacy);
  const imported = await references.importDocument([
    { key: "archive-v2-first", bib },
    { key: "archive-v2-duplicate", bib: bib.replace("original", "another") },
    { key: "collision", bib: "@book{changed,title={Changed publication}}" },
    { key: "raw", bib: "Other publication" },
    { key: "different", bib: "Other publication!" },
  ]);
  expect([...imported.keys]).toEqual([
    ["archive-v2-first", "global"], ["archive-v2-duplicate", "global"],
    ["collision", "collision_1"], ["raw", "collision"], ["different", "different"],
  ]);
  expect(imported.records.map((record) => record.key)).toEqual([
    "global", "collision_1", "collision", "different",
  ]);
  expect(await db.cite.bulkGet(legacy.map(({ key }) => key))).toEqual(legacy);
  expect(await db.cite.count()).toBe(6);
});

test("metadata and author edits reject new duplicates without rewriting existing usages", async () => {
  const bib = "@book{source,author={Doe, Jane},title={Original},year={2026}}";
  const current = new CiteUtils(bib).setId("source");
  const records = [
    { key: "source", bib },
    { key: "title-match", bib: bib.replace("Original", "Akses Referensi Digital") },
    { key: "author-match", bib: bib.replace("Jane", "John") },
  ];
  await db.cite.bulkPut(records);
  await expect(references.updateDetails(current, {
    ...referenceEditValues(current), title: "Akses Referensi Digital",
  })).rejects.toThrow("title-match");
  await expect(references.updateAuthors(current, [
    { firstName: "John", lastName: "Doe" },
  ])).rejects.toThrow("author-match");
  expect(await db.cite.bulkGet(records.map(({ key }) => key))).toEqual(records);
});

test("document reference imports roll back with their draft and serialize concurrent imports", async () => {
  const bib = "@book{source,title={Atomic reference}}";
  await expect(
    Promise.resolve(
      db.transaction("rw", db.cite, async () => {
        await references.importDocument([{ key: "rolled-back", bib }]);
        throw Error("draft rejected");
      }),
    ),
  ).rejects.toThrow("draft rejected");
  expect(await db.cite.count()).toBe(0);
  const imported = await Promise.all([
    references.importDocument([{ key: "first-archive", bib }]),
    references.importDocument([{ key: "second-archive", bib }]),
  ]);
  expect(imported[0].records[0].key).toBe(imported[1].records[0].key);
  expect(await db.cite.count()).toBe(1);
  await references.importDocument([
    { key: "recovery-archive", bib },
  ]);
  expect(await db.cite.count()).toBe(1);
  expect(await db.cite.toArray()).toEqual([{ key: imported[0].records[0].key, bib }]);
});

test("metadata edits persist under the existing key and owner without changing document citations", async () => {
  await seed();
  const bib =
    "@book{original,title={Original},author={Writer},year={2026},abstract={Keep me},custom={Keep too}}";
  await db.cite.put({ key: "first", documentId: "a", bib });
  const chapters = await db.chapters.toArray();
  const original = new CiteUtils(bib).setId("first");
  await references.updateDetails(original, {
    ...referenceEditValues(original),
    title: "Updated",
    doi: "10.1234/updated",
  });
  const stored = await db.cite.get("first");
  expect(stored).toMatchObject({ key: "first", documentId: "a" });
  expect(stored?.bib).toContain("custom = {Keep too}");
  expect(stored?.bib).not.toContain("abstract");
  expect(new CiteUtils(stored!.bib).getTitle()).toBe("Updated");
  expect(
    (await references.all())
      .find((cite) => cite.getId() === "first")
      ?.getTitle(),
  ).toBe("Updated");
  expect(await db.chapters.toArray()).toEqual(chapters);
});

test("edits reject stale or deleted references and failed writes leave stored data intact", async () => {
  const bib = "@book{original,title={Original},author={Writer},year={2026}}";
  const original = new CiteUtils(bib).setId("same-key");
  const values = { ...referenceEditValues(original), title: "Edited" };
  await expect(references.updateDetails(original, values)).rejects.toThrow();
  expect(await db.cite.count()).toBe(0);
  await db.cite.put({
    key: "same-key",
    bib: bib.replace("Original", "Someone else's change"),
  });
  await expect(references.updateDetails(original, values)).rejects.toThrow();
  expect((await db.cite.get("same-key"))?.bib).toContain(
    "Someone else's change",
  );
  await db.cite.put({ key: "same-key", bib });
  const fail = () => {
    throw Error("write failed");
  };
  db.cite.hook("updating", fail);
  try {
    await expect(references.updateDetails(original, values)).rejects.toThrow(
      "write failed",
    );
    expect((await db.cite.get("same-key"))?.bib).toBe(bib);
  } finally {
    db.cite.hook("updating").unsubscribe(fail);
  }
});

test("existing author editing also omits abstracts and retains other metadata", async () => {
  const bib =
    "@book{original,title={Original},author={Writer},year={2026},abstract={Keep me},custom={Keep too}}";
  await db.cite.put({ key: "same-key", bib });
  await references.updateAuthors(new CiteUtils(bib).setId("same-key"), [
    "New Writer",
  ]);
  const stored = await db.cite.get("same-key");
  expect(stored?.bib).toContain("custom = {Keep too}");
  const updated = new CiteUtils(stored!.bib);
  expect(citationAuthors(updated)).toEqual(["New Writer"]);
  expect(updated.getCite()).not.toHaveProperty("abstract");
});

test("external references import through the library owner, reuse retries and preserve document sources", async () => {
  await seed();
  const before = await db.chapters.toArray();
  const citation = externalReferenceCitation({
    id: "delivery",
    workspaceId: "workspace",
    reference: validateExternalReference({
      title: "External source",
      url: "https://example.org/research",
      year: "2026",
      authors: ["Research Group"],
    }),
  });
  const bib = externalReferenceBibliography(
    citation,
    referenceEditValues(citation),
  );
  const first = await references.importBibtex(bib);
  const retry = await references.importBibtex(bib);
  expect(first.errors).toEqual([]);
  expect(first.records).toHaveLength(1);
  expect(retry.records[0].key).toBe(first.records[0].key);
  expect(await db.cite.count()).toBe(5);
  expect(
    (await references.all()).find(
      (cite) => cite.getTitle() === "External source",
    ),
  ).toBeDefined();
  expect(await db.chapters.toArray()).toEqual(before);
});
