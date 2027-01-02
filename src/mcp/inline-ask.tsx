import type { Editor } from "@tiptap/core";
import { autoUpdate, computePosition, flip, offset, shift } from "@floating-ui/react";
import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, ArrowUp, ListMinus, MessageSquareText, Paperclip, SpellCheck, TextQuote, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { askSelection, selectionMenuKey } from "@/editor/context-menu/selection-action";
import { t } from "@/utils/lang";
import type { Attachments, Passage } from "./attachments";
import { PassagePreview } from "./attachment-view";

const actions = [
  ["proofread", SpellCheck], ["paraphrase", TextQuote],
  ["summarize", ListMinus], ["argument", MessageSquareText],
] as const;
type Request = { passage: Passage; editor: Editor };

export function InlineAsk({ editor, attachments, ready, submit }: {
  editor: Editor;
  attachments: Attachments;
  ready: boolean;
  submit(passage: Passage, prompt: string, sendNow: boolean): void;
}) {
  const [request, setRequest] = useState<Request>();
  const [prompt, setPrompt] = useState("");
  const panel = useRef<HTMLFormElement>(null);
  useLayoutEffect(() => {
    let version = 0;
    const invalidate = () => { version++; setRequest(undefined); };
    const ask = () => {
      if (!editor.isEditable || editor.state.selection.empty) return;
      const current = ++version;
      void attachments.snapshot().then(passage => {
        if (current !== version || !editor.isEditable) return;
        setPrompt("");
        setRequest({ editor, passage });
      }).catch(cause => { if (current === version) toast.error(cause.message); });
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
    editor.on("selectionUpdate", invalidate).on("update", invalidate);
    root.addEventListener("keydown", key, true);
    return () => {
      version++;
      editor.off("selectionUpdate", invalidate).off("update", invalidate);
      askSelection.delete(editor);
      root.removeEventListener("keydown", key, true);
    };
  }, [editor, attachments]);

  useLayoutEffect(() => {
    const el = panel.current;
    if (!request || !el || editor !== request.editor) return;
    const { from, to } = request.passage;
    const start = editor.view.domAtPos(from);
    const end = editor.view.domAtPos(to);
    const range = new Range();
    range.setStart(start.node, start.offset);
    range.setEnd(end.node, end.offset);
    const selection = new Highlight(range);
    CSS.highlights.set("hightex-selection", selection);
    const anchor = {
      contextElement: editor.view.dom,
      getBoundingClientRect: () => range.getBoundingClientRect(),
    };
    const position = () => {
      const chat = document.querySelector(".agent-chat")?.getBoundingClientRect();
      const right = chat && chat.left >= el.offsetWidth + 16 ? innerWidth - chat.left + 8 : 8;
      void computePosition(anchor, el, {
        strategy: "fixed", placement: "bottom-start",
        middleware: [offset(10), flip({ crossAxis: false, padding: 8 }), shift({ padding: { top: 8, bottom: 8, left: 8, right }, crossAxis: true })],
      }).then(({ x, y }) => {
        el.style.top = y + "px";
        el.style.left = x + "px";
      });
    };
    const stop = autoUpdate(anchor, el, position);
    editor.commands.setMeta(selectionMenuKey, "hide");
    el.querySelector("input")?.focus({ preventScroll: true });
    const dismiss = (e: PointerEvent) => { if (!el.contains(e.target as Node)) setRequest(undefined); };
    document.addEventListener("pointerdown", dismiss, true);
    return () => {
      stop();
      if (CSS.highlights.get("hightex-selection") === selection) CSS.highlights.delete("hightex-selection");
      document.removeEventListener("pointerdown", dismiss, true);
    };
  }, [request, editor]);

  if (!request || editor !== request.editor) return null;
  const close = () => { setRequest(undefined); editor.view.focus(); };
  const run = (text: string, sendNow = ready) => {
    submit(request.passage, text, sendNow);
    setRequest(undefined);
  };
  return createPortal(<form ref={panel} data-editor-ui="" role="dialog" aria-label={t("mcp.askSelection")}
    className="writing-context agent-ask fixed z-[51] max-h-[calc(100vh-1rem)] w-[min(24rem,calc(100vw-1rem))] overflow-auto rounded-xl border bg-popover p-3 text-popover-foreground shadow-lg"
    onKeyDown={e => {
      e.stopPropagation();
      if (e.key === "Escape" && !e.nativeEvent.isComposing) { e.preventDefault(); close(); }
    }} onSubmit={e => { e.preventDefault(); if (prompt.trim()) run(prompt.trim()); }}>
    <div className="flex items-start gap-3">
      <PassagePreview item={request.passage}/>
      <Button size="icon-xs" type="button" variant="ghost" aria-label={t("mcp.dismiss")} onClick={close}><X/></Button>
    </div>
    <div className="agent-composer mt-3 flex items-center gap-1">
      <input className="min-w-0 flex-1 px-3 py-2.5 text-sm outline-none" maxLength={4000} value={prompt}
        placeholder={t("mcp.askSelection")} aria-label={t("mcp.askSelection")} onChange={e => setPrompt(e.target.value)}/>
      <Button type="submit" size="icon-sm" className="agent-send m-1" disabled={!prompt.trim()} title={t(ready ? "writing.send" : "mcp.openChat")} aria-label={t(ready ? "writing.send" : "mcp.openChat")}>
        {ready ? <ArrowUp/> : <ArrowRight/>}
      </Button>
    </div>
    <p className="mt-3 mb-1 text-xs text-muted-foreground">{t(ready ? "mcp.sendDirect" : "mcp.continueChat")}</p>
    <div className="grid grid-cols-2 gap-1">
      {actions.map(([action, Icon]) => <Button key={action} size="sm" type="button" variant="ghost" className="h-auto min-h-9 justify-start gap-2 bg-muted/60 px-2 py-1 text-left text-[13px] whitespace-normal"
        title={t(`mcp.${action}Prompt`)} onClick={() => run(t(`mcp.${action}Prompt`))}><Icon className="text-muted-foreground"/>{t(`mcp.${action}`)}</Button>)}
    </div>
    <Button className="mt-2 w-full" size="sm" type="button" variant="ghost" onClick={() => run(prompt.trim(), false)}><Paperclip/>{t("mcp.attach")}</Button>
  </form>, document.body);
}
