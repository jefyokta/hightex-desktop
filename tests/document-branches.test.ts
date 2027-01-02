import "fake-indexeddb/auto";
import { afterAll, beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import Dexie from "dexie";
import { strToU8, zipSync } from "fflate";
import { indexedDB, IDBKeyRange } from "fake-indexeddb";
import { HighTexDB, abortPendingWrite } from "../src/editor/storage/hightex-db";
import { Exporter } from "../src/utils/htx/exporter";
import { compareDocumentBranch } from "../src/editor/storage/document-comparison";
import type { Editor } from "@tiptap/core";
import { Document } from "../src/editor/document";
import { Chapter } from "../src/editor/chapter/chapter";
import * as editorEvents from "../src/editor/event";
import { WritingSession } from "../src/mcp/session";
import { metadataOf, patchedMetadata, saveMetadata } from "../src/mcp/metadata";
import { documentDrafts } from "../src/editor/document-drafts";
import { checkWorkspace } from "../src/mcp/workspace";
import { archiveSha256 } from "../src/utils/htx/import-model";
import {
  createDocumentBranch,
  documentBranchRevision,
  mergeDocumentBranch,
  branchMergeMode,
  MainChanged,
} from "../src/editor/storage/document-branches";
import {
  emptyAuthorProfile,
  invalidateWorkspaceAuthorProfile,
} from "../src/utils/document-profile";

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
Dexie.dependencies.indexedDB = indexedDB;
Dexie.dependencies.IDBKeyRange = IDBKeyRange;
const db = HighTexDB.getInstance();
let picture: Uint8Array | false = false;
let profile = {
  ...emptyAuthorProfile(),
  name: "Writer",
  nim: "001",
  isCloud: false,
};
const content = (text: string) => [
  { type: "paragraph", content: [{ type: "text", text }] },
];
beforeAll(async () => {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: Object.assign(new EventTarget(), {
      hightex: {
        categories: async () => [
          {
            id: 1,
            name: "Thesis",
            variant: "thesis",
            chapters: [{ chapter: "1", title: "Introduction" }],
          },
        ],
      },
      profile: { get: async () => profile, picture: async () => picture },
      editor: { has: async () => false },
    }),
  });
  await db.open();
});
beforeEach(async () => {
  picture = false;
  await Promise.all(db.tables.map((table) => table.clear()));
  profile = {
    ...emptyAuthorProfile(),
    name: "Writer",
    nim: "001",
    isCloud: false,
  };
  invalidateWorkspaceAuthorProfile();
  await db.documents.put({
    id: "main",
    title: "Main title",
    altTitle: "",
    category: "1",
    config: {},
    keywords: { indonesian: [], english: [] },
  });
  await db.chapters.put({ id: "main.1", content: content("Original content") });
});
afterAll(async () => {
  await db.delete();
  invalidateWorkspaceAuthorProfile();
  if (originalWindow)
    Object.defineProperty(globalThis, "window", originalWindow);
  else Reflect.deleteProperty(globalThis, "window");
});
test("a fresh workspace preserves an absent English title and original image bytes and MIME types", async () => {
  await db.documents.where("id").equals("main").modify(doc => { Reflect.deleteProperty(doc, "altTitle"); });
  const svg = new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"/>'], { type: "image/svg+xml" });
  const png = new Blob([Uint8Array.from(
    atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="),
    char => char.charCodeAt(0),
  )], { type: "image/png" });
  const originals = [svg, png];
  await db.images.bulkPut(originals.map((blob, i) => ({
    id: "asset-" + i, documentId: "main", blob, createdAt: 100 + i,
  })));
  await db.chapters.put({ id: "main.1", content: originals.map((_, i) => ({
    type: "image", attrs: { src: "asset-" + i, id: "image-" + i },
  })) });
  const branch = await createDocumentBranch("main", "Workspace", { agentWorkspace: true });
  const checkCopy = async (id: string) => {
    const doc = await db.documents.get(id);
    expect("altTitle" in doc!).toBe(false);
    const chapter = await db.chapters.get(id + ".1");
    for (const [i, original] of originals.entries()) {
      const key = chapter!.content[i].attrs!.src;
      expect(key).not.toBe("asset-" + i);
      const image = await db.images.get(key);
      expect(image?.documentId).toBe(id);
      expect(image?.createdAt).toBe(100 + i);
      expect(image?.blob.type).toBe(original.type);
      expect(new Uint8Array(await image!.blob.arrayBuffer())).toEqual(new Uint8Array(await original.arrayBuffer()));
    }
  };
  const fresh = await compareDocumentBranch(branch.id);
  expect(fresh.sections).toEqual([]);
  await checkCopy(branch.id);
  const saved = await db.chapters.get(branch.id + ".1");
  const svgId = saved!.content[0].attrs!.src;
  await db.images.update(svgId, { blob: svg.slice(0, svg.size, "image/webp") });
  expect((await compareDocumentBranch(branch.id)).sections.map(section => section.key)).toEqual(["images"]);
  await db.images.update(svgId, { blob: svg });
  await db.chapters.update(saved!.id, { content: [...saved!.content, ...content("Edit")] });
  const changed = await compareDocumentBranch(branch.id);
  expect(changed.sections.map(section => section.key)).toEqual(["chapters"]);
  await mergeDocumentBranch(branch.id, changed.review);
  await checkCopy("main");
  await checkCopy((await db.documents.toArray()).find(doc => doc.recovery)!.id);
  expect((await compareDocumentBranch(branch.id)).sections).toEqual([]);
});

