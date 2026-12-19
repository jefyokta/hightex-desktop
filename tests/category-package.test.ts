import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { CategoryPackageStore } from "../electron/service/category-package-store";
import { CategoryFormatCatalog } from "../electron/service/category-format-catalog";
import { CategoryFormat } from "../src/document-engine/category";
import { sha256Bytes } from "../src/utils/sha256";
import { loadSource } from "./helpers/load-source";
import type { Engine } from "../src/compiler/engine";
import { CategoryDesktopUpdateRequired, CategoryPackageError } from "../src/exception/category-package-error";
import { CategoryDesktopVersion } from "../src/document-engine/category/desktop-version";
import { CategoryStyles } from "../src/document-engine/category/styles";
import { InstallerCategorySnapshot } from "../scripts/create-category-snapshot";
import { ServerUrl } from "../electron/url/server-url";
import { categoryFixture, categoryFixtureFiles } from "./helpers/category-archive.cjs";

const identity = { categoryId: 12, resourceVersion: "0.1.0" };
const manifest: CategoryPackageManifest & { format: string; schemaVersion: number } = {
  format: "hightex-category",
  schemaVersion: 1,
  ...identity,
  entrypoint: "format.json",
  assets: ["styles/thesis.css"],
};
const assets = {
  "format.json": strToU8("{}"),
  "styles/thesis.css": strToU8("[data-hxc-document] { color: black; }"),
};

function archive(files: Record<string, Uint8Array> = assets, metadata = manifest) {
  return zipSync({ "manifest.json": strToU8(JSON.stringify(metadata)), ...files });
}

async function open(bytes: Uint8Array, expected = identity) {
  return CategoryFormat.readArchive(bytes, { ...expected, digest: await sha256Bytes(bytes) });
}

async function catalogModel(database: Database) {
  const schema = await import("../electron/database/core/schema");
  const model = loadSource<typeof import("../electron/database/core/model")>(
    new URL("../electron/database/core/model.ts", import.meta.url),
    {
      "./connection": { Connection: { get: () => database } },
      "./schema": schema,
      "../builder/select": await import("../electron/database/builder/select"),
      "../builder/mutations": await import("../electron/database/builder/mutations"),
      "../builder/grammar": await import("../electron/database/builder/grammar"),
      "../relation": {},
    },
  );
  return loadSource<typeof import("../electron/database/models/category-format-catalog")>(
    new URL("../electron/database/models/category-format-catalog.ts", import.meta.url),
    { "../core/model": model, "../core/schema": schema },
  );
}

async function categoryService(catalog: CategoryFormatCatalog, database: Database, resourcesPath?: string) {
  const { CategoryFormatService } = loadSource<typeof import("../electron/service/category-format-service")>(
    new URL("../electron/service/category-format-service.ts", import.meta.url),
    {
      electron: { app: { isPackaged: Boolean(resourcesPath) } },
      "node:crypto": await import("node:crypto"),
      "node:path": await import("node:path"),
      "node:fs": await import("node:fs"),
      "node:fs/promises": await import("node:fs/promises"),
      "../database/models/category-format-catalog": await catalogModel(database),
      "../../src/document-engine/category": { CategoryFormat },
      "../concerns/has-storage": { HasStorage: class {} },
      "../url/server-url": { ServerUrl: { instance: new ServerUrl("https://catalog.test") } },
      "./logger-service": {},
      "./category-format-catalog": { CategoryFormatCatalog },
      "./category-package-store": { CategoryPackageStore },
    },
    { Uint8Array, process: { resourcesPath } },
  );
  Object.defineProperty(CategoryFormatService, "instanceCatalog", { value: catalog });
  return CategoryFormatService;
}

function installerSeed(data: unknown) {
  return `SELECT CAST(X'${Buffer.from(JSON.stringify(data), "utf8").toString("hex")}' AS TEXT) AS payload;\n`;
}

