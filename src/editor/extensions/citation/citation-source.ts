import type { Chapter } from "../../chapter";

/** One live projection per editor, independent of the number of citation node views. */
export class DocumentCitationSource {
  private stop?: () => void;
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
    this.stop?.();
    this.publish(undefined);

    this.stop = owner.storage.references.watchCitations(
      owner.id,
      (document, profile) =>
        format.printedChapters({ document, profile, print: { inFrame: false } }).flatMap(id => {
          const chapter = owner.chapters.find(item => item.getChapter() === id);
          return chapter ? [chapter.getId()] : [];
        }),
      (id, content) => id === active ? groups : format.citationGroups([content]),
      (ordered, references) => format.resolveCitations(ordered, references),
      {
        next: (value) => this.publish(value),
        error: (error) => {
          console.error("Unable to resolve document citations", error);
          this.publish("error");
        },
      },
    );
  }

  private publish(next: CslCitationPresentation | "error" | undefined) {
    this.current = next;
    this.listeners.forEach((listener) => listener());
  }

  destroy() {
    this.stop?.();
    this.listeners.clear();
  }
}
