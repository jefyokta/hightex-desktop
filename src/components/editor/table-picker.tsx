import { type Ref, useEffect, useState } from "react";
import type { Editor } from "@tiptap/core";
import { createTable } from "@tiptap/extension-table";
import { LayoutGrid, TableProperties } from "lucide-react";
import { canInsert, listenForPicker, replaceCommand, type InsertionTarget } from "@/editor/plugins/insertion";
import { createFigureTable } from "@/editor/utils/create-figure-table";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { t } from "@/utils/lang";
import { ToolbarButton } from "./toolbar-button";

const side = 8;
const maxCells = 10000;

export function TablePicker({ editor, grid = false, active, trigger }: {
  trigger?: Ref<HTMLButtonElement>;
  editor: Editor;
  grid?: boolean;
  active?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState("3");
  const [columns, setColumns] = useState("3");
  const [hover, setHover] = useState<number>();
  const kind = t(grid ? "editor.inline.toolbar_grid" : "editor.inline.toolbar_table");
  const title = t("editor.tableTools.create", { kind });
  const valid = [rows, columns].every(value => Number.isInteger(+value) && +value > 0)
    && +rows * +columns <= maxCells;
  const previewRows = hover === undefined ? +rows : Math.floor(hover / side) + 1;
  const previewCols = hover === undefined ? +columns : hover % side + 1;
  const [target, setTarget] = useState<InsertionTarget>();
  const changeOpen = (next: boolean, command?: InsertionTarget) => {
    if (next) {
      setRows("3");
      setColumns("3");
      setHover(undefined);
    }
    setTarget(command);
    setOpen(next);
  };
  useEffect(() => listenForPicker(editor, grid ? "grid" : "table", command => {
    changeOpen(true, command);
  }), [editor, grid]);

  const insert = (height: number, width: number) => {
    if (!open || !canInsert(editor) || (target && (target.editor !== editor || !target.current()))) {
      changeOpen(false);
      return;
    }
    const node = grid ? createTable(editor.schema, height, width, false)
      : createFigureTable(height, width, t("editor.tableTools.caption"));
    const chain = target ? replaceCommand(editor, target.range) : editor.chain().focus();
    if (chain.insertContent(node).run()) changeOpen(false);
  };
  return (
    <Popover open={open && (!target || target.editor === editor)} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>
        <ToolbarButton ref={trigger} tour={grid ? "editor-grid" : "editor-table"}
          title={kind} icon={grid ? LayoutGrid : TableProperties} active={active || open} />
      </PopoverTrigger>
      <PopoverContent data-editor-ui data-table-picker={grid ? "grid" : "table"}
        aria-label={title} className="max-h-(--radix-popover-content-available-height) w-56 overflow-y-auto p-2.5"
        onCloseAutoFocus={event => event.preventDefault()}
        onEscapeKeyDown={() => editor.view.focus()}>
        <header className="flex items-center justify-between gap-2">
          <strong className="font-medium">{kind}</strong>
          <span aria-live="polite" className="text-xs text-muted-foreground">
            {t("editor.tableTools.count", { rows: previewRows, columns: previewCols })}
          </span>
        </header>
        <div className="grid grid-cols-8" onMouseLeave={() => setHover(undefined)}
          onBlur={() => setHover(undefined)}>
          {Array.from({ length: side * side }, (_, i) => {
            const row = Math.floor(i / side) + 1;
            const column = i % side + 1;
            return (
              <button key={i} type="button" className="table-size-cell"
                data-highlighted={row <= previewRows && column <= previewCols}
                tabIndex={i === 2 * side + 2 ? 0 : -1}
                aria-label={t("editor.tableTools.count", { rows: row, columns: column })}
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onKeyDown={event => {
                  const next = { ArrowUp: i - side, ArrowDown: i + side,
                    ArrowLeft: i - 1, ArrowRight: i + 1 }[event.key];
                  if (next === undefined) return;
                  event.preventDefault();
                  const target = event.currentTarget.parentElement?.children[next];
                  if (target instanceof HTMLElement) target.focus();
                }}
                onClick={() => insert(row, column)} />
            );
          })}
        </div>
        <form className="flex flex-col gap-2" onSubmit={event => {
          event.preventDefault();
          if (valid) insert(+rows, +columns);
        }}>
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1 text-xs">{t("editor.tableTools.columns")}
              <Input type="number" min="1" required value={columns}
                onChange={event => setColumns(event.target.value)} />
            </label>
            <label className="grid gap-1 text-xs">{t("editor.tableTools.rows")}
              <Input type="number" min="1" required value={rows}
                onChange={event => setRows(event.target.value)} />
            </label>
          </div>
          {!valid && <span role="alert" className="text-xs text-destructive">
            {t("editor.tableTools.limit", { max: maxCells })}
          </span>}
          <Button size="sm" type="submit" disabled={!valid}>{title}</Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
