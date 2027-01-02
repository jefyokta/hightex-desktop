import { DiagramTemplates } from "../src/editor/diagram/templates";
import "fake-indexeddb/auto";
import Dexie from "dexie";
import { indexedDB, IDBKeyRange } from "fake-indexeddb";
import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { parseHighTex } from "@hightex/importer";
import { strToU8, zipSync } from "fflate";
import { HighTexDB } from "../src/editor/storage/hightex-db";
import { DocumentAssets } from "../src/editor/storage/document-assets";
import { prepareDocumentBranch } from "../src/editor/storage/document-branches";
import { documentRenderModel } from "../src/editor/document/render-model";
import { readDocumentSnapshot } from "../src/editor/storage/document-snapshot";
import { prepareCloudDraft } from "../src/cloud/draft-transfer";
import { captureDraft, installDraft, prepareDraftImport } from "../src/utils/htx/draft-transfer";
import { Exporter } from "../src/utils/htx/exporter";
import { contentFingerprint } from "../src/utils/htx/content-fingerprint";
import { cleanUnused } from "../src/utils/clean-unused-data";
import { emptyAuthorProfile } from "../src/utils/document-profile";
import { sourceIssue, templates } from "../src/editor/diagram/source";
import { Schema } from "../src/utils/htx/schema";

Dexie.dependencies.indexedDB = indexedDB;
Dexie.dependencies.IDBKeyRange = IDBKeyRange;
const db = HighTexDB.getInstance();
const assets = new DocumentAssets(db);
const categories = [{ id: 1, name: "TA", variant: "thesis", chapters: [] }] as Category[];
const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
beforeAll(async () => {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: Object.assign(new EventTarget(), {
      profile: { get: async () => emptyAuthorProfile(), picture: async () => false },
      hightex: { categories: async () => categories },
    }),
  });
  await db.open();
});
beforeEach(async () => { await Promise.all(db.tables.map(t => t.clear())); });
afterAll(async () => {
  await db.delete();
  if (previous) Object.defineProperty(globalThis, "window", previous);
  else Reflect.deleteProperty(globalThis, "window");
});

const visual = strToU8("same visual bytes");
const code = "\uFEFFflowchart TD\r\n A-->B\r\n%% judul é";
const figure = (id: string) => ({
  type: "imageFigure", attrs: { id, figureId: id },
  content: [
    { type: "image", attrs: { id: id + "-image", src: id, width: 345 } },
    { type: "figcaption", content: [{ type: "text", text: "Caption " + id }] },
  ],
});
const fixture = () => zipSync({
  "manifest.json": strToU8('{"version":4,"format":"json","document":{"id":"local","category":"1"}}'),
  "files/chapters/4.json": strToU8(JSON.stringify([
    ...["a", "b", "photo", "missing"].map(figure),
    { type: "paragraph", content: [{type:"refComponent",attrs:{link:"a",ref:"imageFigure"}}] },
  ])),
  "files/assets/sources/a.mmd": strToU8(code),
  "files/assets/sources/b.mmd": strToU8(code + " "),
  "files/assets/sources/missing.mmd": strToU8("recover"),
  "files/assets/images/b.webp": visual,
  "files/assets/images/photo.webp": visual,
  "files/assets/images/a.webp": visual,
});

function verify(bytes: Uint8Array) {
  const model = parseHighTex(bytes);
  expect(model.manifest.schema_version).toBe(4);
  expect(model.chapters[0].id).toBe("4");
  const nodes = model.chapters[0].content;
  const ids = nodes.slice(0, 4).map((node, index) => {
    const original = figure(["a","b","photo","missing"][index]);
    const src = node.content![0].attrs!.src as string;
    expect(node.attrs).toEqual(original.attrs);
    expect(node.content![1]).toEqual(original.content[1]);
    expect(node.content![0].attrs).toEqual({ ...original.content[0].attrs, src });
    return src;
  });
  expect(new Set(ids).size).toBe(4);
  expect(nodes[4].content![0].attrs!.link).toBe("a");
  expect(Object.keys(model.sources!)).toHaveLength(3);
  expect(strToU8(model.sources![ids[0]].content)).toEqual(strToU8(code));
  expect(model.sources![ids[1]].content).toBe(code + " ");
  expect(model.sources![ids[2]]).toBeUndefined();
  expect(model.sources![ids[3]].content).toBe("recover");
  expect(model.images[ids[3]]).toBeUndefined();
  for (const id of ids.slice(0,3)) expect(model.images[id].bytes).toEqual(visual);
}

