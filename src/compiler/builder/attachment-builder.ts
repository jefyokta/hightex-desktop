import { Engine } from "../engine";
import { Counter } from "tjsn-parser";
import { createLegacyDocumentParser } from "../parser";

export class AttachmentBuilder {
  private static createWrapper() {
    const section = document.createElement("section");
    section.classList.add("attachment");

    return section;
  }

  static async create(engine: Engine) {
    const chapter = this.getChapter(engine);
    if (!chapter) return;

    const parser = createLegacyDocumentParser();

    const content = await chapter.getContent();
    const stage = this.createWrapper();
    parser.render(content as any, stage);
    const category = engine.config.category;
    let wrapper = stage;
    if (category) {
      const { root } = category.render(category.format.print.appendix, { content: Array.from(stage.childNodes) });
      wrapper = root;
    } else {
      const h1 = document.createElement("div");
      h1.style.display = "none";
      h1.textContent = "LAMPIRAN";
      h1.style.breakBefore = "never";
      h1.style.height = "0";
      h1.id = "attachment";
      wrapper.insertBefore(h1, wrapper.firstChild);
    }
    const { headings, images, tables } = await chapter.graph.sync();

    const startsOnHeading = content[0]?.type === "heading" && content[0]?.attrs?.level === 1;
    const perAppendix = category?.format.print.appendix.pages?.sequence === "per-appendix";
    wrapper.querySelectorAll("h1").forEach((h, index) => {
      const graph = headings.find((h1) => h.id == h1.id);
      if (!graph) return;
      if (perAppendix && (index > 0 || !startsOnHeading))
        h.style.setProperty("break-before", "always", "important");
      h.setAttribute(
        "data-numbering",
        Counter.getAlpha(Number(graph.numbering)),
      );
    });
    wrapper.querySelectorAll("figure[data-type='imageFigure']").forEach((h) => {
      const graph = images.find((img) => h.id == img.id);
      if (!graph) return;
      const captionNode = h.querySelector("figcaption");
      if (!captionNode) return;
      const nums = graph.numbering.split(".");
      nums[0] = this.getLastH1Numbering(h);

      captionNode.setAttribute("data-numbering", nums.join("."));
    });
    wrapper.querySelectorAll("figure[data-type='figureTable']").forEach((h) => {
      const graph = tables.find((tab) => h.id == tab.id);
      if (!graph) return;
      const captionNode = h.querySelector("figcaption");
      if (!captionNode) return;
      const nums = graph.numbering.split(".");
      nums[0] = this.getLastH1Numbering(h);

      captionNode.setAttribute("data-numbering", nums.join("."));
    });
    wrapper.querySelectorAll("figure").forEach((f) => f.removeAttribute("id"));

    return wrapper;
  }

  static getChapter(engine: Engine) {
    if (engine.config.parser.mode == "single") {
      const tmp = engine.config.parser.chapter;
      if (tmp.getChapter().toLowerCase() !== "attachment") {
        return undefined;
      }
      return tmp;
    }
    if (engine.parser.mode == "full") {
      const doc = engine.parser.document;
      const id = engine.config.category?.format.print.appendix.content ?? "attachment";
      return doc.chapters.find((chapter) => chapter.getChapter() === id);
    }

    return undefined;
  }
  static findPreviousH1(el: Element) {
    let current: Element | null = el;

    while (current) {
      let prev = current.previousElementSibling;

      while (prev) {
        if (prev.matches("h1")) {
          return prev;
        }

        const nested = prev.querySelector("h1:last-of-type");
        if (nested) {
          return nested;
        }

        prev = prev.previousElementSibling;
      }

      current = current.parentElement;
    }

    return null;
  }

  static getLastH1Numbering(el: Element) {
    return this.findPreviousH1(el)?.getAttribute("data-numbering") || "";
  }
}
