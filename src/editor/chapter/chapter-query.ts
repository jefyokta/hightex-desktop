import { editorCatalog } from "@/workspaces/editor/catalog";
import { JSONContent } from "@tiptap/core";
import { HighTexDB } from "../storage/hightex-db";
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
    return await HighTexDB.getInstance().chapters.get(this.chapter.getId());
  }

  async create() {
    const db = HighTexDB.getInstance();
    const id = this.chapter.getId();
    return db.transaction("rw", db.chapters, async () => {
      // Another document load may already have created or saved this chapter.
      if (!(await db.chapters.get(id)))
        await db.chapters.add({ id, content: [] });
      return id;
    });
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
    return await HighTexDB.getInstance().documents.get(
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
    const exists = await HighTexDB.getInstance().chapters.get(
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
    const db = HighTexDB.getInstance();

    const documentId = this.chapter.getDocumentId();

    const version = this.chapter.getVersion();

    const chapters = await db.chapters
      .where("id")
      .startsWith(`${documentId}.`)
      .toArray();

    return chapters.filter((c) => {
      const [doc, , ver] = c.id.split(".");

      if (doc !== documentId) {
        return false;
      }

      if (version && ver !== version) {
        return false;
      }

      return true;
    });
  }
  url() {
    return `/document/${this.chapter.getId().replace(".", "/")}`;
  }
}
