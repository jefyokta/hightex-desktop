import {
  Table,
  TableRow,
  TableCell,
  TableHeader,
} from "@tiptap/extension-table";

import { CommandProps } from "@tiptap/react";
import type { Attributes } from "@tiptap/core";
import { CellSelection, cellAround, tableEditing } from "@tiptap/pm/tables";
import { chapterTableView } from "./view";
import { chapterColumnResizing } from "./resizing";
import { TABLE_CELL_MIN_WIDTH, fractionalColumnWidth } from "./widths";
import { chapterTablePresentation } from "./presentation";
import { applyCellWidthToTable } from "./commands";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    chapterTable: {
      applyCellWidthToTable: (position?: number) => ReturnType;
      distributeColumns: () => ReturnType;
    };
    tableCell: {
      setCellAlignmentLeft: () => ReturnType;
      setCellAlignmentRight: () => ReturnType;
      setCellAlignmentCenter: () => ReturnType;
    };
  }
}

const getJustifyContent = (align: "center" | "left") => {
  return align === "center" ? "center" : "flex-start";
};
const TableCommands = {
  setCellAlignment:
    (alignment: "left" | "center" | "right") =>
    ({ state, tr, dispatch }: CommandProps) => {
      const { selection } = state;
      const apply = (node: typeof state.doc, pos: number) => {
        if (dispatch && node.attrs.align !== alignment)
          tr.setNodeMarkup(pos, undefined, { ...node.attrs, align: alignment });
      };
      if (selection instanceof CellSelection) selection.forEachCell(apply);
      else {
        const cell = cellAround(selection.$from);
        if (!cell?.nodeAfter) return false;
        apply(cell.nodeAfter, cell.pos);
      }
      return true;
    },
};

const CustomTableCell = TableCell.extend({
  // draggable:false,
  addAttributes() {
    const parent: Attributes = this.parent!();
    return {
      ...parent,
      colwidth: fractionalColumnWidth(parent.colwidth),
      align: {
        default: "left",
        parseHTML: (element) => element.style.textAlign || "left",
        renderHTML: (attributes) => ({
          style: `text-align: ${getJustifyContent(attributes.align)};`,
          class: attributes.align,
        }),
      },
    };
  },
  addCommands() {
    return {
      setCellAlignmentLeft: () => TableCommands.setCellAlignment("left"),
      setCellAlignmentRight: () => TableCommands.setCellAlignment("right"),
      setCellAlignmentCenter: () => TableCommands.setCellAlignment("center"),
    };
  },
});

const CustomTableHeader = TableHeader.extend({
  draggable: false,
  addAttributes() {
    const parent: Attributes = this.parent!();
    return {
      ...parent,
      colwidth: fractionalColumnWidth(parent.colwidth),
      align: {
        default: "left",
        parseHTML: (element) => element.style.textAlign || "left",
        renderHTML: (attributes) => ({
          style: `text-align: ${getJustifyContent(attributes.align)};`,
          class: attributes.align,
        }),
      },
    };
  },
  addCommands(): Partial<any> {
    return {
      setCellAlignmentLeft: () => TableCommands.setCellAlignment("left"),
      setCellAlignmentRight: () => TableCommands.setCellAlignment("right"),
      setCellAlignmentCenter: () => TableCommands.setCellAlignment("center"),
    };
  },
  parseHTML() {
    return [
      {
        tag: "th",
      },
      {
        tag: "td.table-header-like",
      },
    ];
  },
});

const CustomTable = Table.extend({
  addCommands(): Partial<any> {
    return {
      ...this.parent?.(),
      applyCellWidthToTable,
      distributeColumns: () => applyCellWidthToTable(undefined, true),
    };
  },
  addNodeView() {
    return ({ node, getPos, editor }) => {
      const pos = getPos();
      const parent =
        pos === undefined ? undefined : editor.state.doc.resolve(pos).parent;
      return chapterTableView(node, parent?.type.name);
    };
  },
  addProseMirrorPlugins() {
    return [
      chapterTablePresentation(),
      ...(this.options.resizable
        ? [
            chapterColumnResizing({
              handleWidth: this.options.handleWidth,
              lastColumnResizable: this.options.lastColumnResizable,
            }),
          ]
        : []),
      tableEditing({
        allowTableNodeSelection: this.options.allowTableNodeSelection,
      }),
    ];
  },
}).configure({
  resizable: true,
  cellMinWidth: TABLE_CELL_MIN_WIDTH,
});
const CustomTableRow = TableRow.extend({});

export {
  CustomTableCell as TableCell,
  CustomTableHeader as TableHeader,
  CustomTable as Table,
  CustomTableRow,
};