test("local copying keeps explicit English titles and comparison still detects real metadata changes", async () => {
  for (const altTitle of ["", "  English title  "]) {
    await db.documents.update("main", { altTitle });
    const branch = await createDocumentBranch("main", altTitle ? "Named" : "Empty");
    expect((await db.documents.get(branch.id))?.altTitle).toBe(altTitle);
    expect((await compareDocumentBranch(branch.id)).sections).toEqual([]);
    await db.documents.update(branch.id, { altTitle: "Updated" });
    expect((await compareDocumentBranch(branch.id)).sections[0].entries[0].key).toBe("altTitle");
  }
});

test("workspace review binds both sources and preserves the pre-merge document", async () => {
  const branch = await createDocumentBranch("main", "AI", { agentWorkspace: true });
  await expect(checkWorkspace("main", true)).rejects.toThrow();
  await checkWorkspace(branch.id);
  const old = await compareDocumentBranch(branch.id);
  await db.chapters.put({ id: branch.id + ".1", content: content("Revision") });
  await expect(mergeDocumentBranch(branch.id)).rejects.toThrow();
  await expect(mergeDocumentBranch(branch.id, old.review)).rejects.toThrow();
  const fresh = await compareDocumentBranch(branch.id);
  await mergeDocumentBranch(branch.id, fresh.review);
  const backup = (await db.documents.toArray()).find(item => item.recovery);
  expect(backup?.recovery?.sourceDocumentId).toBe("main");
  expect(JSON.stringify(await db.chapters.get(backup!.id + ".1"))).toContain("Original content");
  expect(JSON.stringify(await db.chapters.get("main.1"))).toContain("Revision");
  expect((await db.documents.get(branch.id))?.agentWorkspace).toBe(true);
  await expect(checkWorkspace(backup!.id, true)).rejects.toThrow();
});

test("a failed recovery write leaves both reviewed manuscripts intact", async () => {
  const branch = await createDocumentBranch("main", "AI", { agentWorkspace: true });
  await db.chapters.put({ id: branch.id + ".1", content: content("Revision") });
  const { review } = await compareDocumentBranch(branch.id);
  const failRecovery = (_id: unknown, doc: HighTexDocument) => {
    if (doc.recovery) throw Error("Recovery storage full");
  };
  db.documents.hook("creating", failRecovery);
  try {
    await expect(mergeDocumentBranch(branch.id, review)).rejects.toThrow("Recovery storage full");
  } finally {
    db.documents.hook("creating").unsubscribe(failRecovery);
  }
  expect(await db.documents.count()).toBe(2);
  expect((await compareDocumentBranch(branch.id)).review).toEqual(review);
});

test("a new version cannot be deleted by an older confirmation", async () => {
  const original = await createDocumentBranch("main", "First revision");
  const confirmed = await db.documentDeletionIds("main");
  expect(confirmed).toEqual([original.id, "main"]);
  const added = await createDocumentBranch("main", "Second revision");
  await expect(db.deleteDocument("main", confirmed)).rejects.toThrow();
  expect(await db.documents.count()).toBe(3);
  expect(await db.chapters.get("main.1")).toBeDefined();
  await db.deleteDocument(added.id, await db.documentDeletionIds(added.id));
  expect(await db.documentDeletionIds("main")).toEqual(confirmed);
  await db.deleteDocument("main", confirmed);
  expect(await db.documents.count()).toBe(0);
  expect(await db.chapters.count()).toBe(0);
});

