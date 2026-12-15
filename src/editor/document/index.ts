import { useIPC } from "@/hooks/use-ipc";
import { getSchema } from "@tiptap/core";
import { Table } from "dexie";
import type { JSONContent } from "@tiptap/core";
import { HighTexDB } from "../storage/hightex-db";
import { DocumentCategoryFormat } from "../storage/document-category-format";
import { Chapter } from "../chapter";
import { ChapterGraph } from "../chapter/chapter-graph";
import { DocumentNotFound } from "../../exception/document-not-found";
import { Manager } from "../manager";
import { CategoryEmpty } from "@/exception/categories-empty";
import { Symbols } from "@/utils/symbol";
import { DocumentIdentities } from "./identities";
import {
  getWorkspaceAuthorProfile,
  resolveAuthorProfile,
} from "@/utils/document-profile";
import type { CategoryFormat } from "@/document-engine/category";

export class Document {
  static current?: Chapter;
  static instance?: Document;

  readonly id: string;
  public readonly table: Table<HighTexDocument, string, HighTexDocument>;
  private version?: string;
  public ready = false;
  public category?: Category;

  private doc?: HighTexDocument;
  public categoryFormat?: CategoryFormat;

  public scheme?: Category["chapters"];
  public chapters: Chapter[] = [];
  readonly identities = new DocumentIdentities();

  public counters = {
    equations: 0,
  };

  public async setFilePath(file?: string) {
    if (!this.doc) return;
    this.doc.file = file;
    return await this.table.update(this.id, { file });
  }

  constructor(documentId: string, version?: string) {
    this.table = HighTexDB.getInstance().documents;
    this.id = documentId;
    this.version = version;
  }

  getVersion() {
    return this.version;
  }

  /** Read-only rendering context; never warm, activate or write the draft store. */
  static fromSnapshot(
    data: HighTexDocument,
    category: Category,
    version?: string,
    format?: CategoryFormat,
  ) {
    const snapshot = new Document(data.id, version);
    snapshot.doc = structuredClone(data);
    snapshot.category = structuredClone(category);
    snapshot.scheme = snapshot.category.chapters;
    snapshot.categoryFormat = format;
    snapshot.chapters = snapshot.buildChaptersFromScheme();
    snapshot.ready = true;
    return snapshot;
  }

  orderedSnapshotChapters<Content extends JSONContent>(
    chapters: readonly { id: string; content: Content[] }[],
  ) {
    const content = new Map(
      chapters.map((chapter) => [chapter.id, chapter.content]),
    );
    return this.chapters.map((chapter) => ({
      id: chapter.getChapter(),
      content: content.get(chapter.getId().slice(this.id.length + 1)) ?? [],
    }));
  }

  async get(): Promise<HighTexDocument> {
    const doc = await this.table.get(this.id);

    if (!doc) throw new DocumentNotFound(this);

    return doc;
  }
  private async createVars() {
    const db = HighTexDB.getInstance();

    await db.setVar("title", this.doc?.title || "", this.id);
    await db.setVar("altTitle", this.doc?.altTitle || "", this.id);
    if (!this.scheme) return;
    for (const chapter of this.scheme) {
      await db.setVar(`chapter${chapter.chapter}`, chapter.title, this.id);
    }
    await Promise.all(
      Symbols.map(([name, value]) =>
        db.documentVariables.put({ name, value, documentId: "global" }),
      ),
    );
  }

