import { JSONContent } from "@tiptap/core";

import { ChapterExtensions } from "./chapter-extensions";
import { ChapterGraph } from "./chapter-graph";
import { ChapterQuery } from "./chapter-query";
import { editorNotifications } from "@/editor/notifications";
import { Document } from "../document";
import { activeDocument } from "../active-document";
import {
  AbstractDecoratorEN,
  AbstractDecoratorID,
} from "@/components/editor/decorator/abstract";
import { createElement } from "react";

export class Chapter {
  static get instance() {
    return activeDocument.getState().chapter ?? undefined;
  }

  static set instance(chapter: Chapter | undefined) {
    activeDocument.select(chapter ? chapter.document : Document.instance, chapter);
  }

  /**
   * if true, chapter wont use editor
   */
  public frozen: boolean = false;

  public title = "";

  private chapterId: string;

  readonly extensions = new ChapterExtensions(this);

  public graph = new ChapterGraph(this);

  readonly query = new ChapterQuery(this);

  readonly document: Document;

  static readonly frozenChapter = ["cv", "abbrevation"];

  readonly hasDecorator = ["abstract", "abstract-en"];

  constructor(chapterId: string, isolate?: boolean);
  constructor(option: ChapterOptions);
  constructor(chapter: string | number, documentId: string, version?: string);

  constructor(...args: any[]) {
    const { chapterId, document, isolated, frozen } = this.resolve(args);

    this.chapterId = chapterId;
    this.document = document;
    this.frozen = !!frozen;

    const shouldRegister = isolated !== true;

    if (shouldRegister) {
      Chapter.setInstance(this);
    }
  }
  private resolve(args: any[]): {
    chapterId: string;
    document: Document;
    isolated?: boolean;
    frozen?: boolean;
  } {
    if (args.length === 1 && typeof args[0] === "object") {
      const { chapter, documentId, document, version, isolated, frozen } =
        args[0] as ChapterOptions;

      const chapterName = String(chapter);

      return {
        chapterId: version
          ? `${documentId}.${chapterName}.${version}`
          : `${documentId}.${chapterName}`,
        document:
          document ??
          (Document.instance && Document.instance.id === documentId
            ? Document.instance
            : new Document(documentId, version)),
        isolated,
        frozen,
      };
    }

    if (args.length === 1 && typeof args[0] === "string") {
      const chapterId = args[0];
      const [docId, , version] = chapterId.split(".");

      return {
        chapterId,
        document:
          Document.instance && Document.instance.id === docId
            ? Document.instance
            : new Document(docId, version),
      };
    }

    const [chapter, documentId, version] = args;

    const chapterName = String(chapter);

    return {
      chapterId: version
        ? `${documentId}.${chapterName}.${version}`
        : `${documentId}.${chapterName}`,
      document:
        Document.instance && Document.instance.id === documentId
          ? Document.instance
          : new Document(documentId, version),
    };
  }
  getId() {
    return this.chapterId;
  }

  getDocumentId() {
    return this.chapterId.split(".")[0];
  }

  getChapter() {
    return this.chapterId.split(".")[1];
  }
  get siblings() {
    return this.document.chapters.filter((c) => c.getId() !== this.getId());
  }

  getVersion() {
    return this.chapterId.split(".")[2] || null;
  }

  async getContent() {
    return await this.query.getContent();
  }
  private filterContent(content: JSONContent[]): JSONContent[] {
    let result = [...content];

    const firstNode = result[0];
    const isFirstNodeH1 =
      firstNode?.type === "heading" && firstNode?.attrs?.level === 1;

    if (!isFirstNodeH1) {
      result.unshift({
        type: "heading",
        attrs: { level: 1 },
        content: [{ type: "text", text: this.title }],
      });
    }

    return result.map((node, index) => {
      if (index > 0 && node.type === "heading" && node.attrs?.level === 1) {
        return {
          ...node,
          attrs: { ...node.attrs, level: 2 },
        };
      }
      return node;
    });
  }

  async setContent(content: JSONContent[] | JSONContent) {
    const c = Array.isArray(content) ? content : content?.content || [];
    const cleanContent = this.query.isAttachmentChapter()
      ? c
      : this.filterContent(c);

    await this.persistContent(cleanContent);
  }

  /** Undo may return to a source whose heading/trailing block was only generated. */
  async restoreContent(content: JSONContent[]) {
    await this.persistContent(content);
  }

  async acceptReview(prepare: () => Promise<JSONContent[]>) {
    await this.persistContent([], async () => {
      const nodes = await prepare();
      return this.query.isAttachmentChapter() ? nodes : this.filterContent(nodes);
    });
  }

  private async persistContent(cleanContent: JSONContent[], prepare?: () => Promise<JSONContent[]>) {
    const saved = await this.document.storage.setChapter({
      id: this.chapterId,
      content: cleanContent,
    }, prepare);

    this.graph.extract(saved);

    editorNotifications.dispatch("chapter:update", {
      chapterId: this.chapterId,
      chapter: this,
    });
  }

  async warm({ persistGraph = false }: { persistGraph?: boolean } = {}) {
    this.title = (await this.query.getChapterTitle()) || "";

    await this.graph.warm({ persist: persistGraph });

    return this;
  }
  getNumber() {
    const num = Number(this.getChapter());
    if (Number.isNaN(num)) {
      return;
    }
    return num - 1;
  }
  getHtmlClass() {
    if (this.query.isAttachmentChapter()) {
      return "attachment-chapter";
    }
    if (this.query.isStaticChapter()) {
      if (
        this.getChapter() == "abstract-en" ||
        this.getChapter() == "abstract" ||
        this.getChapter() == "abstract-id"
      ) {
        return `static-chapter abstract ${this.getChapter()}`;
      }
      return "static-chapter";
    }
    return "ch";
  }

  setTitle(title: string) {
    this.title = title;

    return this;
  }
  static setInstance(chapter: Chapter) {
    activeDocument.select(chapter.document, chapter);
    editorNotifications.dispatch("chapter:created", { chapter });
  }

  createHeading() {
    return {
      type: "heading",
      attrs: {
        level: 1,
      },
      content: [
        {
          type: "text",
          text: this.title,
        },
      ],
    };
  }

  /** The same heading fallback for stored drafts and immutable render inputs. */
  sourceContent(content: JSONContent[] = []): JSONContent[] {
    if (this.query.isAttachmentChapter()) return content;
    const first = content[0];
    if (first?.type !== "heading" || first.attrs?.level !== 1)
      return [this.createHeading(), ...content];
    if (!this.query.isNormalChapter() || !this.title) return content;
    return [{ ...first, content: this.createHeading().content }, ...content.slice(1)];
  }

  getDecorator() {
    const chapterName = this.getChapter();
    if (this.hasDecorator.includes(chapterName)) {
      if (chapterName == "abstract") {
        return createElement(AbstractDecoratorID, {
          documentId: this.getDocumentId(),
        });
      }
      return createElement(AbstractDecoratorEN, {
        documentId: this.getDocumentId(),
      });
    }

    return null;
  }
}
