import { isManualCitation } from "@/utils/citation-keys";
import { Node } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { Citation } from "./citation";

import { CitePaste } from "@/editor/plugins/cite-paste";
import { citationSuggestion } from "./suggestion";
import type { Chapter } from "../../chapter";
import { DocumentCitationSource } from "./citation-source";

type CiteOptions = {
  cite: string;
  citeA?: boolean;
};
type CiteExtensionOptions = Partial<CiteOptions> & { chapter?: Chapter };
export type CiteStorage = { csl?: DocumentCitationSource };
declare module "@tiptap/core" {
  interface Storage { cite: CiteStorage }
}

export const Cite = Node.create<CiteExtensionOptions, CiteStorage>({
  name: "cite",
  group: "inline",
  inline: true,
  atom: true,

  addStorage() {
    const chapter = this.options.chapter;
    return { csl: chapter?.document.categoryFormat?.usesCslCitations ? new DocumentCitationSource(chapter) : undefined };
  },

  onCreate() {
    this.storage.csl?.update(this.editor.getJSON().content ?? []);
  },
  onUpdate() {
    this.storage.csl?.update(this.editor.getJSON().content ?? []);
  },
  onDestroy() {
    this.storage.csl?.destroy();
  },

  addAttributes() {
    return {
      cite: {
        default: "",
        parseHTML: (element) => element.getAttribute("cite") || "",
        renderHTML: (attributes) => ({ cite: attributes.cite }),
      },
      citeA: {
        default: false,
        parseHTML: (element) => element.hasAttribute("citeA"),
        renderHTML: (attributes) => (attributes.citeA ? { citeA: "true" } : {}),
      },
      manual: {
        default: false,
        parseHTML: (element) => isManualCitation(element.getAttribute("manual")),
        renderHTML: (attributes) => isManualCitation(attributes.manual) ? { manual: "true" } : {},
      },
      text: {
        default: "",
      },
      year: {
        default: "",
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "cite[cite]",
        attrs: {
          cite: this.options.cite,
          citeA: this.options.citeA,
        },
      },
    ];
  },
  renderHTML({ HTMLAttributes }) {
    return ["cite", HTMLAttributes];
  },
  addNodeView() {
    return ReactNodeViewRenderer(Citation);
  },

  addCommands(): any {
    return {
      insertCitation:
        (opt: CiteOptions) =>
        ({ commands }: any) => {
          return commands.insertContent({
            type: this.name,
            attrs: { cite: opt.cite, citeA: opt.citeA || false },
          });
        },
    };
  },

  addProseMirrorPlugins() {
    return [
      citationSuggestion(this.editor, "@"),
      citationSuggestion(this.editor, "#"),
      CitePaste,
    ];
  },
});
