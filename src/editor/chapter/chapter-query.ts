import { editorCatalog } from "@/workspaces/editor/catalog";
import { JSONContent } from "@tiptap/core";
import { Chapter } from "./chapter";

export class ChapterQuery {
  constructor(private chapter: Chapter) {}

  private staticChapterMap: Record<string, string> = {
    "abstract-en": "ABSTRACT",
    abstract: "ABSTRAK",
    foreword: "KATA PENGANTAR",
    presentation: "LEMBAR PERSEMBAHAN",
  };

  private get categorySection() {
    return this.chapter.document.getCustomCategoryFormat()
      ?.navigation.find(({ id }) => id === this.chapter.getChapter());
  }
  async isCreated() {
    return await this.chapter.document.storage.chapters.get(this.chapter.getId());
  }

  async create() {
    return this.chapter.document.storage.chapters.ensure(this.chapter.getId());
  }

  isStaticChapter() {
    const section = this.categorySection;
    return section ? section.editor === "front-matter" : this.chapter.getChapter() in this.staticChapterMap;
  }
  isAttachmentChapter() {
    const section = this.categorySection;
    return section ? section.editor === "appendix" : this.chapter.getChapter() === "attachment";
  }

  async getDocument() {
    return await this.chapter.document.storage.documents.get(
      this.chapter.getDocumentId(),
    );
  }
  isNormalChapter() {
    return (
      !this.isStaticChapter() &&
      !this.isAttachmentChapter() &&
      !this.chapter.frozen
    );
  }

  async getContent(): Promise<JSONContent[]> {
    const exists = await this.chapter.document.storage.chapters.get(
      this.chapter.getId(),
    );
    return this.chapter.sourceContent(exists?.content);
  }

  async getChapterTitle() {
    const chapter = this.chapter.getChapter();
    if (this.chapter.frozen) return this.chapter.title;
    const section = this.categorySection;
    if (section) return section.title;
    if (this.isAttachmentChapter()) {
      return "Lampiran".toUpperCase();
    }

    if (this.isStaticChapter()) {
      return this.staticChapterMap[chapter];
    }

    const doc = await this.getDocument();
    if (!doc) return;
    const category = this.chapter.document.category ??
      (await editorCatalog.list()).find((item) => String(item.id) === doc.category);

    if (!category) return;

    const chapterNumber = Number(chapter);

    if (Number.isNaN(chapterNumber)) {
      return;
    }

    return category.chapters?.find((c) => {
      return Number(c.chapter) === chapterNumber;
    })?.title;
  }

  async getSiblingChapters() {
    return this.chapter.document.storage.chapters.list(
      this.chapter.getDocumentId(),
      this.chapter.getVersion(),
    );
  }
  url() {
    return `/document/${this.chapter.getId().replace(".", "/")}`;
  }
}
