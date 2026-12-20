import { expect, test } from "bun:test";
import {
  bodyChapterLabels,
  bodyNumberingChapters,
  numberDocument,
} from "../src/document-engine/numbering";
import type {
  DocumentSection,
  EditorSection,
  TemplateSection,
} from "../src/types/document-engine";
import { PAGE_NUMBER_FORMATS } from "../src/utils/page-number";

const chapter = (id: string): EditorSection => ({
  id, chapter: id, title: id, kind: "editor", numbering: "arabic",
  nodes: [], className: "chapter",
});
const index: TemplateSection = {
  id: "toc", title: "Contents", kind: "template", numbering: "roman",
  index: "toc", html: "",
};

test("body footers count hidden pages in print order and match full document numbering", () => {
  for (const format of PAGE_NUMBER_FORMATS) {
    for (const visible of [true, false]) {
      const first = chapter("3");
      first.options = { pageNumber: { visible: false } };
      const active = chapter("1");
      active.options = { pageNumber: { format, visible } };
      const sections = [index, first, active, chapter("2")];
      const counts = new Map([["toc", 4], ["3", 26], ["1", 3], ["2", 5]]);
      const prefix = bodyNumberingChapters(sections, "1")!;
      expect(prefix).toEqual([first, active]);
      const labels = bodyChapterLabels(prefix.map(definition => ({
        definition, pageCount: counts.get(definition.id)!,
      })));
      const full = numberDocument(sections.map(definition => ({
        definition,
        rendered: {
          pages: Array.from({ length: counts.get(definition.id)! }, () => ({
            element: { dataset: {} } as HTMLElement, content: {} as HTMLElement, targets: [],
          })),
          outline: [], identity: {}, destroy() {},
        },
      })));
      expect(labels).toEqual(full.metadata[2].labels);
    }
  }
});

test("index-dependent, excluded and appendix labels require full composition", () => {
  const sections: DocumentSection[] = [
    { ...chapter("abstract"), numbering: "roman" },
    index,
    chapter("1"),
    { ...index, index: undefined, id: "bibliography", numbering: "arabic" },
    chapter("2"),
    { ...chapter("attachment"), numbering: "appendix" },
  ];
  expect(bodyNumberingChapters(sections, "1")).toEqual([sections[2]]);
  for (const id of ["abstract", "2", "attachment", "excluded"])
    expect(bodyNumberingChapters(sections, id)).toBeUndefined();
});