test("a workspace profile edit does not make an unchanged Main conflict with its branch", async () => {
  picture = new Uint8Array([1, 2, 3]);
  const branch = await createDocumentBranch("main", "Revision");
  await db.chapters.put({
    id: branch.id + ".1",
    content: content("Revised content"),
  });
  profile = {
    ...profile,
    name: "Updated writer",
    cv: "Updated global CV",
    advisorName: "Updated global advisor",
  };
  picture = new Uint8Array([4, 5, 6]);
  invalidateWorkspaceAuthorProfile();
  await mergeDocumentBranch(branch.id);
  expect(JSON.stringify((await db.chapters.get("main.1"))?.content)).toContain(
    "Revised content",
  );
});
test.each(["title", "content"])(
  "a changed Main %s still prevents branch merge",
  async (change) => {
    const branch = await createDocumentBranch("main", "Revision");
    if (change === "title")
      await db.documents.update("main", { title: "Changed title" });
    else
      await db.chapters.put({
        id: "main.1",
        content: content("Changed main content"),
      });
    await expect(mergeDocumentBranch(branch.id)).rejects.toThrow();
    expect((await db.documents.get("main"))?.title).toBe(
      change === "title" ? "Changed title" : "Main title",
    );
  },
);
test("a changed server workspace advisor still prevents branch merge", async () => {
  profile = { ...profile, isCloud: true, advisorName: "Original advisor" };
  invalidateWorkspaceAuthorProfile();
  await db.documents.update("main", {
    profile: { ...emptyAuthorProfile(), advisorName: "Original advisor" },
  });
  const branch = await createDocumentBranch("main", "Revision");
  await db.documents.update("main", {
    profile: { ...emptyAuthorProfile(), advisorName: "Changed advisor" },
  });
  profile = { ...profile, advisorName: "Changed advisor" };
  invalidateWorkspaceAuthorProfile();
  await expect(mergeDocumentBranch(branch.id)).rejects.toThrow();
});

test.each([false, true])(
  "legacy archive revisions preserve conflicts after a profile change (main changed: %s)",
  async (changed) => {
    picture = new Uint8Array([1, 2, 3]);
    const baseline = await new Exporter("main").buildExport();
    const branch = await createDocumentBranch("main", "Legacy revision");
    await db.documents.update(branch.id, {
      parentRevision: await archiveSha256(baseline.buffer),
    });
    await db.chapters.put({
      id: branch.id + ".1",
      content: content("Revised legacy content"),
    });
    profile = { ...profile, name: "New global author", cv: "New global CV" };
    picture = new Uint8Array([4, 5, 6]);
    invalidateWorkspaceAuthorProfile();
    if (changed) {
      await db.documents.update("main", { title: "Changed main title" });
      await expect(mergeDocumentBranch(branch.id)).rejects.toThrow();
      expect((await db.documents.get("main"))?.title).toBe(
        "Changed main title",
      );
    } else {
      await mergeDocumentBranch(branch.id);
      expect(
        JSON.stringify((await db.chapters.get("main.1"))?.content),
      ).toContain("Revised legacy content");
      expect((await db.documents.get(branch.id))?.parentRevision).toStartWith(
        "document-v1:",
      );
    }
  },
);

test.each([false, true])(
  "legacy cloud revision restores only global identity (academic changed: %s)",
  async (changed) => {
    profile = { ...profile, isCloud: true, advisorName: "Original advisor" };
    invalidateWorkspaceAuthorProfile();
    await db.documents.update("main", {
      profile: { ...emptyAuthorProfile(), advisorName: "Original advisor" },
    });
    const baseline = await new Exporter("main").buildExport();
    const branch = await createDocumentBranch("main", "Cloud legacy revision");
    await db.documents.update(branch.id, {
      parentRevision: await archiveSha256(baseline.buffer),
    });
    profile = { ...profile, name: "Changed global author" };
    invalidateWorkspaceAuthorProfile();
    if (changed) {
      profile = { ...profile, advisorName: "New academic advisor" };
      invalidateWorkspaceAuthorProfile();
      await expect(mergeDocumentBranch(branch.id)).rejects.toThrow();
    } else {
      await mergeDocumentBranch(branch.id);
      expect((await db.documents.get("main"))?.profile?.advisorName).toBe(
        "Original advisor",
      );
    }
  },
);