  async warm({
    activate = true,
    workspaceIdentity = true,
    forEditing = false,
    sessionFormat,
    previewCategory,
  }: {
    activate?: boolean;
    workspaceIdentity?: boolean;
    forEditing?: boolean;
    sessionFormat?: CategoryPackageIdentity;
    previewCategory?: (category: string) => Promise<CategoryFormat>;
  } = {}) {
    try {
      if (forEditing && !this.version && !previewCategory)
        await DocumentCategoryFormat.prepareStored(this.id, HighTexDB.getInstance(), sessionFormat);
      this.doc = await this.get();
      if (workspaceIdentity) {
        this.doc.profile = resolveAuthorProfile(
          this.doc,
          await getWorkspaceAuthorProfile(),
        );
        this.doc.authorProfileMode = "workspace";
      }
      this.categoryFormat = await (previewCategory
        ? previewCategory(this.doc.category)
        : DocumentCategoryFormat.read(this.doc));
      this.category = this.categoryFormat?.category ?? await Document.resolveDirectoryCategory(this.doc.category);
      this.scheme = this.category.chapters;
      this.chapters = this.buildChaptersFromScheme();
      const chapterIds = this.chapters
        .filter((chapter) => !chapter.frozen)
        .map((chapter) => chapter.getId());
      // Only the editing entry point repairs storage, before a live editor exists.
      if (forEditing) {
        const identityEnabledTypes = new Map(
          this.chapters
            .filter((chapter) => !chapter.frozen)
            .map((chapter) => {
              const schema = getSchema(chapter.extensions.get());
              const types = new Set(
                Object.entries(schema.nodes)
                  .filter(
                    ([name, type]) =>
                      name !== "doc" &&
                      name !== "text" &&
                      type.spec.attrs?.shouldUnique?.default === true,
                  )
                  .map(([name]) => name),
              );
              return [chapter.getId(), types] as const;
            }),
        );
        await this.identities.prepare(this.id, chapterIds, identityEnabledTypes);
      } else await this.identities.load(chapterIds);
      await this.createVars();
      await Promise.all(
        this.chapters.map(async (c) => {
          if (!(await c.query.isCreated())) {
            await c.query.create();
          }
          await c.warm({ persistGraph: forEditing && !c.frozen });
          // await c.graph.sync();
        }),
      );
      this.ready = true;

      if (activate) this.activate();

      return this;
    } catch (e) {
      console.error("WARM FAILED:", e);
      throw e;
    }
  }

  activate() {
    Document.instance = this;
    Manager.app.dispatch("document:warmed", { document: this });
  }

  async getGraphs(): Promise<ChapterGraphData[]> {
    await this.ensureWarmed();

    const result: ChapterGraphData[] = [];

    for (const c of this.chapters) {
      if (c.frozen) continue;
      const data = c.graph.data;
      if (data) result.push(data);
    }

    return result;
  }

  async getHeadings(): Promise<HeadingGraph[]> {
    const graphs = await this.getGraphs();
    return graphs.flatMap((g) => g.headings);
  }

  async getImages(): Promise<ImageGraph[]> {
    const graphs = await this.getGraphs();
    return graphs.flatMap((g) => g.images);
  }

  async getTables(): Promise<TableGraph[]> {
    const graphs = await this.getGraphs();
    return graphs.flatMap((g) => g.tables);
  }

  async getEquations(): Promise<EquationGraph[]> {
    return ChapterGraph.numberEquations(await this.getGraphs());
  }

  private async ensureWarmed() {
    if (!this.doc) {
      throw new Error("Document not warmed. Call warm() first.");
    }
  }

  getDocument(): HighTexDocument {
    if (!this.doc) throw new Error("Document not warmed");
    return this.doc;
  }

  getCustomCategoryFormat() {
    const format = this.categoryFormat;
    if (format && !format.archive.legacyLayout) return format;
  }

  /** Refresh metadata and scheme without replacing live chapters or editing state. */
  async refreshMetadata(
    data: HighTexDocument,
    category: Category,
    current: () => boolean,
  ) {
    const snapshot = Document.fromSnapshot(data, category, this.version);
    const pin = DocumentCategoryFormat.pinnedIdentity(data);
    const previous = this.doc && DocumentCategoryFormat.pinnedIdentity(this.doc);
    snapshot.categoryFormat = data.category === this.doc?.category && pin?.digest === previous?.digest
      ? this.categoryFormat
      : await DocumentCategoryFormat.read(data);
    snapshot.chapters = snapshot.buildChaptersFromScheme();
    const existing = new Map(
      this.chapters.map((chapter) => [chapter.getId(), chapter]),
    );
    if (Document.current?.document === this)
      existing.set(Document.current.getId(), Document.current);
    const chapters = snapshot.chapters.map(
      (chapter) =>
        existing.get(chapter.getId()) ??
        new Chapter({
          chapter: chapter.getChapter(),
          documentId: this.id,
          document: this,
          version: this.version,
          isolated: true,
          frozen: chapter.frozen,
        }).setTitle(chapter.title),
    );
    const added = chapters.filter((chapter) => !existing.has(chapter.getId()));
    await Promise.all(
      added
        .filter((chapter) => !chapter.frozen)
        .map((chapter) => chapter.graph.warm()),
    );
    if (!current()) return false;
    await this.identities.include(added.map((chapter) => chapter.getId()));
    if (!current()) return false;
    this.doc = snapshot.doc;
    this.categoryFormat = snapshot.categoryFormat;
    // Keep category identity stable when only title/configuration changed.
    if (JSON.stringify(this.category) !== JSON.stringify(category))
      this.category = snapshot.category;
    this.scheme = this.category!.chapters;
    this.chapters = chapters.map((chapter, index) =>
      chapter.setTitle(snapshot.chapters[index].title),
    );
    return true;
  }

