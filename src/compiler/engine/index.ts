import { useIPC } from "@/hooks/use-ipc";
import * as Paged from "pagedjs";
import { HighTexDB } from "@/editor/storage/hightex-db";
import { EnginePipeline } from "./engine-pipeline";
import { Document } from "@/editor/document";
import { Chapter } from "@/editor/chapter";
import { Interactable } from "../resolver/interactable-resolver";
import { FrameManager } from "@/frame/manager";
import { TocBuilder } from "../builder/toc-builder";
import { PageNumberResolver } from "../resolver/page-number-resolver";
import { TOFBuilder } from "../builder/tof-builder";
import ChapterListener from "../handlers/chapter-listener";
import { ImageQueue } from "../queues/image-queue";
import { CompilerError } from "@/exception/compiler-error";
import { LayoutError } from "@/exception/layout-error";
import { waitForPrintImages } from "../print-resources";
import { printChannel } from "@/utils/print-request";

type EngineMode = "single" | "full";

export type ParserContext<T extends EngineMode = EngineMode> =
  T extends "single"
    ? {
        mode: "single";
        chapter: Chapter;
      }
    : {
        mode: "full";
        document: Document;
      };

export type EngineConfig = {
  parser: ParserContext;
  paged?: {
    content?: HTMLElement;
    renderTo?: HTMLElement;
  };
  profile?: DocumentProfile;
  category?: import("@/document-engine/category").CategoryTemplates;
  categorySlots?: ReadonlyMap<string, HTMLElement>;
  categoryFrontNodes?: ReadonlyMap<string, HTMLElement>;
  waterMark?: boolean;
  reviewing?: boolean;
};

export class Engine {
  private finishCallback: (engine: Engine) => Promisable<unknown> = () => {};

  public root!: HTMLElement;
  // private isInteractive = false;

  public readonly db = HighTexDB.getInstance();

  public config!: EngineConfig;

  private pipeline: EnginePipeline;
  public error: Error | null = null;
  private destroyed = false;

  private cleanup: () => void;

  constructor() {
    this.cleanup = this.interceptError();
    this.pipeline = new EnginePipeline(this);
  }

  static getInstance() {
    return new Engine();
  }

  withParser(parser: ParserContext) {
    this.config = {
      ...this.config,
      parser,
    };

    return this;
  }

  withConfig(config: Partial<EngineConfig>) {
    this.config = {
      ...this.config,
      ...config,
    } as EngineConfig;

    return this;
  }
  /**
   *
   * @deprecated
   */
  //@ts-ignore
  interactable(value = true) {
    return this;
  }

  mount(root: HTMLElement) {
    this.root = root;
    return this;
  }

  whenPagesCreated(callback: (engine: Engine) => any) {
    this.finishCallback = callback;
    return this;
  }

  get parser() {
    if (!this.config?.parser) {
      throw new Error("Parser context not initialized");
    }

    return this.config.parser;
  }

  async run() {
    if (!this.root) {
      throw new CompilerError("Engine root not mounted");
    }

    if (!this.config?.parser) {
      throw new CompilerError("Parser config not initialized");
    }

    this.error = null;
    try {
      await this.pipeline.run();
    } catch (error) {
      this.cleanup();
      throw error;
    }

    return this;
  }

  private interceptError() {
    const originalError = console.error;
    const interceptedError: typeof console.error = (...args) => {
      const [msg, node] = args;

      if (typeof msg === "string" && msg.includes("Layout repeated")) {
        console.log(" Paged.js overflow detected!", {
          message: msg,
          node,
        });
        if (this.isInFrame()) {
          FrameManager.sendMessage("layout:error", { node: undefined });
        } else {
          this.error = new LayoutError();
        }
      }

      originalError(...args);
    };
    console.error = interceptedError;

    return () => {
      if (console.error === interceptedError) console.error = originalError;
    };
  }

