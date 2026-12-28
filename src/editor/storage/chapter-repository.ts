import type { HighTexDB } from "./hightex-db";

export class ChapterRepository {
  constructor(private readonly db: HighTexDB) {}

  async get(id: string) {
    return this.db.chapters.get(id);
  }

  async ensure(id: string) {
    return this.db.transaction("rw", this.db.chapters, async () => {
      // Concurrent loads must never replace an existing chapter with an empty one.
      if (!(await this.get(id))) await this.db.chapters.add({ id, content: [] });
      return id;
    });
  }

  async list(documentId: string, version: string | null) {
    const rows = await this.db.chapters.where("id").startsWith(`${documentId}.`).toArray();
    return rows.filter(({ id }) => {
      const [owner, , revision] = id.split(".");
      return owner === documentId && (!version || revision === version);
    });
  }

  async graph(id: string) {
    return (await this.db.chapterGraphs.get(id))?.data;
  }

  async saveGraph(id: string, data: ChapterGraphData) {
    await this.db.chapterGraphs.put({ id, data });
  }

  async readExisting(ids: string[]) {
    return (await this.db.chapters.bulkGet(ids)).filter(row => row !== undefined);
  }

  /** Return repaired content only after the entire write has committed. */
  async repairIdentities(
    documentId: string,
    ids: string[],
    normalize: (rows: readonly HighTexChapter[]) => HighTexChapter[],
  ) {
    const db = this.db;
    return db.transaction("rw", db.documents, db.chapters, async () => {
      const stored = await this.readExisting(ids);
      const chapters = normalize(stored);
      const changed = chapters.filter((chapter, index) =>
        JSON.stringify(chapter.content) !== JSON.stringify(stored[index].content),
      );
      if (changed.length) {
        await db.chapters.bulkPut(changed);
        await db.documents.update(documentId, { updatedAt: new Date() });
      }
      return { chapters, repaired: changed.length };
    });
  }
}