  async refreshWorkspaceIdentity() {
    if (!this.doc) return;
    const document = this.doc;
    const profile = await getWorkspaceAuthorProfile();
    if (this.doc !== document) return;
    this.doc = {
      ...document,
      authorProfileMode: "workspace",
      profile: resolveAuthorProfile(document, profile),
    };
    Manager.app.dispatch("document:updated", { document: this.doc });
  }

  /** Resolve the format used by the document, including offline installations. */
  static async resolveCategory(
    categoryId: string,
    document?: Pick<HighTexDocument, "category" | "categoryFormat">,
  ) {
    const format = await (document
      ? DocumentCategoryFormat.read(document)
      : DocumentCategoryFormat.readBundled(categoryId));
    return format?.category ?? Document.resolveDirectoryCategory(categoryId);
  }

  private static async resolveDirectoryCategory(categoryId: string) {
    const categories = await useIPC("hightex").hightex.categories();
    if (categories.length == 0) {
      throw new CategoryEmpty();
    }

    const category =
      categories.find((c) => c.id.toString() === categoryId) ??
      (await useIPC("hightex").hightex.category?.(categoryId));
    if (!category) {
      throw new CategoryEmpty(categoryId);
    }
    return category;
  }

  private buildChaptersFromScheme(): Chapter[] {
    if (!this.scheme) return [];
    if (this.categoryFormat) {
      return this.categoryFormat.navigation.map((section) => new Chapter({
        chapter: section.id,
        documentId: this.id,
        document: this,
        version: this.version,
        isolated: true,
        frozen: section.editor === "abbreviations" || section.editor === "cv",
      }).setTitle(section.title));
    }

    const chapters: Chapter[] = this.getDefaultChapter();
    for (const c of this.scheme) {
      chapters.push(
        new Chapter({
          documentId: this.id,
          document: this,
          chapter: c.chapter,
          version: this.version,
          isolated: true,
        }).setTitle(c.title),
      );
    }

    chapters.push(
      new Chapter({
        documentId: this.id,
        document: this,
        chapter: "attachment",
        version: this.version,
        isolated: true,
      }).setTitle("Lampiran"),
    );
    chapters.push(
      new Chapter({
        documentId: this.id,
        document: this,
        chapter: "cv",
        version: this.version,
        isolated: true,
        frozen: true,
      }).setTitle("DAFTAR RIWAYAT HIDUP"),
    );

    return chapters;
  }

  static getCurrentChapter() {
    if (!this.current) throw new Error("No active chapter");
    return this.current;
  }

  static setCurrentChapter(chapter: Chapter) {
    this.current = chapter;
    Chapter.setInstance(chapter);
  }

  private getDefaultChapter() {
    const isIntern = this.category?.variant === "intern";
    const def: Chapter[] = [];

    def.push(
      new Chapter({
        documentId: this.id,
        document: this,
        chapter: "foreword",
        version: this.version,
        isolated: true,
      }).setTitle("KATA PENGANTAR"),
    );
    if (!isIntern) {
      def.push(
        new Chapter({
          documentId: this.id,
          document: this,
          chapter: "presentation",
          version: this.version,
          isolated: true,
        }).setTitle("LEMBAR PERSEMBAHAN"),
      );
    }
    def.push(
      new Chapter({
        documentId: this.id,
        document: this,
        chapter: "abstract",
        version: this.version,
        isolated: true,
      }).setTitle("ABSTRAK"),
      new Chapter({
        documentId: this.id,
        document: this,
        chapter: "abstract-en",
        version: this.version,
        isolated: true,
      }).setTitle("ABSTRACT"),
    );
    def.push(
      new Chapter({
        documentId: this.id,
        document: this,
        chapter: "abbrevation",
        version: this.version,
        isolated: true,
        frozen: true,
      }).setTitle("DAFTAR SINGKATAN"),
    );
    return def;
  }

  destroy() {
    Document.current = undefined;
    Document.instance = undefined;
    this.ready = false;
  }
  async save() {
    if (!this.doc) throw new Error("Document not loaded");
    const document = this.doc;
    const db = HighTexDB.getInstance();
    await db.transaction("rw", this.table, async () => {
      const stored = await this.table.get(this.id);
      const categoryFormat = stored && DocumentCategoryFormat.pinnedIdentity(stored, document.category);
      await this.table.put({ ...document, categoryFormat });
    });
  }
}