  private async assignWatermark() {
    const pages = Array.from(
      document.querySelectorAll<HTMLDivElement>(".pagedjs_pagebox"),
    );

    const images = pages.map((page) => {
      page.style.position = "relative";

      const img = document.createElement("img");
      img.src = "/wm-uin.jpg";

      img.style.position = "absolute";
      img.style.inset = "0";
      img.style.width = "100%";
      img.style.height = "100%";
      img.style.objectFit = "cover";
      img.style.pointerEvents = "none";
      img.style.userSelect = "none";
      img.style.zIndex = "0";
      img.draggable = false;

      page.prepend(img);

      return img;
    });

    await Promise.all(
      images.map((img) => {
        if (img.complete && img.naturalWidth > 0) {
          return Promise.resolve();
        }

        return new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () =>
            reject(new Error("Watermark image failed to load"));
        });
      }),
    );

    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  }

  async createPaged() {
    this.error = null;
    let shadowHost: HTMLElement | null = null;
    try {
      this.assertActive();
      if (!this.root) throw new Error("Engine root not mounted");

      const content = this.config.paged?.content;
      const renderTo = this.config.paged?.renderTo;
      if (!content || !renderTo) return;

      shadowHost = document.createElement("div");
      shadowHost.classList.add("no-print");
      shadowHost.style.cssText = "position:absolute;left:-99999px;top:0;";
      document.body.appendChild(shadowHost);

      const wrapper = document.createElement("div");
      wrapper.innerHTML = content.innerHTML;
      const fragment = document.createDocumentFragment();
      fragment.append(wrapper);

      await waitForPrintImages(content);
      await document.fonts.ready;
      this.assertActive();

      const chunker = await new Paged.Previewer({ auto: false })
        .preview(fragment, undefined, renderTo)
        .then(async (c) => {
          this.assertActive();
          new PageNumberResolver().resolve(this.config.category?.format.print.appendix.pages);
          this.root.remove();
          if (this.parser.mode == "full") {
            TOFBuilder.assignPageNumbers();
            await TocBuilder.assignPageNumbers();
          }
          // The hidden copy of a printed ID can win Chromium's fragment lookup.
          const format = this.config.category?.format;
          if (format?.usesCslCitations || format?.print.frontMatterOrder) {
            const printedIds = new Set(Array.from(renderTo.querySelectorAll("[id]"), (node) => node.id));
            const selector = format.print.frontMatterOrder ? "[id]" : "[data-hxc-reference-entry][id]";
            for (const node of content.querySelectorAll(selector))
              if (printedIds.has(node.id)) node.removeAttribute("id");
          }
          return c;
        });

      if (this.isInFrame()) await new Interactable().resolve(this);

      this.cleanup();

      if (this.error) {
        throw this.error;
      }
      if (this.config.waterMark) {
        await this.assignWatermark();
      }

      await this.finishCallback(this);
      await waitForPrintImages(renderTo);
      await document.fonts.ready;
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
      this.assertActive();

      document.dispatchEvent(
        new CustomEvent("page:rendered", { detail: { engine: this } }),
      );

      FrameManager.sendMessage("page:rendered", { totalPages: chunker.total });

      this.dispathToMainProcess();

      for (const obj of ImageQueue.objectUrls.splice(0)) {
        URL.revokeObjectURL(obj);
      }

      return chunker;
    } finally {
      this.cleanup();
      shadowHost?.remove();
    }
  }

  destroy() {
    this.destroyed = true;
    this.cleanup();
    this.finishCallback = () => {};
  }
  assertActive() {
    if (this.destroyed) throw new Error("Print rendering canceled");
  }
  isInFrame() {
    return window.parent && window.parent !== window;
  }

  private dispathToMainProcess() {
    if (this.parser.mode == "single" || this.isInFrame()) {
      return;
    }

    const stack = ChapterListener.instance.stack;
    const payload: ExportPayload = {
      chapters: stack,
      title: this.parser.document.getDocument().title,
      author: this.config.profile?.name,
      hasWm: this.config.waterMark,
      keywords: this.parser.document
        .getDocument()
        .keywords.indonesian.map((k) => k.replace("_", "")),
      detail: ChapterListener.instance.detail,
    };

    (window as any).__hightexExportPayload = payload;

    try {
      useIPC("ipcRenderer").ipcRenderer.send(
        printChannel("payload", this.parser.document.id),
        payload,
      );
    } catch (error) {
      console.error("Unable to send export payload to main process", error);
    }
  }
}