describe("category package archive", () => {
  test("reads exactly the declared files from the pinned release", async () => {
    const pkg = await open(archive());
    expect(pkg.manifest).toEqual({ ...identity, entrypoint: "format.json", assets: ["styles/thesis.css"] });
    expect(pkg.text("styles/thesis.css")).toBe("[data-hxc-document] { color: black; }");
    expect(() => pkg.text("constructor")).toThrow("file is missing");
  });

  test("rejects swapped bytes and mismatched category or revision", async () => {
    const bytes = archive();
    await expect(CategoryFormat.readArchive(bytes, { ...identity, digest: "0".repeat(64) })).rejects.toThrow("SHA-256");
    await expect(open(bytes, { ...identity, categoryId: 13 })).rejects.toThrow("does not match the pin");
    await expect(open(bytes, { ...identity, resourceVersion: "0.2.0" })).rejects.toThrow("does not match the pin");
  });

  test("rejects unsupported manifests and ambiguous declarations", async () => {
    await expect(open(archive(assets, { ...manifest, schemaVersion: 2 }))).rejects.toThrow("unsupported format or schema version");
    await expect(open(archive(assets, { ...manifest, assets: ["format.json"] }))).rejects.toThrow("paths must be distinct");
    await expect(open(archive(assets, { ...manifest, entrypoint: "../format.json" }))).rejects.toThrow("entrypoint");
  });

  test("checks the minimum Desktop version on offline archives", async () => {
    await expect(open(archive(assets, { ...manifest, minDesktopVersion: "1.0.0" })))
      .resolves.toMatchObject({ manifest: { minDesktopVersion: "1.0.0" } });
    await expect(open(archive(assets, { ...manifest, minDesktopVersion: "99.0.0" })))
      .rejects.toMatchObject({ name: "CategoryDesktopUpdateRequired", minDesktopVersion: "99.0.0" });
    await expect(open(archive(assets, { ...manifest, minDesktopVersion: "1.x" })))
      .rejects.toThrow("minDesktopVersion");
    expect(CategoryDesktopVersion.supports("1.12.0", "1.12.0-beta.1")).toBe(false);
    expect(CategoryDesktopVersion.supports("1.12.0", "1.12.0+build.2")).toBe(true);
  });

  test("rejects missing, undeclared, and invalid paths", async () => {
    await expect(open(archive(assets, { ...manifest, assets: [...manifest.assets, "missing.css"] }))).rejects.toThrow("missing.css: declared file is missing");
    await expect(open(archive({ ...assets, "extra.js": strToU8("ignored") }))).rejects.toThrow("extra.js: file is not declared");
    const invalid = open(archive({ ...assets, "../extra.js": strToU8("ignored") }));
    await expect(invalid).rejects.toBeInstanceOf(CategoryPackageError);
    await expect(invalid).rejects.toMatchObject({ path: "../extra.js", reason: "invalid or duplicate ZIP entry path" });
  });

  test("requires valid UTF-8 when a consumer reads a text asset", async () => {
    const pkg = await open(archive({ ...assets, "styles/thesis.css": Uint8Array.of(0xc3, 0x28) }));
    expect(() => pkg.text("styles/thesis.css")).toThrow(CategoryPackageError);
    try {
      pkg.text("styles/thesis.css");
    } catch (error) {
      expect(error).toMatchObject({ path: "styles/thesis.css", reason: "expected UTF-8 text", cause: expect.any(Error) });
    }
  });
});

test("the TOC presents generated lists in their configured print order", () => {
  const labels = ["tot", "tof", "toa", "biblio", "attachment"];
  const headings = new Map(labels.map((label) => [label, { id: label }]));
  const entries: Node[] = [];
  const placeholder = { replaceWith: (...rows: Node[]) => entries.push(...rows) };
  const wrapper = {
    querySelector: () => ({ id: "toc" }),
    querySelectorAll: () => [],
    style: { setProperty: () => {} },
  };
  const { TocBuilder } = loadSource<typeof import("../src/compiler/builder/toc-builder")>(
    new URL("../src/compiler/builder/toc-builder.ts", import.meta.url),
    {},
    { document: {
      createComment: () => placeholder,
      querySelectorAll: () => [],
      getElementById: (id: string) => headings.get(id),
      querySelector: () => headings.get("attachment"),
    } },
  );
  TocBuilder.createItem = (heading) => heading as HTMLDivElement;
  const config = { category: {
    format: { print: { indexes: ["tof", "tot", "toc", "toa"].map((anchor) => ({ anchor })) } },
    index: () => wrapper,
  } };
  TocBuilder.create({ config, root: { querySelectorAll: () => [] } } as unknown as Engine);
  expect(entries.map((row) => (row as HTMLElement).id)).toEqual(["tof", "tot", "toc", "toa", "biblio", "attachment"]);
});

