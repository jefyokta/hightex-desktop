import type { DocumentSection, EditorSection } from "@/types/document-engine";
import type { DocumentRenderModel } from "@/types/document-snapshot";
import { renderToStaticMarkup } from "react-dom/server";
import { Document } from "@/editor/document";
import { PrintableContextProvider } from "@/hooks/use-printable";
import { StaticPages } from "@/compiler/static-pages";
import { AbstractENBuilder } from "@/compiler/builder/abstract-en-builder";
import { AbstractIDBuilder } from "@/compiler/builder/abstract-id-builder";
import { ForewordBuilder } from "@/compiler/builder/foreword-builder";
import { PresentationBuilder } from "@/compiler/builder/presentation-builder";
import { ProfileCVPage } from "@/components/profile-cv-page";
import { AbbreviationRow } from "@/components/editor/non-tiptap-editor/abbreviation-row";
import { resolveDocumentProfile } from "@/utils/document-profile";
import { bibliographyContent, cslBibliographyRows } from "@/compiler/builder/bibliography-content";
import { sanitizeCvHtml } from "@/utils/sanitize-cv-html";
import { contentAssets } from "@/utils/content-assets";
import { sortAliases } from "@/utils/sort-aliases";
import { aliasKey } from "@/utils/alias-key";
import type { ChapterRenderIssue } from "@/types/chapter-content";
import type { CategoryTemplates } from "@/document-engine/category";
import { hxcAppendixComposition, hxcFrontMatter } from "./hxc-front-matter";
import {
  chapterCompositionDefinition,
  editorCompositionDefinition,
  hasChapterComposition,
} from "./editor-composition";

/** Assemble current category content through its existing template/schema owners. */
export class DocumentSections {
  readonly sections: DocumentSection[] = [];
  readonly model: DocumentRenderModel;
  private readonly urls: string[] = [];
  readonly context: Document;

