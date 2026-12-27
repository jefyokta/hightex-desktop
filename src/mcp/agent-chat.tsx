import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { LoaderCircle, MessagesSquare, Square, X } from "lucide-react";
import type { AgentEvent, AgentResult } from "../../shared/agent";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useIPC } from "@/hooks/use-ipc";
import { getCurrentLanguage, t } from "@/utils/lang";
import type { WritingSession } from "./session";
import { appendReply, ChatThread, type ChatMessage, type Activity } from "./chat-thread";
import { useMcpChat } from "./mcp-chat";
import { WorkspaceActivity } from "./workspace-activity";

type Status = "disconnected" | "connecting" | "connected" | "responding";

function updateTranscript(list: ChatMessage[], event: Extract<AgentEvent, { type: "text" | "tool" }>): ChatMessage[] {
  if (event.type === "text") return appendReply(list, { role: "agent", text: event.text }, true);
  const index = list.findIndex(m => m.role === "tool" && m.id === event.id);
  const item: ChatMessage = {
    role: "tool", id: event.id, text: event.title ?? list[index]?.text ?? "MCP", toolStatus: event.status,
  };
  return index < 0 ? [...list, item] : list.map((m, i) => i === index ? item : m);
}

function acpActivity(messages: ChatMessage[]): Activity {
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index];
    if (message.role === "you") break;
    if (message.role === "agent") {
      if (index === messages.length - 1) return { label: t("writing.chatTyping") };
      break;
    }
    if (message.role === "tool" && message.toolStatus !== "completed" && message.toolStatus !== "failed")
      return { label: t("writing.chatTool"), detail: message.text };
  }
  return { label: t("writing.chatReplying") };
}

