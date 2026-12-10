import { Engine } from "../engine";
import { createLegacyDocumentParser } from "../parser";
import { Resolver } from "./resolver";
import { AttachmentBuilder } from "../builder/attachment-builder";
import { HighTexDB } from "@/editor/storage/hightex-db";
import { ImageQueue } from "../queues/image-queue";

export class ParserResolver implements Resolver {
  async resolve(engine: Engine) {
    const root = engine.root;
    if (!root) {
      throw new Error("ParserResolver: root not mounted");
    }
    const parser = createLegacyDocumentParser();
    const ctx = engine.config.parser;
    if (ctx.mode === "single") {
      const chapter = ctx.chapter;
      if (!chapter) return;

      const content = (await chapter.getContent()) as any;
      root.classList.add(chapter.getHtmlClass() || "");
      if (!content) return;
      parser.render(content, root);
      await this.resolveImages(root);
      return;
    }
    if (ctx.mode === "full") {
      const doc = ctx.document;
      if (!doc?.chapters) return;

      const appended: string[] = [];
      const fullContent: any[] = [];
      const chapters = engine.config.category
        ? engine.config.category.format.print.chapters.map((id) => {
          const chapter = doc.chapters.find((entry) => entry.getChapter() === id);
          if (!chapter) throw Error(`Print chapter ${id} is unavailable`);
          return chapter;
        })
        : doc.chapters.filter((chapter) => chapter.query.isNormalChapter());
      for (const chapter of chapters) {
        if (appended.includes(chapter.getId())) {
          continue;
        }
        const content = (await chapter.getContent()) as any;

        fullContent.push(...content);
        appended.push(chapter.getId());
      }

      parser.render(fullContent, root);
      const parent = root.parentElement!;
      const att = await AttachmentBuilder.create(engine);
      if (att) {
        parent?.append(att);
      }
      await this.resolveImages(
        root,
        Array.from(att?.querySelectorAll("img") || []),
      );

      return;
    }
  }

  createWrapper() {
    return document.createElement("section");
  }
  async resolveImages(root: HTMLElement, attsImage: HTMLImageElement[] = []) {
    const imgs = [...Array.from(root.querySelectorAll("img")), ...attsImage];

    for (const img of imgs) {
      if (img.src.startsWith("data:image/")) {
        console.warn("image still using base64");
        continue;
      }
      const n = img.src.split("/");
      const s = n[n.length - 1];

      const blob = await HighTexDB.getInstance().getBlob(s);
      if (blob) {
        const src = URL.createObjectURL(blob);
        ImageQueue.objectUrls.push(src);
        const id = img.src.split("/").pop();
        img.setAttribute("data-img-id", id ?? "");
        img.src = src;
      }
    }
  }
}
