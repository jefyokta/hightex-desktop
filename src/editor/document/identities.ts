import { HighTexDB } from "../storage/hightex-db";
import {
  identityNodes,
  type IdentityEnabledNodeTypes,
} from "../extensions/uuid/identity";
import { normalizeDocumentIdentities } from "./normalize-identities";

/** Document-local reservations; database maintenance runs only before editing starts. */
export class DocumentIdentities {
  private readonly chapters = new Map<string, Set<string>>();
  private readonly counts = new Map<string, number>();
  private identityEnabledTypes?: IdentityEnabledNodeTypes;

  constructor(private readonly db = HighTexDB.getInstance()) {}

  remember(chapterId: string, ids: Iterable<string>) {
    const previous = this.chapters.get(chapterId) ?? new Set<string>();
    const next = new Set(ids);
    for (const id of previous)
      if (!next.has(id)) {
        const count = this.counts.get(id)! - 1;
        if (count) this.counts.set(id, count);
        else this.counts.delete(id);
      }
    for (const id of next)
      if (!previous.has(id))
        this.counts.set(id, (this.counts.get(id) ?? 0) + 1);
    this.chapters.set(chapterId, next);
  }

  reserved(chapterId: string) {
    return {
      has: (id: string) =>
        (this.counts.get(id) ?? 0) >
        (this.chapters.get(chapterId)?.has(id) ? 1 : 0),
    };
  }

  async load(chapterIds: string[]) {
    this.adopt(
      (await this.db.chapters.bulkGet(chapterIds)).filter(
        (chapter) => chapter !== undefined,
      ),
    );
  }

  /** Reserve newly available chapters without discarding reservations from live buffers. */
  async include(chapterIds: string[]) {
    const stored = await this.db.chapters.bulkGet(chapterIds);
    for (const chapter of stored) {
      if (!chapter || this.chapters.has(chapter.id)) continue;
      this.remember(
        chapter.id,
        Array.from(
          identityNodes(
            chapter.content,
            this.identityEnabledTypes?.get(chapter.id),
          ),
          (node) => node.attrs?.id,
        ).filter((id): id is string => typeof id === "string" && Boolean(id)),
      );
    }
  }

  async prepare(
    documentId: string,
    chapterIds: string[],
    identityEnabledTypes: IdentityEnabledNodeTypes,
  ) {
    const result = await this.db.transaction(
      "rw",
      this.db.documents,
      this.db.chapters,
      async () => {
        const stored = (await this.db.chapters.bulkGet(chapterIds)).filter(
          (chapter) => chapter !== undefined,
        );
        const chapters = normalizeDocumentIdentities(
          stored,
          undefined,
          identityEnabledTypes,
        );
        const changed = chapters.filter(
          (chapter, index) =>
            JSON.stringify(chapter.content) !==
            JSON.stringify(stored[index].content),
        );
        if (changed.length) {
          await this.db.chapters.bulkPut(changed);
          await this.db.documents.update(documentId, { updatedAt: new Date() });
        }
        return { chapters, repaired: changed.length };
      },
    );
    this.identityEnabledTypes = identityEnabledTypes;
    this.adopt(result.chapters, identityEnabledTypes);
    return result.repaired;
  }

  private adopt(
    chapters: HighTexChapter[],
    identityEnabledTypes = this.identityEnabledTypes,
  ) {
    this.chapters.clear();
    this.counts.clear();
    for (const chapter of chapters)
      this.remember(
        chapter.id,
        Array.from(
          identityNodes(
            chapter.content,
            identityEnabledTypes?.get(chapter.id),
          ),
          (node) => node.attrs?.id,
        ).filter((id): id is string => typeof id === "string" && Boolean(id)),
      );
  }
}
