type PositionStorage = Pick<Storage, "getItem" | "setItem">;
const validChapter = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length > 0 &&
  value.length <= 512 &&
  !/[\u0000-\u001f]/.test(value);

/** Workspace-origin preference, outside authored source, archives and edit history. */
export class ChapterReadingPosition {
  constructor(private readonly storage: () => PositionStorage) {}

  private key(documentId: string) {
    return `hightex:reading:v1:${JSON.stringify(documentId)}`;
  }

  read(documentId: string): string | undefined {
    try {
      const raw = this.storage().getItem(this.key(documentId));
      if (!raw) return;
      const value: unknown = JSON.parse(raw);
      if (
        value &&
        typeof value === "object" &&
        "version" in value &&
        value.version === 1 &&
        "chapter" in value &&
        validChapter(value.chapter)
      )
        return value.chapter;
    } catch {
      /* Optional navigation preferences must not block opening a document. */
    }
  }

  remember(
    documentId: string,
    chapter: string,
    snapshotVersion?: string | null,
  ): boolean {
    if (snapshotVersion != null || !validChapter(chapter)) return false;
    try {
      this.storage().setItem(
        this.key(documentId),
        JSON.stringify({ version: 1, chapter }),
      );
      return true;
    } catch {
      return false;
    }
  }
}

export const chapterReadingPosition = new ChapterReadingPosition(
  () => window.localStorage,
);