export function useAgentChat(connection?: { session: string; owner: WritingSession }, compare?: () => void) {
  const api = useIPC("agent").agent;
  const session = connection?.session;
  const receipt = connection?.owner.last;
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [path, setPath] = useState("");
  const [args, setArgs] = useState("");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [status, setStatus] = useState<Status>("disconnected");
  const [error, setError] = useState("");
  const generation = useRef(0);
  const outcome = useRef("");
  const [channel, setChannel] = useState<"MCP" | "ACP" | "revisions">("MCP");
  const resumeOnPrompt = useRef(false);
  const owner = connection?.owner;
  const seeDraft = connection?.owner.draft ? () => {
    document.querySelector(".mcp-caret")?.scrollIntoView({ block: "center" });
    setOpen(false);
  } : undefined;
  const mcp = useMcpChat(session, owner, seeDraft);
  useLayoutEffect(() => {
    if (open && owner?.reviewing) toast.dismiss("workspace-review");
  }, [open, owner?.reviewing]);

  useLayoutEffect(() => {
    generation.current++;
    resumeOnPrompt.current = false;
    setMessages([]);
    setInput("");
    setError("");
    setOpen(false);
    setChannel("MCP");
    outcome.current = "";
    setStatus("disconnected");
    if (!session || !api) return;
    return api.onEvent((key, event) => {
      if (session !== key) return;
      if (event.type === "prompt") {
        if (resumeOnPrompt.current) owner?.setReview(false);
        resumeOnPrompt.current = false;
        return;
      }
      if (event.type === "closed") {
        generation.current++;
        setMessages([]);
        setInput("");
        outcome.current = "";
        setStatus("disconnected");
        setError(t("writing.agentClosed"));
        return;
      }
      setMessages(list => updateTranscript(list, event));
    });
  }, [session, api, owner]);

  useLayoutEffect(() => {
    if (!receipt || !["accepted", "rejected", "cancelled"].includes(receipt.status)) return;
    if (status === "disconnected") return;
    outcome.current = JSON.stringify({ draftId: receipt.draftId, status: receipt.status });
    if (owner?.mode === "workspace" && receipt.status === "accepted") return;
    setMessages(list => [...list, { role: "review", text: t(`writing.${receipt.status}`) }]);
  }, [receipt]);

  if (!session) return null;
  const busy = status === "responding" || status === "connecting";
  const acp = status === "responding" ? acpActivity(messages) : undefined;
  const activity = channel === "MCP" ? mcp.activity : acp;
  const connected = status === "connected" || status === "responding";
  const run = async (result: Promise<AgentResult>, turn = false) => {
    const version = ++generation.current;
    setError("");
    setStatus(turn ? "responding" : "connecting");
    const code = await result.catch(() => "failed" as const);
    if (version !== generation.current) return;
    if (code === "ok" && !turn) {
      setMessages([]);
      outcome.current = "";
    }
    if (code !== "ok") setError(code === "cancelled" ? t("writing.cancelledTurn") : t(`writing.${code === "failed" ? "agentFailed" : code}`));
    setStatus(code === "ok" || turn ? "connected" : "disconnected");
  };
  const send = (resume: boolean) => {
    const text = input.trim();
    if (!text || status !== "connected") return;
    resumeOnPrompt.current = resume;
    const prefix = outcome.current ? "HighTex review result (data): " + outcome.current + "\n" : "";
    outcome.current = "";
    setMessages(list => [...list, { role: "you", text }]);
    setInput("");
    void run(api.send(session, prefix + text), true);
  };

  return <>
    <Button variant="ghost" size="xs" title={t("writing.chat")} aria-label={t("writing.chat")}
      aria-expanded={open} className="relative" onClick={() => {
        if (!open) toast.dismiss("mcp-copied");
        setOpen(!open);
      }}>
      {acp || mcp.activity
        ? <LoaderCircle className="motion-safe:animate-spin" aria-label={(mcp.activity ?? acp)?.label} />
        : <MessagesSquare />}
      {mcp.listening && <span title={mcp.label} className="absolute right-0.5 top-0.5 size-2 rounded-full bg-emerald-500" />}
    </Button>
    {open && createPortal(<aside className="agent-chat bg-popover text-popover-foreground shadow-xl"
      data-editor-ui="" aria-label={t("writing.chat")} onKeyDown={e => e.stopPropagation()}>
      <header className="flex items-center gap-2">
        <MessagesSquare size={17}/><strong className="truncate">{channel === "ACP" && connected ? name : t("writing.chat")}</strong>
        {channel !== "revisions" && <small role={activity ? undefined : "status"} className="ml-auto truncate text-muted-foreground">
          {channel === "MCP" ? mcp.label : t(`writing.${status}`)}
        </small>}
        <Button size="icon-sm" className={channel === "revisions" ? "ml-auto" : ""} variant="ghost" aria-label={t("writing.closeChat")} onClick={() => setOpen(false)}><X/></Button>
      </header>
      <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-lg bg-muted p-1">
        <Button size="sm" variant={channel === "MCP" ? "outline" : "ghost"} aria-pressed={channel === "MCP"}
          onClick={() => setChannel("MCP")}>
          {mcp.listening && <span className="size-2 rounded-full bg-emerald-500" />}{t("writing.chatMcp")}
        </Button>
        <Button size="sm" variant={channel === "ACP" ? "outline" : "ghost"} aria-pressed={channel === "ACP"}
          disabled={!api} onClick={() => setChannel("ACP")}>{t("writing.chatAcp")}</Button>
        {owner?.mode === "workspace" && <Button size="sm" variant={channel === "revisions" ? "outline" : "ghost"}
          aria-pressed={channel === "revisions"} onClick={() => setChannel("revisions")}>{t("writing.revisions")}</Button>}
      </div>
      {channel !== "revisions" && owner?.reviewing && <div className="agent-review">
        <span>{t("writing.paused")}</span>
        <Button size="xs" variant="outline" onClick={compare}>{t("writing.reviewChanges")}</Button>
      </div>}
      {channel === "revisions" && owner && compare ? <WorkspaceActivity owner={owner} compare={compare} /> :
      channel === "MCP" ? mcp.content : !connected ? <form className="grid gap-3" onSubmit={e => {
        e.preventDefault();
        void run(api.connect(session, {
          name,
          executable: path.trim(),
          args: args.split(/\r?\n/).filter(Boolean),
          language: getCurrentLanguage(),
        }));
      }}>
        <p className="text-muted-foreground">{t("writing.agentHelp")}</p>
        <label>{t("writing.agentName")}<Input required maxLength={100} value={name} onChange={e => setName(e.target.value)}/></label>
        <label>{t("writing.executable")}<Input required value={path} onChange={e => setPath(e.target.value)}/></label>
        <label>{t("writing.args")}<textarea rows={3} value={args} onChange={e => setArgs(e.target.value)}/></label>
        <Button disabled={busy}>
          {busy && <LoaderCircle className="motion-safe:animate-spin" />}
          {t(busy ? "writing.connecting" : "writing.agentConnect")}
        </Button>
      </form> : <>
        <div className="flex gap-2">
          <Button variant="outline" size="xs" disabled={busy || !!connection.owner.draft}
            onClick={() => void run(api.newSession(session))}>{t("writing.newChat")}</Button>
          <Button variant="ghost" size="xs" onClick={async () => {
            generation.current++;
            await api.disconnect(session);
            setStatus("disconnected");
            setMessages([]);
            setInput("");
          }}>{t("writing.disconnect")}</Button>
        </div>
        <ChatThread activity={acp} messages={messages} name={name} input={input} setInput={setInput} send={send} reviewing={owner?.reviewing}
          seeDraft={seeDraft} stop={busy ? <Button variant="outline" onClick={() => void api.cancel(session)}>
            <Square/>{t("writing.stopAnswer")}
          </Button> : undefined} />
      </>}
      {channel === "ACP" && error && <p role="alert" className="text-destructive">{error}</p>}
    </aside>, document.body)}
  </>;
}
