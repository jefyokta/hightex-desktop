import { useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { t } from "@/utils/lang";
import type { WritingSession } from "./session";

export function InteractionPanel({ owner }: { owner: WritingSession }) {
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const item = owner.collaboration.pending;
  if (!item) return null;
  const { target, action } = item;
  const question = action === "question";
  const decide = async (allow: boolean) => {
    setBusy(true);
    try { await owner.collaboration.decide(item, allow, question ? answer.trim() : undefined); }
    catch (cause) { toast.error(cause instanceof Error ? cause.message : String(cause)); }
    finally { setBusy(false); }
  };
  return createPortal(<section data-editor-ui="" className="fixed bottom-4 left-1/2 z-50 grid max-h-[64vh] w-[min(26rem,94vw)] -translate-x-1/2 gap-2 overflow-auto rounded-xl border bg-popover p-4 text-sm text-popover-foreground shadow-lg">
    <strong className="text-xs text-muted-foreground">{t(question ? "mcp.question" : action === "resolve" ? "mcp.resolve" :
      action === "reply" ? "mcp.replyAgent" : action === "add" ? "mcp.note" : "mcp.agentUpdate")}</strong>
    <p role="status" className="break-words">{item.text}</p>
    {target && <p className="text-xs text-muted-foreground">{t("mcp.passageLocation", {
      chapter: target.chapter, start: target.start + 1, end: target.end,
    })}</p>}
    {question && <small className="text-muted-foreground">{t("mcp.askHint")}</small>}
    {question && <Input maxLength={2000} value={answer} onChange={e => setAnswer(e.target.value)} aria-label={t("mcp.answer")}/>}
    <div className="flex justify-end gap-2">
      <Button variant="ghost" size="sm" disabled={busy} onClick={() => void decide(false)}>{t("mcp.dismiss")}</Button>
      <Button size="sm" disabled={busy || !question && !!owner.draft || question && !answer.trim()} onClick={() => void decide(true)}>
        {t(question ? "mcp.answer" : action === "navigate" || action === "highlight" ? "mcp.show" : "mcp.confirm")}
      </Button>
    </div>
  </section>, document.body);
}
