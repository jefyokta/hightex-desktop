import { renderToStaticMarkup } from "react-dom/server";
import {
  AbstractIndonesian,
  AbstractEnglish,
} from "@/compiler/sheets/abstracts";
import { AbstractIDBuilder } from "@/compiler/builder/abstract-id-builder";
import { AbstractENBuilder } from "@/compiler/builder/abstract-en-builder";
import { Foreword } from "@/compiler/sheets/foreword";
import { ForewordBuilder } from "@/compiler/builder/foreword-builder";
import { Document } from "@/editor/document";
import { PrintableContextProvider } from "@/hooks/use-printable";
import { resolveDocumentProfile } from "@/utils/document-profile";
import type { SectionCompositionDefinition } from "../../../shared/section-layout";

export function editorCompositionDefinition(
  template: HTMLElement,
  bodySelector: string,
  headingFromSource: boolean,
): SectionCompositionDefinition {
  const copy = template.cloneNode(true) as HTMLElement;
  const slot = copy.querySelector(bodySelector);
  if (!slot) throw Error("Missing editable template slot");
  let headingAnchor: string | undefined;
  if (headingFromSource) {
    const title = slot.previousElementSibling;
    if (!title?.matches("h1"))
      throw Error("Editable template has no title slot");
    headingAnchor = title.id || undefined;
    title.remove();
  }
  return { html: copy.outerHTML, bodySelector, headingAnchor };
}

const chapterTemplates = {
  abstract: {
    Sheet: AbstractIndonesian,
    target: new AbstractIDBuilder().target,
  },
  "abstract-en": {
    Sheet: AbstractEnglish,
    target: new AbstractENBuilder().target,
  },
  foreword: { Sheet: Foreword, target: new ForewordBuilder().target },
};

export const hasChapterComposition = (
  chapter: string,
): chapter is keyof typeof chapterTemplates =>
  Object.prototype.hasOwnProperty.call(chapterTemplates, chapter);

/** Render the existing sheet for both the editing shell and compiler composition. */
export function chapterCompositionDefinition(
  data: HighTexDocument,
  category: Category,
  chapter: keyof typeof chapterTemplates,
  headingFromSource: boolean,
): SectionCompositionDefinition {
  const context = Document.fromSnapshot(data, category);
  const { Sheet, target } = chapterTemplates[chapter];
  const holder = document.createElement("div");
  holder.innerHTML = renderToStaticMarkup(
    <PrintableContextProvider
      value={{
        document: context,
        profile: resolveDocumentProfile(data),
        ready: true,
        pageMode: "full",
        inFrame: false,
      }}
    >
      <Sheet />
    </PrintableContextProvider>,
  );
  if (!(holder.firstElementChild instanceof HTMLElement))
    throw Error("Missing editable template");
  return editorCompositionDefinition(
    holder.firstElementChild,
    target.selector,
    headingFromSource,
  );
}