test("sharing CSS contains HXC font bytes without depending on the print window", async () => {
  const font = Uint8Array.of(0, 1, 2, 3);
  const files = { ...assets,
    "styles/thesis.css": strToU8('@font-face { src: url("font.woff2"); }'),
    "styles/font.woff2": font,
  };
  const pkg = await open(archive(files, { ...manifest, assets: [...manifest.assets, "styles/font.woff2"] }));
  const { CategoryTemplates } = loadSource<typeof import("../src/document-engine/category/templates")>(
    new URL("../src/document-engine/category/templates.ts", import.meta.url),
    {
      "./fields": await import("../src/document-engine/category/fields"),
      "./styles": { CategoryStyles },
      "@/exception/category-package-error": { CategoryPackageError },
      "@/utils/parse-italic": {},
      "@/utils/citation": {},
      "@/utils/is-base-64": { toBase64: async (file: File) => {
        const encoded = Buffer.from(await file.arrayBuffer()).toString("base64");
        return `data:${file.type};base64,${encoded}`;
      } },
    },
    { File, URL },
  );
  const format = {
    archive: pkg, print: { styles: ["styles/thesis.css"] },
  } as unknown as CategoryFormat;
  const host = { createElement: () => ({ textContent: "" }) } as unknown as Document;
  const print = new CategoryTemplates(format, {}, host);
  await print.embedAssets();
  expect(print.styles()[0].textContent).toBe('@font-face { src: url("data:font/woff2;base64,AAECAw=="); }');
  print.dispose();
});

