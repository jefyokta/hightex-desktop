import type { Editor } from "@tiptap/core";
import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUp, ListMinus, MessageSquareText, Paperclip, SpellCheck, TextQuote, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { askSelection } from "@/editor/context-menu/selection-action";
import { t } from "@/utils/lang";
import type { Attachments, Passage } from "./attachments";

const actions = [
  ["proofread", SpellCheck], ["paraphrase", TextQuote],
  ["summarize", ListMinus], ["argument", MessageSquareText],
] as const;
type Request = { passage: Passage; editor: Editor; left: number; bottom: number; top: number };

export function InlineAsk({ editor, attachments, ready, submit }: {
  editor: Editor;
  attachments: Attachments;
  ready: boolean;
  submit(passage: Passage, prompt: string): void;
}) {
  const [request, setRequest] = useState<Request>();
  const [prompt, setPrompt] = useState("");
  const panel = useRef<HTMLFormElement>(null);
  useLayoutEffect(() => {
    let active = true;
    const ask = () => {
      if (!editor.isEditable || editor.state.selection.empty) return;
      const rect = editor.view.coordsAtPos(editor.state.selection.head);
      void attachments.snapshot().then(passage => {
        if (!active) return;
        setPrompt("");
        setRequest({ editor, passage, ...rect });
      }).catch(cause => toast.error(cause.message));
    };
    const key = (event: KeyboardEvent) => {
      if (!editor.isEditable || editor.state.selection.empty || event.isComposing ||
        !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== "i") return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) ask();
    };
    const root = editor.view.dom;
    askSelection.set(editor, ask);
    root.addEventListener("keydown", key, true);
    return () => {
      active = false;
      askSelection.delete(editor);
      root.removeEventListener("keydown", key, true);
    };
  }, [editor, attachments]);

  useLayoutEffect(() => {
    const el = panel.current;
    if (!request || !el) return;
    const position = () => {
      const top = request.bottom + 10 + el.offsetHeight < innerHeight
        ? request.bottom + 10 : request.top - 10 - el.offsetHeight;
      el.style.top = Math.max(8, Math.min(top, innerHeight - el.offsetHeight - 8)) + "px";
      el.style.left = Math.max(8, Math.min(request.left, innerWidth - el.offsetWidth - 8)) + "px";
    };
    position();
    el.querySelector("input")?.focus({ preventScroll: true });
    const dismiss = (e: PointerEvent) => { if (!el.contains(e.target as Node)) setRequest(undefined); };
    window.addEventListener("resize", position);
    document.addEventListener("pointerdown", dismiss, true);
    return () => {
      window.removeEventListener("resize", position);
      document.removeEventListener("pointerdown", dismiss, true);
    };
  }, [request]);

  if (!request || editor !== request.editor) return null;
  const close = () => { setRequest(undefined); editor.view.focus(); };
  const run = (text: string) => {
    submit(request.passage, text);
    setRequest(undefined);
  };
  return createPortal(<form ref={panel} data-editor-ui="" role="dialog" aria-label={t("mcp.askSelection")}
    className="fixed z-50 max-h-[calc(100vh-1rem)] w-[min(22rem,calc(100vw-1rem))] overflow-auto rounded-xl border bg-popover p-2 text-popover-foreground shadow-lg"
    onKeyDown={e => {
      e.stopPropagation();
      if (e.key === "Escape") { e.preventDefault(); close(); }
    }} onSubmit={e => { e.preventDefault(); if (prompt.trim()) run(prompt.trim()); }}>
    <div className="flex items-center gap-1">
      <input className="min-w-0 flex-1 px-2 py-1 text-sm outline-none" maxLength={4000} value={prompt}
        placeholder={t("mcp.askSelection")} aria-label={t("mcp.askSelection")} onChange={e => setPrompt(e.target.value)}/>
      <Button type="submit" size="icon-xs" disabled={!prompt.trim()} aria-label={t(ready ? "writing.send" : "mcp.openChat")}><ArrowUp/></Button>
      <Button size="icon-xs" type="button" variant="ghost" aria-label={t("mcp.dismiss")} onClick={close}><X/></Button>
    </div>
    <div className="mt-2 grid grid-cols-2 gap-1 border-t pt-2">
      {actions.map(([action, Icon]) => <Button key={action} size="xs" type="button" variant="ghost" className="h-auto min-h-8 justify-start gap-2 py-1 text-left whitespace-normal"
        onClick={() => run(t(`mcp.${action}Prompt`))}><Icon className="size-3.5 text-muted-foreground"/>{t(`mcp.${action}`)}</Button>)}
    </div>
    <Button size="xs" type="button" variant="ghost" onClick={() => run("")}><Paperclip/>{t("mcp.attach")}</Button>
    {!ready && <p className="px-2 pt-1 text-xs text-muted-foreground">{t("mcp.continueChat")}</p>}
  </form>, document.body);
}
