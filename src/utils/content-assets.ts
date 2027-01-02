import { isManualCitation } from "@/utils/citation-keys";
import type { JSONContent } from "@tiptap/core";

export const contentAssets = (chapters: HighTexChapter[]) => {
  const images = new Set<string>();
  const references = new Set<string>();
  const anchors = new Set<string>();
  const visit = (node: JSONContent) => {
    if (typeof node.attrs?.id === "string" && node.attrs.id)
      anchors.add(node.attrs.id);
    if (node.type === "image" && typeof node.attrs?.src === "string")
      images.add(node.attrs.src);
    if (node.type === "cite" && !isManualCitation(node.attrs?.manual) && typeof node.attrs?.cite === "string")
      node.attrs.cite
        .split("|")
        .filter(Boolean)
        .forEach((key) => references.add(key));
    node.content?.forEach(visit);
  };
  chapters.forEach((chapter) => chapter.content.forEach(visit));
  return { images, references, anchors };
};

interface ChapterAssets {
  signature: string;
  revision: number;
  images: Set<string>;
  references: Set<string>;
}

/** Per layout observer. Dexie returns new objects on every query, so compare
 * the actual chapter contents before reusing their image and citation index. */
export class LayoutChapterIndex {
  private previous = new Map<string, ChapterAssets>();
  private revision = 0;

  read(chapters: HighTexChapter[], active: string) {
    const images = new Set<string>();
    const references = new Set<string>();
    const next = new Map<string, ChapterAssets>();
    const sources = chapters.map(chapter => {
      if (chapter.id === active) {
        const assets = contentAssets([chapter]);
        assets.images.forEach(id => images.add(id));
        assets.references.forEach(key => references.add(key));
        return chapter;
      }
      const signature = JSON.stringify(chapter);
      let entry = this.previous.get(chapter.id);
      if (entry?.signature !== signature) {
        const assets = contentAssets([chapter]);
        entry = { signature, revision: ++this.revision, images: assets.images, references: assets.references };
      }
      next.set(chapter.id, entry);
      entry.images.forEach(id => images.add(id));
      entry.references.forEach(key => references.add(key));
      return { id: chapter.id, revision: entry.revision };
    });
    this.previous = next;
    return { chapters: sources, images, references };
  }
}
