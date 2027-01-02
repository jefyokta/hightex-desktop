import type { FileBaseline } from "../document/files/contracts";
import { HighTexDB } from "./hightex-db";
import { ChapterRepository } from "./chapter-repository";
import { DocumentRepository } from "./document-repository";
import { DocumentAssets } from "./document-assets";
import { ReferenceRepository } from "./reference-repository";

/** A loaded document keeps the same repositories for its entire lifetime. */
export interface DocumentStorage {
  readonly chapters: Pick<
    ChapterRepository,
    "get" | "ensure" | "list" | "graph" | "saveGraph" | "readExisting" | "repairIdentities"
  >;
  readonly documents: Pick<
    DocumentRepository,
    "get" | "watch" | "save" | "setFile" | "prepareFormat"
  >;
  readonly assets: Pick<
    DocumentAssets,
    "initializeVariables" | "getVar" | "variables" | "aliases" | "setAlias" | "removeAlias"
  >;
  readonly references: Pick<ReferenceRepository, "watchCitations">;
  setChapter(
    chapter: HighTexChapter,
    prepare?: () => Promise<HighTexChapter["content"]>,
  ): Promise<HighTexChapter["content"]>;
  scheduleAutosave?(id: string, persist: () => Promise<void>): Promise<void>;
  waitForChapter(id: string): Promise<void>;
  waitForDocument(documentId: string): Promise<void>;
}

export class Storage implements DocumentStorage {
  private static readonly stores = new WeakMap<HighTexDB, Storage>();
  private readonly drafts = new Map<string, {
    persist: () => Promise<void>;
    flush: () => void;
    saved: Promise<void>;
  }>();
  private readonly chapterWrites = new Map<string, Promise<unknown>>();
  readonly documents: DocumentRepository;
  readonly chapters: ChapterRepository;
  readonly assets: DocumentAssets;
  readonly references: ReferenceRepository;

  private constructor(private readonly db: HighTexDB) {
    this.documents = new DocumentRepository(db);
    this.chapters = new ChapterRepository(db);
    this.assets = new DocumentAssets(db);
    this.references = new ReferenceRepository(db);
  }

  /** Preview bindings may change while another workspace still has pending writes. */
  static get instance() {
    const db = HighTexDB.getInstance();
    let storage = this.stores.get(db);
    if (!storage) {
      storage = new Storage(db);
      this.stores.set(db, storage);
    }
    return storage;
  }

  readonly baselines = {
    get: async (path: string) => this.db.table<FileBaseline>("file").get(path),
    put: async (record: FileBaseline) => {
      await this.db.table<FileBaseline>("file").put(record);
    },
  };

  /** Only editor snapshots may supersede one another. A fixed window also
   * commits during continuous typing. Review and explicit writes stay ordered. */
  scheduleAutosave(id: string, persist: () => Promise<void>): Promise<void> {
    const waiting = this.drafts.get(id);
    if (waiting) {
      waiting.persist = persist;
      return waiting.saved;
    }
    let commit!: () => void;
    const saved = new Promise<void>((resolve, reject) => {
      commit = async () => {
        try {
          await draft.persist();
          resolve();
        } catch (error) {
          reject(error);
        }
      };
    });
    const draft = {
      persist,
      saved,
      flush: () => {
        clearTimeout(timer);
        this.drafts.delete(id);
        // Enqueue setChapter synchronously before any subsequent direct write.
        commit();
      },
    };
    const timer = setTimeout(draft.flush, 120);
    this.drafts.set(id, draft);
    return saved;
  }

  async setChapter(chapter: HighTexChapter, prepare?: () => Promise<HighTexChapter["content"]>) {
    this.drafts.get(chapter.id)?.flush();
    const persist = () =>
      this.db.transaction(
        "rw",
        [this.db.documents, this.db.chapters, ...(prepare ? [this.db.cite, this.db.images] : [])],
        async () => {
          // Resolve staged references and write the resulting chapter in one transaction.
          if (prepare) chapter = { ...chapter, content: await prepare() };
          await this.db.chapters.put(chapter);
          const documentId = chapter.id.split(".")[0];
          await this.db.documents.update(documentId, { updatedAt: new Date() });
        },
      );
    const previous = this.chapterWrites.get(chapter.id);
    // A failed write must be reported to its caller, while allowing the next save.
    const write = previous ? previous.then(persist, persist) : persist();
    this.chapterWrites.set(chapter.id, write);
    try {
      await write;
      return chapter.content;
    } finally {
      if (this.chapterWrites.get(chapter.id) === write) {
        this.chapterWrites.delete(chapter.id);
      }
    }
  }

  async waitForChapter(chapterId: string): Promise<void> {
    const draft = this.drafts.get(chapterId);
    draft?.flush();
    await (draft?.saved ?? this.chapterWrites.get(chapterId));
  }

  async waitForDocument(documentId: string): Promise<void> {
    const ids = new Set([...this.drafts.keys(), ...this.chapterWrites.keys()]);
    await Promise.all(Array.from(ids)
      .filter(id => id.startsWith(`${documentId}.`))
      .map(id => this.waitForChapter(id)));
  }

  async getChapter(id: string) {
    return this.chapters.get(id);
  }

  async setDocument(document: HighTexDocument) {
    return this.documents.save(document, true);
  }

  async getDocument(id: string) {
    return this.documents.get(id);
  }

  async getCite(key: string) {
    return this.db.cite.get(key);
  }

  async setCite(cite: CiteRecord) {
    return this.db.cite.put(cite);
  }
  async getCites() {
    return this.db.getCites();
  }
}