  constructor(input: {
    document: HighTexDocument;
    category: Category;
    model: DocumentRenderModel;
    appendixPages?: AppendixPagePolicy;
    presentation?: CategoryTemplates;
    version?: string;
  }) {
    this.context = Document.fromSnapshot(
      input.document,
      input.category,
      input.version,
      input.presentation?.format,
    );
    const selected = input.model.chapters;
    this.model = input.model;
    const content = new Map(selected.map((item) => [item.id, item.content]));
    const profile = resolveDocumentProfile(input.document);
    const abbreviations = sortAliases(
      this.model.aliases.map((item) => ({
        ...item,
        key: aliasKey(item.key, this.model.document.id),
      })),
    );
    if (input.presentation) {
      this.sections.push(...hxcFrontMatter(input.presentation, this.context, content, abbreviations));
    } else {
      const FrontPages = StaticPages.create(input.category.variant ?? "thesis");
      const root = document.createElement("div");
      root.innerHTML = renderToStaticMarkup(
        <PrintableContextProvider
          value={{
            document: this.context,
            profile,
            ready: true,
            pageMode: "full",
            inFrame: false,
          }}
        >
          <FrontPages />
        </PrintableContextProvider>,
      );
      const targets = [
        new AbstractENBuilder(),
        new AbstractIDBuilder(),
        new ForewordBuilder(),
        new PresentationBuilder(),
      ].map((builder) => builder.target);
      const represented = new Set<string>();
      const addEditor = (
        id: string,
        composition?: EditorSection["composition"],
      ) => {
        const chapter = this.context.chapters.find(
          (item) => item.getChapter() === id,
        );
        if (!chapter) throw Error(`Missing category chapter: ${id}`);
        represented.add(id);
        this.sections.push({
          id,
          title: chapter.title,
          chapter: id,
          kind: "editor",
          nodes: chapter.sourceContent(content.get(id)),
          className: chapter.getHtmlClass(),
          numbering: "roman",
          // sourceContent supplies an editable H1 even when storage has no heading.
          composition:
            composition ??
            (hasChapterComposition(id)
              ? chapterCompositionDefinition(
                  input.document,
                  input.category,
                  id,
                  true,
                )
              : undefined),
        });
      };
      Array.from(root.children).forEach((template, index) => {
        const target = targets.find((item) =>
          template.querySelector(item.selector),
        );
        const id =
          target?.chapterId ??
          (template.id ||
            template.querySelector("h1[id]")?.id ||
            `front-${index}`);
        const firstHeading =
          template.querySelector("h1[id]") ?? template.querySelector("h1");
        const title = firstHeading?.textContent?.trim() ?? "";
        if (firstHeading && !firstHeading.id) firstHeading.id = id;
        if (target) {
          if (hasChapterComposition(target.chapterId)) {
            // sourceContent owns the heading fallback; its H1 occupies this slot.
            addEditor(
              target.chapterId,
              editorCompositionDefinition(
                template as HTMLElement,
                target.selector,
                true,
              ),
            );
          } else addEditor(target.chapterId);
          return;
        }

        this.sections.push({
          id,
          title,
          kind: "template",
          html: template.outerHTML,
          numbering: id === "cover" ? "none" : "roman",
        });
      });
      // Include editable sections even when a variant has no dedicated template.
      for (const chapter of this.context.chapters.filter(
        (item) =>
          item.query.isStaticChapter() && !represented.has(item.getChapter()),
      )) {
        addEditor(chapter.getChapter());
      }
      for (const [id, title] of [
        ["toc", "DAFTAR ISI"],
        ["tot", "DAFTAR TABEL"],
        ["tof", "DAFTAR GAMBAR"],
      ])
        this.sections.push({
          id,
          title,
          kind: "template",
          numbering: "roman",
          index: id as "toc" | "tot" | "tof",
          html: `<h1 id="${id}" class="chapter">${title}</h1>`,
        });
      this.sections.push({
        id: "abbrevation",
        title: "DAFTAR SINGKATAN",
        kind: "template",
        numbering: "roman",
        html: '<h1 id="toa" class="chapter">DAFTAR SINGKATAN</h1>' + abbreviations
          .map((item) => renderToStaticMarkup(<AbbreviationRow item={item} standalone />))
          .join(""),
      });
    }
    const body = input.presentation?.format.print.chapters;
    const chapters = body
      ? body.map((id) => this.context.chapters.find((chapter) => chapter.getChapter() === id)!)
      : this.context.chapters.filter((item) => item.query.isNormalChapter());
    for (const chapter of chapters)
      this.sections.push({
        id: chapter.getChapter(),
        title: chapter.title,
        chapter: chapter.getChapter(),
        className: chapter.getHtmlClass(),
        numbering: "arabic",
        counter: chapter.getNumber(),
        kind: "editor",
        nodes: chapter.sourceContent(content.get(chapter.getChapter())),
      });
    const used = contentAssets(selected).references;
    const issues: ChapterRenderIssue[] = [];
    const entries: string[] = [];
    const csl = this.model.cslCitations;
    for (const key of csl ? new Set(Array.from(csl.citations.values()).flatMap(({ missing }) => missing)) : used) {
      const value = this.model.references[key];
      if (value && !csl) entries.push(value);
      else issues.push({ kind: "citation", key });
    }
    let bibliography: HTMLElement;
    let groupedIssue: ChapterRenderIssue | undefined;
    const category = input.presentation;
    const format = category ? (items: readonly string[]) => category.bibliography(items) : undefined;
    if (csl) {
      bibliography = bibliographyContent([]);
      bibliography.lastElementChild!.append(cslBibliographyRows(csl.bibliography));
    } else try {
      bibliography = bibliographyContent(entries, format);
    } catch {
      bibliography = bibliographyContent([]);
      const failures = issues.length;
      for (const key of used) {
        const value = this.model.references[key];
        if (!value) continue; // Missing records already have their own placeholder.
        try {
          const entry = bibliographyContent([value], format);
          bibliography.lastElementChild!.append(
            ...Array.from(entry.lastElementChild!.childNodes),
          );
        } catch {
          issues.push({ kind: "citation", key });
        }
      }
      // If each record works alone, the combined formatter failed. Preserve all
      // individual entries and report the affected group instead of losing them.
      if (issues.length === failures) {
        groupedIssue = { kind: "citation", key: Array.from(used).join("|") };
        issues.push(groupedIssue);
      }
    }
    for (const issue of issues) {
      const fallback = document.createElement("p");
      fallback.textContent =
        issue === groupedIssue
          ? "Daftar pustaka ditampilkan per entri karena pemformatan gabungan gagal."
          : `[${issue.key || "?"}] - Referensi tidak tersedia`;
      fallback.style.color = "#b91c1c";
      bibliography.append(fallback);
    }
    if (input.presentation) {
      bibliography = input.presentation.render(input.presentation.format.print.bibliography, {
        entries: Array.from(bibliography.children).slice(1).flatMap((element, index) =>
          index === 0 ? Array.from(element.childNodes) : [element],
        ),
      }).root;
    }
    this.sections.push({
      id: "bibliography",
      title: bibliography.querySelector("h1")?.textContent?.trim() || "DAFTAR PUSTAKA",
      kind: "template",
      numbering: "arabic",
      html: bibliography.outerHTML,
      issues,
    });
    const attachment = this.context.chapters.find(
      (item) => item.getChapter() === (input.presentation?.format.print.appendix.content ?? "attachment"),
    );
    if (attachment)
      this.sections.push({
        id: "attachment",
        title: attachment.title,
        chapter: attachment.getChapter(),
        className: attachment.getHtmlClass(),
        numbering: "appendix",
        appendixPages: input.appendixPages,
        kind: "editor",
        nodes: attachment.sourceContent(content.get(attachment.getChapter())),
        composition: input.presentation && hxcAppendixComposition(input.presentation, attachment.getChapter()),
      });
    const photo = this.model.profilePicture;
    const pictureUrl = photo
      ? URL.createObjectURL(
          new Blob([new Uint8Array(photo.bytes)], { type: photo.mime }),
        )
      : "";
    if (pictureUrl) this.urls.push(pictureUrl);
    const cv = document.createElement("div");
    if (input.presentation) {
      const content = document.createElement("template");
      content.innerHTML = sanitizeCvHtml(profile.cv);
      const image = pictureUrl ? document.createElement("img") : undefined;
      if (image) {
        image.src = pictureUrl;
        image.alt = "Profile";
        image.style.cssText = "display:block;width:100%;height:100%;object-fit:cover";
      }
      const paper = input.presentation.render(input.presentation.format.print.afterPagination[0], {
        profileCv: Array.from(content.content.childNodes),
        profilePicture: image ? [image] : [],
      }).root;
      cv.append(paper);
    } else {
      cv.innerHTML = renderToStaticMarkup(
        <ProfileCVPage
          id="document-cv"
          value={profile.cv}
          initialPictureUrl={pictureUrl}
        />,
      );
      const paper = cv.querySelector<HTMLElement>("[data-profile-cv-page] > div")!;
      const content = document.createElement("div");
      content.style.textAlign = "justify";
      content.append(...Array.from(paper.childNodes));
      cv.replaceChildren(content);
    }
    this.sections.push({
      id: "cv",
      title: cv.querySelector("h1")?.textContent?.trim() || "DAFTAR RIWAYAT HIDUP",
      kind: "template",
      numbering: "none",
      html: cv.innerHTML,
      // Older HXC CV templates include their own padding for a full sheet.
      options: input.presentation && !input.presentation.format.presentation
        ? { margins: { top: 0, right: 0, bottom: 0, left: 0 } }
        : undefined,
    });
  }

  destroy() {
    this.urls.splice(0).forEach((url) => URL.revokeObjectURL(url));
  }
}
