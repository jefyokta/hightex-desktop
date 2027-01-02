import { Extension, type Editor, type Range } from "@tiptap/core";
import { PluginKey } from "@tiptap/pm/state";
import Suggestion, { exitSuggestion } from "@tiptap/suggestion";
import { shift } from "@floating-ui/dom";
import { Counter } from "tjsn-parser";
import { renderNodeToText } from "@/components/editor/text-renderer";
import { t } from "@/utils/lang";
import { formatReferenceLabel } from "@/document-content/reference-label";
import { Document } from "../document";
import { requestDiagram } from "../diagram/request";
import { editFormula } from "../extensions/math/request";
import { canInsert, insertionTarget, replaceCommand, requestPicker } from "./insertion";
import { slashRenderer, type SlashItem } from "./slash-renderer";

const key = new PluginKey("slashMenu");
const references = {
  img: "imageFigure",
  table: "figureTable",
  head: "head",
  eq: "equation",
} as const;
type Shortcut = keyof typeof references;

async function referenceItems(editor: Editor, shortcut: Shortcut, query: string): Promise<SlashItem[]> {
  const document = Document.instance;
  if (!document) return [];
  const keyword = query.slice(shortcut.length).replace(/^\./, "");
  const rows = shortcut === "head"
    ? (await document.getHeadings()).filter(row => row.level === 1 && row.chapterId === document.id + ".attachment")
    : shortcut === "eq" ? await document.getEquations()
    : shortcut === "img" ? await document.getImages()
    : await document.getTables();
  const items = await Promise.all(rows.map(async row => {
    const number = shortcut === "head" ? Counter.getAlpha(Number(row.numbering)) : row.numbering;
    const title = formatReferenceLabel(references[shortcut], number);
    const caption = shortcut === "table" || shortcut === "img" ? await renderNodeToText(row.text ?? []) : "";
    const label = caption ? title + " " + caption : title;
    return {
      label,
      group: t("slash.references"),
      run: (range: Range) => replaceCommand(editor, range).insertContent({
        type: "refComponent",
        attrs: { link: row.id, ref: references[shortcut] },
      }).run(),
    };
  }));
  return items.filter(item => item.label.toLowerCase().includes(keyword));
}

function commands(editor: Editor, query: string) {
  const { nodes } = editor.schema;
  const { $from } = editor.state.selection;
  const body = $from.depth === 1 && $from.parent.type === nodes.paragraph;
  const inline = (name: string) => nodes[name] &&
    $from.parent.canReplaceWith($from.index(), $from.index(), nodes[name]);
  const items: SlashItem[] = [];
  const add = (label: string, keywords: string, run: SlashItem["run"], hint?: string) => {
    if ((label + " " + keywords).toLowerCase().includes(query))
      items.push({ label, group: t("slash.insert"), run, hint });
  };
  const trigger = (prefix: string) => (range: Range) =>
    editor.commands.insertContentAt(range, prefix);

  if (body) {
    if (nodes.heading && editor.can().setHeading({ level: 1 }))
      add(t("slash.heading"), "heading h1 judul", range => replaceCommand(editor, range).setHeading({ level: 1 }).run(), "#");
    if (nodes.heading) {
      add(t("editor.inline.toolbar_heading_2"), "subbab heading h2", range => replaceCommand(editor, range).setHeading({ level: 2 }).run(), "##");
      add(t("editor.inline.toolbar_heading_3"), "subbab heading h3", range => replaceCommand(editor, range).setHeading({ level: 3 }).run(), "###");
    }
    if (nodes.orderedList)
      add(t("editor.inline.toolbar_ordered_list"), "list daftar", range => replaceCommand(editor, range).toggleOrderedList().run(), "1.");
    if (nodes.figureTable)
      add(t("editor.inline.toolbar_table"), "tabel table", range => requestPicker(editor, "table", range));
    if (nodes.table)
      add(t("editor.inline.toolbar_grid"), "grid", range => requestPicker(editor, "grid", range));
    if (nodes.imageFigure) {
      add(t("editor.inline.toolbar_image"), "image gambar", range => replaceCommand(editor, range).addFigureImage("").run());
      add(t("diagram.insert"), "diagram mermaid", range => void requestDiagram(editor, { range }));
    }
    if (nodes.blockMath)
      add(t("editor.inline.toolbar_math"), "rumus math persamaan", range =>
        editFormula(editor, { mode: "block", latex: "", target: insertionTarget(editor, range) }));
    if (nodes.codeBlock)
      add(t("slash.code"), "code kode", range => replaceCommand(editor, range).setCodeBlock().run());
    if (nodes.horizontalRule)
      add(t("slash.pageBreak"), "page halaman break", range => replaceCommand(editor, range).setHorizontalRule().run(), "---");
  }
  if (inline("mathInline"))
    add(t("slash.inlineMath"), "rumus math inline", range =>
      editFormula(editor, { mode: "inline", latex: "", target: insertionTarget(editor, range) }));
  if (inline("cite"))
    add(t("editor.inline.toolbar_citation"), "sitasi citation", range => requestPicker(editor, "citation", range), "@");
  if (inline("variable"))
    add(t("slash.variable"), "variabel variable symbol simbol", trigger("\\"), "\\");
  if (inline("dots"))
    add(t("slash.dots"), "dots titik", range => replaceCommand(editor, range).insertDots().run());
  if (inline("hardBreak"))
    add(t("slash.lineBreak"), "baris line break", range => replaceCommand(editor, range).setHardBreak().run(), "Shift+Enter");

  if (inline("refComponent")) {
    for (const shortcut of Object.keys(references) as Shortcut[]) {
      const label = t(`slash.${shortcut}`);
      if ((label + " " + shortcut).toLowerCase().includes(query)) {
        items.push({ label, group: t("slash.references"), hint: "/" + shortcut, submenu: true, run: trigger("/" + shortcut) });
      }
    }
  }
  return items;
}

export const SlashMenu = Extension.create({
  name: "slashMenu",
  addProseMirrorPlugins() {
    const editor = this.editor;
    return [Suggestion<SlashItem>({
      editor,
      pluginKey: key,
      char: "/",
      floatingUi: { middleware: [shift({ padding: 12 })] },
      allow: ({ state }) => !state.selection.$from.parent.type.spec.code && canInsert(editor),
      shouldShow: ({ query }) => /^[\p{L}][\p{L}\d._-]*$|^$/u.test(query),
      items: ({ query }) => {
        const term = query.toLowerCase();
        const shortcut = (Object.keys(references) as Shortcut[]).find(name =>
          term === name || term.startsWith(name + ".") || (term.startsWith(name) && /^\d/.test(term.slice(name.length))),
        );
        if (shortcut && editor.schema.nodes.refComponent)
          return referenceItems(editor, shortcut, term);
        return commands(editor, term);
      },
      render: () => slashRenderer((item, range) => {
        const state = key.getState(editor.state);
        if (!state?.active || state.range.from !== range.from || state.range.to !== range.to || !canInsert(editor)) return;
        if (!item.submenu) exitSuggestion(editor.view, key);
        item.run(range);
      }),
    })];
  },
});
