import { liveQuery, type Subscription } from "dexie";
import type { Chapter } from "../../chapter";
import { HighTexDB } from "../../storage/hightex-db";
import { getWorkspaceAuthorProfile, resolveDocumentProfile } from "@/utils/document-profile";

/** One live projection per editor, independent of the number of citation node views. */
export class DocumentCitationSource {
  private subscription?: Subscription;
  private signature?: string;
  private current?: CslCitationPresentation | "error";
  private readonly listeners = new Set<() => void>();

  constructor(private readonly chapter: Chapter) {}

  get mode() {
    return this.chapter.document.categoryFormat?.citation.mode;
  }

  get = () => this.current;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  update(buffer: HighTexChapter["content"]) {
    const owner = this.chapter.document;
    const format = owner.categoryFormat;
    if (!format?.usesCslCitations) return;
    const active = this.chapter.getId();
    const groups = format.citationGroups([buffer]);
    const signature = JSON.stringify([format.identity.digest, groups]);
    if (signature === this.signature) return;
    this.signature = signature;
    this.subscription?.unsubscribe();
    this.publish(undefined);

    const db = HighTexDB.getInstance();
    this.subscription = liveQuery(async () => {
      const workspace = await getWorkspaceAuthorProfile();
      return db.transaction("r", [db.documents, db.chapters, db.cite], async () => {
        const data = await db.documents.get(owner.id);
        if (!data) throw Error("Document not found");
        const order = format.printedChapters({
          document: data,
          profile: resolveDocumentProfile(data, workspace),
          print: { inFrame: false },
        });
        const chapters = order.flatMap((id) => {
          const chapter = owner.chapters.find((item) => item.getChapter() === id);
          return chapter ? [chapter.getId()] : [];
        });
        const records = await db.chapters.bulkGet(chapters);
        const ordered = chapters.flatMap((id, index) => id === active ? groups : format.citationGroups([records[index]?.content ?? []]));
        const refs = await db.cite.bulkGet([...new Set(ordered.flatMap(({ keys }) => keys))]);
        return format.resolveCitations(ordered, new Map(refs.flatMap((entry) => entry ? [[entry.key, entry.bib] as const] : [])));
      });
    }).subscribe({
      next: (value) => this.publish(value),
      error: (error) => {
        console.error("Unable to resolve document citations", error);
        this.publish("error");
      },
    });
  }

  private publish(next: CslCitationPresentation | "error" | undefined) {
    this.current = next;
    this.listeners.forEach((listener) => listener());
  }

  destroy() {
    this.subscription?.unsubscribe();
    this.listeners.clear();
  }
}