test.each([false, true])("pre-filter branch revisions still require unchanged cited metadata (changed: %s)", async (changed) => {
  const used = "@book{used,title={Main publication}}";
  const extra = "@book{extra,title={Unused publication}}";
  await db.cite.bulkPut([{ key: "used", bib: used }, { key: "extra", bib: extra }]);
  await db.chapters.put({ id: "main.1", content: [
    { type: "paragraph", content: [{ type: "cite", attrs: { cite: "used" } }] },
  ] });
  const { entries } = await new Exporter("main").buildExport();
  entries["files/assets/references.json"] = strToU8(JSON.stringify({ extra, used }));
  const branch = await createDocumentBranch("main", "Former revision");
  expect(await db.cite.count()).toBe(2);
  await db.documents.update(branch.id, {
    parentRevision: await documentBranchRevision(zipSync(entries)),
  });
  if (changed) {
    await db.cite.update("used", { bib: used.replace("Main", "Revised") });
    await expect(mergeDocumentBranch(branch.id)).rejects.toThrow();
  } else {
    await mergeDocumentBranch(branch.id);
    expect(await db.cite.count()).toBe(2);
  }
});

test("a version and merge keep the document citation instead of an earlier branch duplicate", async () => {
  const bib = "@book{entry,title={Original},author={Writer},year={2025}}";
  const other = "branch_other_cite50";
  await db.cite.bulkPut([{ key: other, bib }, { key: "source", documentId: "main", bib }]);
  await db.chapters.put({
    id: "main.1",
    content: [{ type: "paragraph", content: [{ type: "cite", attrs: { cite: "source" } }] }],
  });
  const revision = await createDocumentBranch("main", "Revision");
  const key = async (id: string) => (await db.chapters.get(id + ".1"))?.content[0].content?.[0].attrs?.cite;
  expect(await key(revision.id)).toBe("source");
  await db.cite.update(other, { bib: bib.replace("Original", "Other") });
  await mergeDocumentBranch(revision.id);
  expect(await key("main")).toBe("source");
  const { entries } = await new Exporter("main").buildExport();
  expect(JSON.parse(new TextDecoder().decode(entries["files/assets/references.json"]))).toEqual({ source: bib });
});

test("pasted manual=false citations travel with their bibliography and true manual text stays intact", async () => {
  const bib = "@book{entry,title={Original},author={Writer},year={2025}}";
  await db.cite.put({ key: "source", bib });
  const manual = { manual: true, cite: "", text: "Manual", year: "2020" };
  await db.chapters.put({
    id: "main.1",
    content: [{ type: "paragraph", content: [
      { type: "cite", attrs: { cite: "source", manual: "false" } },
      { type: "cite", attrs: manual },
    ] }],
  });
  const revision = await createDocumentBranch("main", "Pasted");
  const nodes = (await db.chapters.get(revision.id + ".1"))!.content[0].content!;
  expect(nodes[0].attrs?.cite).toBe("source");
  expect(nodes[1].attrs).toEqual(manual);
});

test("metadata updates stay on the authorized version, reject conflicts and survive review and merge", async () => {
  const branch = await createDocumentBranch("main", "Metadata", { agentWorkspace: true });
  const before = metadataOf(branch);
  const after = patchedMetadata(before, {
    title: "Judul baru", altTitle: "New title", keywords: { indonesian: ["antrean"], english: ["queue"] },
  });
  const save = (id: string) => saveMetadata(id, before, after, true, () => {});
  await expect(save("main")).rejects.toThrow();
  documentDrafts.set(branch.id, { document: branch, commit: async () => {} });
  try {
    await expect(save(branch.id)).rejects.toThrow();
  } finally {
    documentDrafts.delete(branch.id);
  }
  await expect(saveMetadata(branch.id, before, after, true, () => { throw Error("closed"); })).rejects.toThrow("closed");
  await save(branch.id);
  expect(metadataOf((await db.documents.get("main"))!)).toEqual(before);
  expect(metadataOf((await db.documents.get(branch.id))!)).toEqual(after);
  await expect(save(branch.id)).rejects.toThrow();
  await saveMetadata(branch.id, after, before, true, () => {});
  expect(metadataOf((await db.documents.get(branch.id))!)).toEqual(before);
  await save(branch.id);
  const {review} = await compareDocumentBranch(branch.id);
  await mergeDocumentBranch(branch.id, review);
  expect(metadataOf((await db.documents.get("main"))!)).toEqual(after);
});