test("chapter IV survives import, export, independent branch and cloud draft without a mounted editor", async () => {
  const prepared = await prepareDraftImport(parseHighTex(fixture()), "local", categories, "local_");
  await installDraft(db, prepared, await captureDraft(db, "local"));
  await assets.saveDiagram(new Blob([visual]), "local", "removed revision");
  const archive = await new Exporter("local").buildExport();
  verify(archive.buffer);
  const direct = await documentRenderModel(await readDocumentSnapshot("local"));
  expect(await contentFingerprint(direct)).toBe(await contentFingerprint(archive.buffer));
  const branch = await prepareDocumentBranch(archive.document, "copy", archive.buffer);
  const id = branch.state.document.id;
  await installDraft(db, branch, await captureDraft(db, id));
  const copy = await new Exporter(id).buildExport();
  verify(copy.buffer);
  await Promise.all(db.tables.map(t => t.clear()));
  const cloud = await prepareCloudDraft(copy.buffer, "other", categories);
  await installDraft(db, cloud, await captureDraft(db, "other"));
  await cleanUnused();
  verify((await new Exporter("other").buildExport()).buffer);
});

test("same pixels do not alias distinct sources, documents or a detached copy", async () => {
  const blob = new Blob([visual], {type:"image/webp"});
  const a = await assets.saveDiagram(blob, "one", code);
  const b = await assets.saveDiagram(blob, "one", code + " ");
  const copy = await assets.copyImage(a, "two");
  const plain = await assets.detachDiagram(a, "one");
  expect(new Set([a,b,copy,plain]).size).toBe(4);
  expect(await assets.saveDiagram(blob, "one", code)).toBe(a);
  expect(await assets.source(plain)).toBeUndefined();
  expect((await assets.source(a))?.content).toBe(code);
  await db.deleteDocument("one");
  expect((await assets.source(copy))?.content).toBe(code);
  expect(await assets.source(a)).toBeUndefined();
});

test("v4 retains optional HXC pins and v2/v3 are unchanged without sources", () => {
  const schema = new Schema();
  const doc = { id:"doc", title:"", altTitle:"", category:"1", keywords:{indonesian:[],english:[]} } as HighTexDocument;
  const pin = { resourceVersion:"1.0.0", digest:"a".repeat(64) } as CategoryPackageIdentity;
  expect(schema.createManifest(doc).schema_version).toBe(2);
  expect(schema.createManifest(doc,"json",pin).schema_version).toBe(3);
  const manifest = schema.createManifest(doc,"json",pin,true);
  expect(parseHighTex(zipSync({"manifest.json":strToU8(JSON.stringify(manifest))})).manifest).toMatchObject({
    schema_version:4, document:{categoryFormat:pin},
  });
});

test("templates are local and input limits apply before rendering", () => {
  for (const text of Object.values(templates)) expect(sourceIssue(text)).toBeUndefined();
  for (const text of ["%%{init: {}}%%", "click A callback", "A[<script>]", "---\nconfig:", "A[https://example.org]"])
    expect(sourceIssue(text)).toBe("diagram.unsafe");
  expect(sourceIssue("é".repeat(135000))).toBe("diagram.large");
});

test("saved Mermaid templates persist per workspace without overwriting a newer copy", () => {
  function workspace() {
    const values = new Map<string,string>();
    return {
      get length() { return values.size; },
      key: (i:number) => Array.from(values.keys())[i] ?? null,
      clear: () => values.clear(),
      getItem: (key:string) => values.get(key) ?? null,
      setItem: (key:string,value:string) => { values.set(key,value); },
      removeItem: (key:string) => { values.delete(key); },
    };
  }
  const first = workspace(), second = workspace();
  let active = first;
  const library = new DiagramTemplates(() => active);
  expect(library.save("  Example ",templates.er)).toBe(true);
  expect(library.save("Example",templates.flowchart)).toBe(false);
  expect(library.save("unsafe","click A callback")).toBe(false);
  const original = {name:"Example",code:templates.er};
  expect(new DiagramTemplates(() => first).list()).toEqual([original]);
  active = second;
  expect(library.list()).toEqual([]);
  expect(library.save("Example",templates.sequence)).toBe(true);
  library.remove(original);
  expect(library.list()[0].code).toBe(templates.sequence);
  active = first;
  library.remove(original);
  expect(library.list()).toEqual([]);
});