test("retains the pinned package on disk after a newer release is installed", async () => {
  const root = await mkdtemp(join(tmpdir(), "hightex-hxc-test-"));
  try {
    const a = archive();
    const b = archive(assets, { ...manifest, resourceVersion: "0.2.0" });
    const pinA = { ...identity, digest: await sha256Bytes(a) };
    const pinB = { ...identity, resourceVersion: "0.2.0", digest: await sha256Bytes(b) };
    const store = new CategoryPackageStore(root);
    await Promise.all([store.install(pinA, a), store.install(pinA, a)]);
    await expect(store.install(pinA, b)).rejects.toThrow("SHA-256");
    await store.install(pinB, b);

    const reopened = new CategoryPackageStore(root);
    expect((await reopened.open(pinA)).manifest.resourceVersion).toBe(pinA.resourceVersion);
    expect((await reopened.open(pinB)).manifest.resourceVersion).toBe(pinB.resourceVersion);
    expect((await readdir(root)).sort()).toEqual([`${pinA.digest}.hxc`, `${pinB.digest}.hxc`].sort());

    await writeFile(join(root, `${pinA.digest}.hxc`), b);
    await expect(reopened.open(pinA)).rejects.toThrow("SHA-256");
    await store.install(pinA, a);
    expect((await reopened.open(pinA)).manifest.resourceVersion).toBe(pinA.resourceVersion);
    await expect(reopened.open({ ...pinA, digest: "../package" })).rejects.toThrow("Invalid HXC SHA-256 digest");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("catalog checks advertise updates while applied versions stay available offline by digest", async () => {
  const root = await mkdtemp(join(tmpdir(), "hightex-hxc-catalog-"));
  const endpoint = new URL("https://hightex.test/api/category-formats");
  try {
    const a = categoryFixture();
    const next = unzipSync(a);
    const baseline = JSON.parse(strFromU8(next["manifest.json"]));
    const pinA = { categoryId: baseline.categoryId, resourceVersion: baseline.resourceVersion, digest: await sha256Bytes(a) };
    const resourceVersion = "1.1.0";
    next["manifest.json"] = strToU8(JSON.stringify({ ...baseline, resourceVersion }));
    const b = zipSync(next);
    const pinB = { categoryId: pinA.categoryId, resourceVersion, digest: await sha256Bytes(b) };
    const releases = {
      a: { ...pinA, size: a.byteLength, publishedAt: "2026-12-01T08:00:00.000Z" },
      b: { ...pinB, size: b.byteLength, publishedAt: "2026-12-02T08:00:00.000Z" },
    };
    let online = true;
    let latestOnly = false;
    let directory = [releases.a];
    let downloaded: string[] = [];
    let cached: unknown;
    const cache = {
      load: () => cached,
      save: (value: unknown) => { cached = value; },
    };
    const request = async (url: URL) => {
      if (!online) throw Error("Offline");
      if (url.href === endpoint.href)
        return Response.json({ data: directory, ...(latestOnly && { updatePolicy: "latest" }) });
      downloaded.push(url.pathname);
      const bytes = url.pathname.endsWith(pinA.digest) ? a : b;
      return new Response(new Uint8Array(bytes), {
        headers: { "content-type": "application/x-hightex" },
      });
    };
    const store = new CategoryPackageStore(root);
    const changed: number[] = [];
    const createCatalog = () => new CategoryFormatCatalog(endpoint, store, cache, () => {}, request, (id) => changed.push(id));
    const catalog = createCatalog();
    await catalog.check();
    expect(catalog.advertised()).toEqual([releases.a]);
    expect(await catalog.available(pinA.categoryId)).toBeUndefined();
    expect(downloaded).toEqual([]);
    await catalog.apply(pinA.categoryId, pinA.digest);
    expect(await catalog.available(pinA.categoryId)).toEqual(pinA);
    // Existing installations stored only the advertised list and package bytes.
    cached = [releases.a];
    directory = [releases.b];
    await catalog.check();
    expect(await catalog.available(pinA.categoryId)).toEqual(pinA);
    expect(catalog.advertised()).toEqual([releases.b]);
    await expect(catalog.apply(pinA.categoryId, pinA.digest)).rejects.toThrow("no longer available");
    const progress: CategoryPackageProgress[] = [];
    await catalog.apply(pinB.categoryId, pinB.digest, (event) => progress.push(event));
    expect(progress[0]).toEqual({ identity: pinB });
    expect(progress.some(({ percent }) => percent !== undefined && percent < 100)).toBe(true);
    expect(progress[progress.length - 1]).toEqual({ identity: pinB, verifying: true });
    expect(await catalog.available(pinB.categoryId)).toEqual(pinB);
    const [installed] = await catalog.installed();
    expect(installed.publishedAt).toBe(releases.b.publishedAt);
    expect(Number.isFinite(Date.parse(installed.downloadedAt ?? ""))).toBe(true);
    expect(downloaded).toEqual([
      `/api/category-formats/1/${pinA.digest}`,
      `/api/category-formats/1/${pinB.digest}`,
    ]);
    downloaded = [];
    await writeFile(join(root, `${pinA.digest}.hxc`), b);
    expect(await catalog.read(pinA.digest, pinA)).toEqual(a);
    expect(downloaded).toEqual([`/api/category-formats/1/${pinA.digest}`]);

    directory = [releases.a, releases.b];
    await expect(catalog.check()).rejects.toThrow("duplicate");
    expect(await catalog.available(pinB.categoryId)).toEqual(pinB);
    directory = [{ ...releases.b, digest: releases.a.digest }];
    await expect(catalog.check()).rejects.toThrow("changed the digest");
    online = false;
    await expect(createCatalog().check()).rejects.toThrow("Offline");
    expect(await createCatalog().available(pinB.categoryId)).toEqual(pinB);
    expect(await createCatalog().read(pinA.digest, pinA)).toEqual(a);
    expect(await createCatalog().available(13)).toBeUndefined();
    await expect(catalog.read(pinA.digest, pinB)).rejects.toThrow("Invalid HXC pin");
    online = true;
    directory = [];
    await catalog.check();
    expect(await catalog.available(pinB.categoryId)).toBeUndefined();
    expect(await catalog.read(pinB.digest, pinB)).toEqual(b);

    latestOnly = true;
    changed.length = 0;
    await catalog.hold(10, pinA);
    await catalog.hold(20, pinA);
    cached = { releases: [releases.a], applied: [pinA] };
    directory = [releases.b];
    await catalog.check();
    online = false;
    const latest = await catalog.latest(pinA.categoryId, pinA, pinA, () => {});
    expect(latest).toEqual({ status: "ready", identity: pinB });
    expect(await catalog.available(pinB.categoryId)).toEqual(pinB);
    expect(changed).toEqual([pinA.categoryId, pinB.categoryId]);
    expect(await catalog.read(pinA.digest, pinA)).toEqual(a);
    await catalog.hold(10, pinB);
    expect(await store.read(pinA.digest)).toEqual(a);
    expect(catalog.pending(pinA.categoryId, pinA)?.digest).toBe(pinB.digest);
    await catalog.hold(20);
    await expect(store.read(pinA.digest)).rejects.toThrow();
    await expect(catalog.read(pinA.digest, pinA)).rejects.toThrow("has been replaced");
    expect(await catalog.latest(pinB.categoryId, { ...pinB, resourceVersion: "2.0.0" }, pinA, () => {}))
      .toMatchObject({ status: "blocked", reason: "older" });
    expect(await catalog.latest(pinB.categoryId, { ...pinB, digest: "c".repeat(64) }, pinA, () => {}))
      .toMatchObject({ status: "blocked", reason: "conflict" });
    online = true;
    const future = { ...releases.b, resourceVersion: "2.0.0", digest: "c".repeat(64), minDesktopVersion: "99.0.0" };
    directory = [future];
    await catalog.check();
    const downloadsBefore = downloaded.length;
    const blocked = await catalog.latest(pinB.categoryId, pinB, pinA, () => {});
    expect(blocked).toMatchObject({ status: "blocked", reason: "desktop-version", minDesktopVersion: "99.0.0" });
    await expect(catalog.apply(future.categoryId, future.digest)).rejects.toBeInstanceOf(CategoryDesktopUpdateRequired);
    expect(downloaded.length).toBe(downloadsBefore);
    expect(await catalog.available(pinB.categoryId)).toEqual(pinB);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}, 12_000);

test("picker and settings resolve local HXC metadata and identity together, including offline fallbacks", async () => {
  const root = await mkdtemp(join(tmpdir(), "hightex-hxc-choices-"));
  const database = new Database(join(root, "hightex.db"));
  try {
    const files = categoryFixtureFiles();
    const manifest = JSON.parse(strFromU8(files["manifest.json"]));
    const format = JSON.parse(strFromU8(files["format.json"]));
    const academicScope = {
      slug: "si-uin-suska", studyProgram: "Sistem Informasi", institution: "UIN Sultan Syarif Kasim Riau",
    };
    files["manifest.json"] = strToU8(JSON.stringify({ ...manifest, resourceVersion: "1.1.0" }));
    files["format.json"] = strToU8(JSON.stringify({ ...format, name: "Pedoman KP", variant: "intern", academicScope }));
    const bytes = zipSync(files);
    const identity = await CategoryFormat.identify(bytes);
    const advertised = { ...identity, resourceVersion: "1.2.0", digest: "a".repeat(64), size: bytes.byteLength };
    const store = new CategoryPackageStore(root);
    await store.install(identity, bytes);
    const catalog = new CategoryFormatCatalog(new URL("https://hightex.test/api/category-formats"), store, {
      load: () => ({ releases: [advertised], applied: [identity] }),
      save: () => { throw Error("Listing must not change the catalog"); },
    }, () => {}, async () => { throw Error("Listing must not use the network"); });
    const resourcesPath = join(root, "installer");
    const bundledDirectory = join(resourcesPath, "category-formats");
    const fallback = categoryFixture(2);
    await mkdir(bundledDirectory, { recursive: true });
    await writeFile(join(bundledDirectory, "category-2.hxc"), fallback);
    const fallbackIdentity = await CategoryFormat.identify(fallback);
    await writeFile(join(bundledDirectory, "catalog.sql"), installerSeed({
      source: "https://catalog.test/api/category-formats",
      latestOnly: false,
      entries: [{ ...fallbackIdentity, size: fallback.byteLength }],
      baselines: [],
    }));
    const CategoryFormatService = await categoryService(catalog, database, resourcesPath);
    const legacy = { id: 90, name: "Kategori lama", variant: "proposal", chapters: [] } satisfies Category;
    const created_at = "2025-11-22T08:00:00.000Z";
    const updated_at = "2026-01-12T08:00:00.000Z";
    const result = await CategoryFormatService.list([{ ...legacy, id: 1, created_at, updated_at }, legacy]);

    expect(result.find(({ category }) => category.id === 1)).toMatchObject({
      category: { name: "Pedoman KP", variant: "intern", academicScope },
      createdAt: created_at,
      directoryUpdatedAt: updated_at,
      current: { identity, bundled: false, downloadedAt: expect.any(String) },
      update: { digest: advertised.digest, resourceVersion: "1.2.0" },
    });
    expect(result.find(({ category }) => category.id === 2)?.current).toMatchObject({
      identity: { categoryId: 2, resourceVersion: "1.0.0" }, bundled: true,
    });
    expect(result.find(({ category }) => category.id === legacy.id)).toMatchObject({
      category: { name: legacy.name, variant: legacy.variant }, current: undefined,
    });
  } finally {
    database.close();
    await rm(root, { recursive: true, force: true });
  }
});

test("the installer snapshot uses the active HXC offline and preserves newer installed revisions", async () => {
  const root = await mkdtemp(join(tmpdir(), "hightex-installer-formats-"));
  const database = new Database(join(root, "hightex.db"));
  try {
    const bytes = categoryFixture(1, "1.2.0");
    const identity = await CategoryFormat.identify(bytes);
    const release = { ...identity, size: bytes.byteLength, publishedAt: "2026-12-10T08:00:00.000Z" };
    const server = new ServerUrl("https://catalog.test");
    const requests: string[] = [];
    let corrupt = false;
    let missing = false;
    const output = join(root, "resources");
    const snapshot = new InstallerCategorySnapshot(server, async (url) => {
      requests.push(url.pathname);
      if (url.pathname === "/api/categories")
        return Response.json({ data: [{
          id: 1, name: "Test thesis", variant: "thesis",
          chapters: [{ chapter: "1", title: "Chapter 1" }],
        }] });
      if (url.pathname === "/api/category-formats")
        return Response.json({ data: missing ? [] : [release], updatePolicy: "latest", layoutBaselines: [identity] });
      if (url.pathname !== `/api/category-formats/1/${identity.digest}`)
        return new Response(null, { status: 404 });
      return new Response(corrupt ? categoryFixture(1, "1.3.0") : bytes, {
        headers: { "content-type": "application/x-hightex" },
      });
    });
    await snapshot.write(output);
    expect(requests.sort()).toEqual([
      "/api/categories",
      "/api/category-formats",
      `/api/category-formats/1/${identity.digest}`,
    ]);
    expect((await readdir(join(output, "category-formats"))).sort()).toEqual(["catalog.sql", "category-1.hxc"]);
    const catalogFile = join(output, "category-formats/catalog.sql");

    const store = new CategoryPackageStore(join(root, "installed"));
    const olderBytes = categoryFixture(1, "1.1.0");
    const older = await CategoryFormat.identify(olderBytes);
    await store.install(older, olderBytes);
    let state: CategoryCatalogState = { releases: [], applied: [older] };
    const catalog = new CategoryFormatCatalog(server.endpoint("/category-formats"), store, {
      load: () => state, save: (next) => { state = next; },
    }, () => {}, async () => { throw Error("Offline"); });
    const source = server.endpoint("/category-formats").href;
    const { CategoryFormatCatalogModel } = await catalogModel(database);
    const records = new CategoryFormatCatalogModel();
    records.boot();
    records.create({ id: source, data: state });
    const service = await categoryService(catalog, database, output);
    expect((await service.readBundled(1))?.identity).toEqual(identity);
    expect(await service.read(identity.digest, identity)).toEqual({ identity, bytes, legacyLayout: true });
    expect(records.find(`${source}#installer`)?.data).toEqual({
      source, latestOnly: true, entries: [release], baselines: [identity],
    });
    expect(records.find(source)?.data).toEqual(state);
    expect(await service.latest(1, older, () => {})).toEqual({ status: "ready", identity });
    expect((await service.list([])).find(({ category }) => category.id === 1)?.current).toMatchObject({
      identity, bundled: true, publishedAt: release.publishedAt,
    });

    const newerBytes = categoryFixture(1, "1.3.0");
    const newer = await CategoryFormat.identify(newerBytes);
    await store.install(newer, newerBytes);
    state = { releases: [], applied: [newer], layoutBaselines: [identity] };
    expect(await service.latest(1, identity, () => {})).toEqual({ status: "ready", identity: newer });
    expect((await service.list([])).find(({ category }) => category.id === 1)?.current).toMatchObject({
      identity: newer, bundled: false,
    });

    const development = await categoryService(catalog, database);
    expect(await development.readBundled(1)).toBeUndefined();
    await store.install(identity, bytes);
    expect(await development.read(identity.digest, identity)).toMatchObject({ legacyLayout: true });
    expect(await development.read(newer.digest, newer)).toMatchObject({ legacyLayout: false });
    const withoutSnapshot = await categoryService(catalog, database, join(root, "missing-catalog"));
    await expect(withoutSnapshot.readBundled(1)).rejects.toThrow();
    await writeFile(catalogFile, installerSeed({ source: "https://other.test/api/category-formats" }));
    const fromOtherServer = await categoryService(catalog, database, output);
    await expect(fromOtherServer.readBundled(1)).rejects.toThrow("does not match the configured server");
    missing = true;
    const incomplete = join(root, "incomplete");
    await expect(snapshot.write(incomplete)).rejects.toThrow("Server has no active HXC releases");
    expect(await readdir(root)).not.toContain("incomplete");
    missing = false;
    corrupt = true;
    const rejected = join(root, "rejected");
    await expect(snapshot.write(rejected)).rejects.toThrow();
    expect(await readdir(root)).not.toContain("rejected");
  } finally {
    database.close();
    await rm(root, { recursive: true, force: true });
  }
}, 12_000);
