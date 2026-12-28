import {
  Table,
  TableRow,
  TableCell,
  TableHeader,
} from "@tiptap/extension-table";

import { CommandProps } from "@tiptap/react";
import type { Attribute, Attributes } from "@tiptap/core";
import { CellSelection, cellAround, tableEditing } from "@tiptap/pm/tables";
import { chapterTableView } from "./view";
import { chapterColumnResizing } from "./resizing";
import { TABLE_CELL_MIN_WIDTH } from "@/document-content/table-columns";
import { fractionalColumnWidth } from "./widths";
import { chapterTablePresentation } from "./presentation";
import { canJustifyCell } from "./interaction";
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
      setCellAlignmentJustify: () => ReturnType;
    };
  }
}

function cellAlignment(header: boolean): Attribute {
  return {
    default: "left",
    parseHTML: element => {
      const align = element.style.textAlign;
      if (!header && (align === "justify" || element.classList.contains("justify"))) return "justify";
      return align === "center" || align === "right" ? align : "left";
    },
    renderHTML: ({ align }) => {
      // Keep justify off the cell itself so nested blocks never inherit it.
      if (!header && align === "justify") return { class: "justify" };
      const value = align === "center" || align === "right" ? align : "left";
      return { class: value, style: `text-align: ${value};` };
    },
  };
}

const TableCommands = {
  setCellAlignment:
    (alignment: "left" | "center" | "right" | "justify") =>
    ({ state, tr, dispatch }: CommandProps) => {
      const { selection } = state;
      let applicable = false;
      const apply = (node: typeof state.doc, pos: number) => {
        if (alignment === "justify" && !canJustifyCell(node)) return;
        applicable = true;
        if (dispatch && node.attrs.align !== alignment)
          tr.setNodeMarkup(pos, undefined, { ...node.attrs, align: alignment });
      };
      if (selection instanceof CellSelection) selection.forEachCell(apply);
      else {
        const cell = cellAround(selection.$from);
        if (!cell?.nodeAfter) return false;
        apply(cell.nodeAfter, cell.pos);
      }
      return applicable;
    },
};

const CustomTableCell = TableCell.extend({
  addAttributes() {
    const parent: Attributes = this.parent!();
    return {
      ...parent,
      colwidth: fractionalColumnWidth(parent.colwidth),
      align: cellAlignment(false),
    };
  },
  addCommands() {
    return {
      setCellAlignmentLeft: () => TableCommands.setCellAlignment("left"),
      setCellAlignmentRight: () => TableCommands.setCellAlignment("right"),
      setCellAlignmentCenter: () => TableCommands.setCellAlignment("center"),
      setCellAlignmentJustify: () => TableCommands.setCellAlignment("justify"),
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
      align: cellAlignment(true),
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
