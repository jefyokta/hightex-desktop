import { Document } from "@/editor/document";
import { createLegacyDocumentParser } from "../parser";

export abstract class StaticChapterBuilder {
  protected abstract selector: string;
  protected abstract chapterId: string;

  get target() {
    return { selector: this.selector, chapterId: this.chapterId };
  }

  async build(doc: Document) {
    const parent = document.querySelector<HTMLElement>(this.selector);
    if (parent) await renderStaticChapter(doc, this.chapterId, parent);
  }
}

export async function renderStaticChapter(doc: Document, chapterId: string, parent: HTMLElement) {
  if (doc.category?.min) return;
  const chapter = doc.chapters.find((item) => item.getId() === `${doc.id}.${chapterId}`);
  if (!chapter) return;
  const content = await chapter.getContent();
  const heading = content[0];
  const body = heading?.type === "heading" && heading.attrs?.level === 1 ? content.slice(1) : content;
  const parser = createLegacyDocumentParser();
  parser.render(body as Parameters<typeof parser.render>[0], parent);
}
