/** Only live rows belong to a category change. Version snapshots keep their original keys. */
export class CategoryChapterPlan {
  readonly removed: HighTexChapter[] = [];
  readonly added: HighTexChapter[] = [];
  readonly moved: HighTexChapter[] = [];
  readonly obsolete: string[] = [];

  constructor(
    documentId: string,
    rows: HighTexChapter[],
    source: readonly string[],
    target: readonly string[],
    sections: readonly string[],
  ) {
    const prefix = documentId + ".";
    const live = new Map<string, HighTexChapter>();
    for (const row of rows) {
      const key = row.id.slice(prefix.length);
      if (row.id.startsWith(prefix) && !key.includes(".")) live.set(key, row);
    }

    // Reserve exact IDs before considering chapter numbers in print order.
    const retained = new Set(sections);
    const transferred = new Set<string>();
    target.forEach((key, index) => {
      if (live.has(key)) return;
      const oldKey = source[index];
      const row = live.get(oldKey);
      const id = prefix + key;
      if (row && !retained.has(oldKey) && !transferred.has(oldKey)) {
        this.moved.push({ ...row, id });
        transferred.add(oldKey);
      } else {
        this.added.push({ id, content: [] });
      }
    });
    for (const [key, row] of live) {
      if (retained.has(key)) continue;
      this.obsolete.push(row.id);
      if (!transferred.has(key)) this.removed.push(row);
    }
  }
}