test("writing session stages metadata until approval and enforces receipts, reject, stale reads and undo", async () => {
  const doc = new Document("main");
  const chapter = new Chapter({document:doc, documentId:"main", chapter:"abstract", isolated:true});
  const english = new Chapter({document:doc, documentId:"main", chapter:"abstract-en", isolated:true});
  doc.chapters = [chapter,english];
  chapter.title = (await chapter.query.getChapterTitle())!;
  english.title = (await english.query.getChapterTitle())!;
  expect([chapter.title,english.title]).toEqual(["ABSTRAK","ABSTRACT"]);
  const initial = (await db.documents.get("main"))!;
  const cache = spyOn(doc,"getDocument").mockReturnValue(initial);
  const hook = spyOn(editorEvents,"getEditorChapter").mockReturnValue(chapter);
  const editor = {isEditable:true,view:{composing:false}} as Editor;
  const session = new WritingSession("main",()=>editor,()=>{},()=>{});
  try {
    const read = await session.handle({name:"get_document",args:{}});
    if ("error" in read) throw Error(read.error);
    const { metadataRevision } = read.result as {metadataRevision:string};
    const propose = (draftId:string) => session.handle({name:"update_metadata",
      args:{draftId,metadataRevision,patch:{title:"Revisi",keywords:{english:["queue"]}}}});
    expect(await propose("reject")).toMatchObject({result:{status:"review"}});
    expect(session.discard(true)?.status).toBe("rejected");
    expect(await propose("reject")).toMatchObject({result:{status:"rejected"}});
    expect(await propose("approve")).toMatchObject({result:{status:"review"}});
    expect(await propose("busy")).toHaveProperty("error");
    expect((await db.documents.get("main"))?.title).toBe("Main title");
    const draft = session.draft;
    if (!draft || !("before" in draft)) throw Error("Expected a metadata proposal");
    const undo = await session.acceptMetadata(draft);
    expect(session.last?.status).toBe("accepted");
    expect(await session.handle({name:"get_document",args:{}})).toMatchObject({
      result:{title:"Revisi",keywords:{indonesian:[],english:["queue"]}},
    });
    expect(await propose("stale")).toHaveProperty("error");
    await undo!();
    expect(metadataOf((await db.documents.get("main"))!)).toEqual(metadataOf(initial));
    expect(session.canUndo).toBe(false);
  } finally {
    session.dispose();
    hook.mockRestore();
    cache.mockRestore();
  }
});

test("revoking an in-flight agent transaction rolls back writes and leaves the next edit usable", async () => {
  const cancellation = new AbortController();
  const pending = db.transaction("rw", db.chapters, db.documents, async () => {
    abortPendingWrite(cancellation.signal);
    await db.chapters.put({ id: "main.1", content: content("Uncommitted") });
    cancellation.abort();
    await db.documents.update("main", { title: "Uncommitted" });
  });
  await expect(Promise.resolve(pending)).rejects.toThrow();
  expect((await db.chapters.get("main.1"))?.content).toEqual(content("Original content"));
  expect((await db.documents.get("main"))?.title).toBe("Main title");
  await db.chapters.put({ id: "main.1", content: content("Manual") });
  expect((await db.chapters.get("main.1"))?.content).toEqual(content("Manual"));
});

test("only a reviewed overwrite replaces a changed Main and preserves its latest draft", async () => {
  const branch = await createDocumentBranch("main", "Revision");
  await db.chapters.put({ id: branch.id + ".1", content: content("New text") });
  await db.chapters.put({ id: "main.1", content: content("Recent edit") });
  const comparison = await compareDocumentBranch(branch.id);
  expect(await branchMergeMode(comparison.main, comparison.branch)).toBe("overwrite");
  await expect(mergeDocumentBranch(branch.id, comparison.review)).rejects.toBeInstanceOf(MainChanged);
  await expect(mergeDocumentBranch(branch.id, undefined, "overwrite")).rejects.toThrow();
  await mergeDocumentBranch(branch.id, comparison.review, "overwrite");
  const recovery = (await db.documents.toArray()).find(row => row.recovery);
  expect(recovery?.recovery?.sourceDocumentId).toBe("main");
  expect((await db.chapters.get(recovery!.id + ".1"))?.content).toEqual(content("Recent edit"));
  for (const id of ["main", branch.id])
    expect((await db.chapters.get(id + ".1"))?.content).toEqual(content("New text"));
  const fresh = await compareDocumentBranch(branch.id);
  expect(await branchMergeMode(fresh.main, fresh.branch)).toBe("merge");
});

test.each(["main", "branch", "base", "format"])("overwrite stops if %s changes after review", async side => {
  const branch = await createDocumentBranch("main", "Revision");
  await db.documents.update("main", { title: "Recent title" });
  const { review } = await compareDocumentBranch(branch.id);
  if (side === "base") await db.documents.update(branch.id, { parentRevision: "different" });
  else if (side === "format") await db.documents.update(branch.id, { category: "2" });
  else await db.chapters.put({ id: (side === "main" ? "main" : branch.id) + ".1", content: content("Later edit") });
  await expect(mergeDocumentBranch(branch.id, review, "overwrite")).rejects.toThrow();
  expect((await db.documents.get("main"))?.title).toBe("Recent title");
  expect((await db.documents.toArray()).some(row => row.recovery)).toBe(false);
});
