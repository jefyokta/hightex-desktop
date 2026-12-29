import { ContextInput } from "./context-input";
import { AttachmentView } from "./attachment-view";
import type { Attachments } from "./attachments";
import { useLayoutEffect, useRef, useState, useMemo, type ReactNode } from "react";
import { toast } from "sonner";
import { ChatMarkdown } from "./chat-markdown";
import { ArrowDown, ChevronUp, ChevronDown, Search, X, ArrowUp, Check, CircleX, Paperclip, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getCurrentLanguage, t } from "@/utils/lang";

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
  const [paused, setPaused] = useState(false);
  const [search, setSearch] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const query = search?.trim().toLowerCase();
  const matches = useMemo(() => query ? messages.flatMap((message, i) =>
    message.text.toLowerCase().includes(query) ? [i] : []) : [], [messages, query]);
  const active = matches[index];
  const last = messages[messages.length - 1];
  const latest = () => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
    setPaused(false);
  };

  useLayoutEffect(() => {
    if (active === undefined) return;
    const el = log.current;
    const row = el?.children[active];
    if (el && row) {
      el.scrollTop += row.getBoundingClientRect().top - el.getBoundingClientRect().top;
      setPaused(true);
    }
  }, [active, query]);

  useLayoutEffect(() => {
    if (last?.role === "you" && !query) latest();
  }, [last, query]);

  useLayoutEffect(() => {
    if (!paused && !query) latest();
  }, [last, activity?.label, paused, query]);

  const move = (step: number) => {
    if (matches.length) setIndex((index + step + matches.length) % matches.length);
  };

  return <>
    {search !== null && <div className="chat-search">
      <input autoFocus value={search} aria-label={t("writing.chatSearch")} placeholder={t("writing.chatSearch")}
        onChange={event => { setSearch(event.target.value); setIndex(0); }}
        onKeyDown={event => {
          if (event.key === "Escape") { event.stopPropagation(); setSearch(null); }
          if (event.key === "Enter") { event.preventDefault(); move(event.shiftKey ? -1 : 1); }
        }} />
      <small role="status">{query && (matches.length ? (index + 1) + "/" + matches.length : t("writing.chatNoMatches"))}</small>
      <button type="button" aria-label={t("writing.chatPrevious")} disabled={!matches.length} onClick={() => move(-1)}><ChevronUp size={15}/></button>
      <button type="button" aria-label={t("writing.chatNext")} disabled={!matches.length} onClick={() => move(1)}><ChevronDown size={15}/></button>
      <button type="button" aria-label={t("writing.chatCloseSearch")} onClick={() => setSearch(null)}><X size={15}/></button>
    </div>}
    <div className="agent-log" role="log" ref={log} onScroll={({ currentTarget: el }) => {
      setPaused(el.scrollHeight - el.clientHeight - el.scrollTop >= 24);
    }}>
      {!messages.length && (empty ?? <p className="text-muted-foreground">{t("writing.emptyChat")}</p>)}
      {messages.map((m, i) => <div key={i} data-author={m.role} data-match={active === i || undefined}>
        {m.role === "you" || m.role === "agent" ? <strong className={m.role === "you" ? "sr-only" : "mb-1 block text-xs text-muted-foreground"}>{m.role === "you" ? t("writing.you") : m.agent ?? name}</strong> : null}
        {m.role === "tool" && <ToolIcon status={m.toolStatus} />}
        {m.attachment && <small className="flex items-center gap-1">
          <Paperclip size={12}/>{t(m.attachment.count === 1 ? "mcp.singleBlock" : "mcp.passage", m.attachment)}
        </small>}
        {!!m.contexts?.length && <small className="block text-muted-foreground">{m.contexts.map(label => "@" + label).join(" · ")}</small>}
        {m.role === "agent" ? <ChatMarkdown key={getCurrentLanguage()} text={m.text} /> : <p>{m.text}</p>}
      </div>)}
    </div>
    {paused && <Button type="button" size="xs" variant="outline" className="self-center"
      onClick={() => { setSearch(null); latest(); }}><ArrowDown />{t("writing.chatLatest")}</Button>}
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
        {!!messages.length && search === null && <Button type="button" size="icon-sm" variant="ghost" className="text-muted-foreground"
          title={t("writing.chatSearch")} aria-label={t("writing.chatSearch")}
          onClick={() => { setIndex(0); setSearch(""); }}><Search /></Button>}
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
