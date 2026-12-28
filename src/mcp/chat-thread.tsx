import { ContextInput } from "./context-input";
import { AttachmentView } from "./attachment-view";
import type { Attachments } from "./attachments";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { toast } from "sonner";
import { ArrowUp, Check, CircleX, Paperclip, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/utils/lang";

export type ChatMessage = {
  role: "you" | "agent" | "tool" | "review";
  text: string;
  contexts?: string[];
  attachment?: { chapter: string; count: number };
  agent?: string;
  id?: string;
  toolStatus?: string;
};

export function appendReply(list: ChatMessage[], message: ChatMessage, append: boolean): ChatMessage[] {
  const last = list[list.length - 1];
  if (append && last?.role === "agent")
    return [...list.slice(0, -1), { ...last, text: last.text + message.text }];
  return [...list, message];
}

export type Activity = { label: string; detail?: string };

function ActivityLine({ label, detail }: Activity) {
  return <div className="agent-activity" role="status" aria-atomic="true">
    <span className="agent-dots" aria-hidden="true"><i /><i /><i /></span>
    <div className="min-w-0">
      <strong>{label}</strong>
      {detail && <p className="truncate" title={detail}>{detail}</p>}
    </div>
  </div>;
}

function ToolIcon({ status }: { status?: string }) {
  if (status === "completed") return <Check size={14} />;
  if (status === "failed") return <CircleX size={14} className="text-destructive" />;
  return <Wrench size={14} />;
}

type Props = {
  attachments?: Attachments;
  messages: ChatMessage[];
  name: string;
  input: string;
  setInput(value: string): void;
  send(resume: boolean): void;
  reviewing?: boolean;
  disabled?: boolean;
  seeDraft?: () => void;
  activity?: Activity;
  empty?: ReactNode;
  children?: ReactNode;
  stop?: ReactNode;
};

export function ChatThread({ attachments, messages, name, input, setInput, send, reviewing = false, disabled, seeDraft, empty, children, stop, activity }: Props) {
  const log = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  useLayoutEffect(() => {
    const el = log.current;
    if (el && (follow.current || messages[messages.length - 1]?.role === "you")) el.scrollTop = el.scrollHeight;
  }, [messages, activity?.label]);
  return <>
    <div className="agent-log" role="log" ref={log} onScroll={({ currentTarget: el }) => {
      follow.current = el.scrollHeight - el.clientHeight - el.scrollTop < 24;
    }}>
      {!messages.length && (empty ?? <p className="text-muted-foreground">{t("writing.emptyChat")}</p>)}
      {messages.map((m, i) => <div key={i} data-author={m.role}>
        {m.role === "you" || m.role === "agent" ? <strong className={m.role === "you" ? "sr-only" : "mb-1 block text-xs text-muted-foreground"}>{m.role === "you" ? t("writing.you") : m.agent ?? name}</strong> : null}
        {m.role === "tool" && <ToolIcon status={m.toolStatus} />}
        {m.attachment && <small className="flex items-center gap-1">
          <Paperclip size={12}/>{t(m.attachment.count === 1 ? "mcp.singleBlock" : "mcp.passage", m.attachment)}
        </small>}
        {!!m.contexts?.length && <small className="block text-muted-foreground">{m.contexts.map(label => "@" + label).join(" · ")}</small>}
        <p>{m.text}</p>
      </div>)}
    </div>
    {activity && <ActivityLine {...activity} />}
    {seeDraft && <Button size="sm" variant="outline" onClick={seeDraft}>{t("writing.seeDraft")}</Button>}
    {children}
    <div className="agent-composer">
      {attachments && <AttachmentView attachments={attachments}/>}
      <ContextInput attachments={attachments} value={input} change={setInput}
        submit={() => { if (!disabled && !stop) send(reviewing); }}>
        {attachments && !attachments.current && !stop && <Button className="text-muted-foreground" size="icon-sm" variant="ghost"
          title={t("mcp.attach")} aria-label={t("mcp.attach")}
          onClick={() => void attachments.capture().catch(error => toast.error(error.message))}>
          <Paperclip/>
        </Button>}
        <span className="flex-1"/>
        {stop ?? <>
          {reviewing && <Button size="sm" variant="ghost" disabled={disabled || !input.trim()} onClick={() => send(false)}>
            {t("writing.askOnly")}
          </Button>}
          <Button size={reviewing ? "sm" : "icon"} disabled={disabled || !input.trim()} onClick={() => send(reviewing)}
            title={t(reviewing ? "writing.resumeSend" : "writing.send")} aria-label={t(reviewing ? "writing.resumeSend" : "writing.send")}
            className="agent-send disabled:bg-muted disabled:text-muted-foreground">
            <ArrowUp/>{reviewing && t("writing.resumeSend")}
          </Button>
        </>}
      </ContextInput>
    </div>
  </>;
}
