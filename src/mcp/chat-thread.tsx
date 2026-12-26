import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Check, CircleX, Send, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/utils/lang";

export type ChatMessage = {
  role: "you" | "agent" | "tool" | "review";
  text: string;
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
  messages: ChatMessage[];
  name: string;
  input: string;
  setInput(value: string): void;
  send(): void;
  disabled?: boolean;
  seeDraft?: () => void;
  activity?: Activity;
  empty?: ReactNode;
  children?: ReactNode;
  stop?: ReactNode;
};

export function ChatThread({ messages, name, input, setInput, send, disabled, seeDraft, empty, children, stop, activity }: Props) {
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
        {m.role === "you" || m.role === "agent" ? <strong>{m.role === "you" ? t("writing.you") : m.agent ?? name}</strong> : null}
        {m.role === "tool" && <ToolIcon status={m.toolStatus} />}
        <p>{m.text}</p>
      </div>)}
    </div>
    {activity && <ActivityLine {...activity} />}
    {seeDraft && <Button size="sm" variant="outline" onClick={seeDraft}>{t("writing.seeDraft")}</Button>}
    {children}
    <textarea placeholder={t("writing.message")} aria-label={t("writing.message")} rows={3}
      maxLength={96000} value={input} onChange={e => setInput(e.target.value)}
      onKeyDown={e => {
        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
          e.preventDefault();
          if (!disabled && !stop) send();
        }
      }}/>
    {stop ?? <Button key="send" disabled={disabled || !input.trim()} onClick={send}><Send/>{t("writing.send")}</Button>}
  </>;
}
