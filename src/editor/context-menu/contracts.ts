import type { Editor } from "@tiptap/core";
import type { ContextMenuAction } from "@/hooks/use-context-menu";
import type { EditorContextTarget } from "./target";

export interface ContextMenuContext {
  readonly editor: Editor;
  readonly target: Pick<EditorContextTarget, "node" | "find" | "delete">;
}

export type TableSection = "insert" | "select" | "align" | "cell" | "size" | "move" | "other" | "remove";

export interface NodeActionItem extends ContextMenuAction {
  /** A specific action with this key replaces its global default. */
  readonly key?: string;
  readonly section?: TableSection;
  readonly axis?: "row" | "column";
}

/** The collection calls items only when supports accepts the current context. */
export interface ContextMenuActionProvider {
  supports(context: ContextMenuContext): boolean;
  items(context: ContextMenuContext): NodeActionItem[];
}
