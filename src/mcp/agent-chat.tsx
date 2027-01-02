import { DocumentMenu, DocumentPanel, type Panel } from "./document-panel";
import type { Editor } from "@tiptap/core";
import { InlineAsk } from "./inline-ask";
import type { Passage } from "./attachments";
import type { ContextLink } from "./context";
import { AgentIcon, VerifyDialog } from "./access";
import { writingTools, type WritingCall } from "../../shared/writing";
import type { McpState } from "../../shared/mcp";
import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { ArrowLeft, LoaderCircle, MessagesSquare, ScanText, Square, X } from "lucide-react";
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

function toolLabel(name: string) {
  return Object.prototype.hasOwnProperty.call(writingTools, name) ? t(`writing.tools.${name as WritingCall["name"]}`) : name;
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
      return { label: t("writing.chatTool"), detail: toolLabel(message.text) };
  }
  return { label: t("writing.chatReplying") };
}

export function useAgentChat(connection?: { session: string; owner: WritingSession }, compare?: () => void, state?: McpState, launch?: number, local = false, editor?: Editor | null) {
  const api = useIPC("agent").agent;
  const toggle = useRef<HTMLButtonElement>(null);
  const [panel, setPanel] = useState<Panel>();
  const [verify, setVerify] = useState(false);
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
  const outgoing = useRef<{ input: string; item?: Passage; links?: ContextLink[] }>();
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
    outgoing.current = undefined;
    resumeOnPrompt.current = false;
    setMessages([]);
    setInput("");
    setError("");
    setOpen(false);
    setPanel(undefined);
    setVerify(false);
    setChannel(local ? "ACP" : "MCP");
    outcome.current = "";
    setStatus("disconnected");
    if (!session || !api) return;
    return api.onEvent((key, event) => {
      if (session !== key) return;
      if (event.type === "prompt") {
        const sent = outgoing.current;
        if (sent) {
          owner?.attachments.finish(sent.item, true, sent.links);
          setInput(value => value.trim() === sent.input ? "" : value);
          const attachment = sent.item && { chapter: sent.item.chapter, count: sent.item.count };
          setMessages(list => [...list, { role: "you", text: sent.input, attachment, contexts: sent.links?.map(link => link.label) }]);
          outcome.current = "";
          outgoing.current = undefined;
        }
        if (resumeOnPrompt.current) owner?.setReview(false);
        resumeOnPrompt.current = false;
        return;
      }
      if (event.type === "closed") {
        generation.current++;
        owner?.attachments.clear();
        owner?.collaboration.clear();
        outgoing.current = undefined;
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
  useLayoutEffect(() => { if (launch) { setOpen(true); setPanel(undefined); } }, [launch]);

  useLayoutEffect(() => {
    if (!receipt || !["accepted", "rejected", "cancelled"].includes(receipt.status)) return;
    if (status === "disconnected") return;
    outcome.current = JSON.stringify({ draftId: receipt.draftId, status: receipt.status });
    if (owner?.mode === "workspace" && receipt.status === "accepted") return;
    setMessages(list => [...list, { role: "review", text: t(`writing.${receipt.status}`) }]);
  }, [receipt]);

  useLayoutEffect(() => {
    if (launch && owner?.attachments.current) setChannel(state?.active?.peer?.kind === "acp" ? "ACP" : "MCP");
  }, [launch]);
  const peer = state?.active?.peer;
  const acpPeer = peer?.kind === "acp";
  useLayoutEffect(() => {
    if (peer) setChannel(current => current === "revisions" ? current : acpPeer ? "ACP" : "MCP");
  }, [session, peer?.kind]);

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
  const send = async (resume: boolean, text = input.trim()) => {
    if (!text || status !== "connected" || !owner || outgoing.current) return;
    const pending: NonNullable<(typeof outgoing)["current"]> = { input: text };
    outgoing.current = pending;
    let prepared;
    try { prepared = await owner.attachments.prepare(text); }
    catch (cause) {
      outgoing.current = undefined;
      setError(cause instanceof Error ? cause.message : String(cause));
      return;
    }
    if (outgoing.current !== pending) return;
    pending.item = prepared.item;
    pending.links = prepared.links;
    resumeOnPrompt.current = resume;
    const prefix = outcome.current ? "HighTex review result (data): " + outcome.current + "\n" : "";
    await run(api.send(session, prefix + prepared.text), true);
    if (outgoing.current === pending) {
      owner.attachments.finish(pending.item, false);
      outgoing.current = undefined;
    }
  };

  const inPanel = panel && owner && state?.active?.connected ? panel : undefined;
  const title = inPanel ? t(`mcp.${inPanel}`) : (channel === "ACP" && connected ? name : peer?.name) || t("writing.chat");
  const closeChat = () => {
    setPanel(undefined);
    setOpen(false);
    toggle.current?.focus({ preventScroll: true });
  };
  const composer = acpPeer ? { input, setInput, send, listening: status === "connected" } : mcp;
  const ready = composer.listening && !composer.input.trim() && !owner?.reviewing && !owner?.draft &&
    !owner?.attachments.links.length && !owner?.attachments.current;
  const compose = (text: string, passage?: Passage, sendNow = false) => {
    setPanel(undefined);
    setChannel(acpPeer ? "ACP" : "MCP");
    setOpen(true);
    if (passage && owner?.attachments.current) {
      toast.error(t("mcp.existing"));
      return;
    }
    if (passage) owner?.attachments.stage(passage);
    if (text) composer.setInput([composer.input, text].filter(Boolean).join("\n"));
    if (passage && text && sendNow && ready) void composer.send(false, text);
    else requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>(".agent-composer textarea")?.focus());
  };

  return <>
    {editor && owner && state?.active?.connected && <InlineAsk key={session} editor={editor} attachments={owner.attachments}
      ready={ready} submit={(passage, text, sendNow) => compose(text, passage, sendNow)}/>}
    <Button ref={toggle} variant="ghost" size="xs" title={t("writing.chat")} aria-label={t("writing.chat")}
      aria-expanded={open} className="relative" onClick={() => {
        if (!open) toast.dismiss("mcp-copied");
        setOpen(!open);
      }}>
      {acp || mcp.activity
        ? <LoaderCircle className="motion-safe:animate-spin" aria-label={(mcp.activity ?? acp)?.label} />
        : <MessagesSquare />}
      {mcp.listening && <span title={mcp.label} className="absolute right-0.5 top-0.5 size-2 rounded-full bg-emerald-500" />}
    </Button>
    {verify && state && <VerifyDialog state={state} title={t("writing.agentConnect")} description={t("writing.agentHelp")}
      submit={t("mcp.approve")} close={() => setVerify(false)} run={async proof => {
        const result = await api.connect(session, {
          name, executable: path.trim(), args: args.split(/\r?\n/).filter(Boolean), language: getCurrentLanguage(),
        }, proof);
        setVerify(false);
        await run(Promise.resolve(result));
      }}>
      <strong className="break-all">{name} · {path}</strong>
      <span>{t(`writing.${connection!.owner.mode}`)}</span>
    </VerifyDialog>}
    {open && createPortal(<aside className="agent-chat writing-context bg-popover text-popover-foreground shadow-xl"
      data-editor-ui="" aria-label={t("writing.chat")} onKeyDown={e => {
        e.stopPropagation();
        if (e.key !== "Escape" || e.defaultPrevented || e.nativeEvent.isComposing ||
          !e.currentTarget.contains(e.target as Node)) return;
        e.preventDefault();
        if (inPanel) setPanel(undefined);
        else closeChat();
      }}>
      <header className="flex items-center gap-1 border-b pb-3">
        {inPanel ?
          <Button size="icon-sm" variant="ghost" title={t("mcp.backChat")} aria-label={t("mcp.backChat")}
            onClick={() => setPanel(undefined)}><ArrowLeft/></Button> :
          <span className="mcp-identity">{peer ? <AgentIcon name={title}/> : <MessagesSquare size={17}/>}</span>}
        <div className="ml-1.5 min-w-0 flex-1">
          <h2 className="truncate font-semibold" title={title}>{title}</h2>
          {!inPanel && channel !== "revisions" && !activity &&
            <small role="status" className="block truncate text-xs text-muted-foreground">
              <span aria-hidden className={`mr-1.5 inline-block size-1.5 rounded-full ${(channel === "MCP" ? mcp.listening : connected) ? "bg-emerald-500" : "bg-muted-foreground"}`}/>
              {channel === "MCP" ? mcp.label : t(`writing.${status}`)}
            </small>}
        </div>
        {owner && state?.active?.connected && <>
          {!inPanel && <Button type="button" variant="ghost" size="icon-sm" aria-label={t("mcp.health")} title={t("mcp.health")}
            onClick={() => setPanel("health")}><ScanText/></Button>}
          <DocumentMenu choose={setPanel} count={owner.collaboration.comments.length}/>
        </>}
        <Button size="icon-sm" variant="ghost" aria-label={t("writing.closeChat")} onClick={closeChat}><X/></Button>
      </header>
      {inPanel && owner ?
        <DocumentPanel panel={inPanel} owner={owner} compose={compose}/> : <>
      {((!peer && api) || owner?.mode === "workspace") &&
        <div className="agent-channels grid auto-cols-fr grid-flow-col gap-1 rounded-lg bg-muted p-1">
          {!acpPeer && <Button size="sm" variant={channel === "MCP" ? "outline" : "ghost"} aria-pressed={channel === "MCP"}
            onClick={() => setChannel("MCP")}>{t("writing.chatMcp")}</Button>}
          {api && (!peer || acpPeer) && <Button size="sm" variant={channel === "ACP" ? "outline" : "ghost"} aria-pressed={channel === "ACP"}
            onClick={() => setChannel("ACP")}>{t("writing.chatAcp")}</Button>}
          {owner?.mode === "workspace" && <Button size="sm" variant={channel === "revisions" ? "outline" : "ghost"}
            aria-pressed={channel === "revisions"} onClick={() => setChannel("revisions")}>{t("writing.revisions")}</Button>}
        </div>}
      {owner && owner.collaboration.comments.length > 0 && <Button size="xs" className="self-start" variant="ghost"
        onClick={() => setPanel("comments")}><MessagesSquare/>{t("mcp.comments")} · {owner.collaboration.comments.length}</Button>}
      {channel !== "revisions" && owner?.reviewing && <div className="agent-review">
        <span>{t("writing.paused")}</span>
        <Button size="xs" variant="outline" onClick={compare}>{t("writing.reviewChanges")}</Button>
      </div>}
      {channel === "revisions" && owner && compare ? <WorkspaceActivity owner={owner} compare={compare} /> :
      channel === "MCP" ? mcp.content : !connected ? <form className="grid gap-3" onSubmit={e => {
        e.preventDefault();
        setVerify(true);
      }}>
        <p className="text-muted-foreground">{t("writing.agentHelp")}</p>
        <label>{t("writing.agentName")}<Input required maxLength={100} value={name} onChange={e => setName(e.target.value)}/></label>
        <label>{t("writing.executable")}<Input required value={path} onChange={e => setPath(e.target.value)}/></label>
        <label>{t("writing.args")}<textarea rows={3} value={args} onChange={e => setArgs(e.target.value)}/></label>
        {state?.active?.peer && <p>{t("mcp.busy")}</p>}
        <Button disabled={busy || !state || !!state.active?.peer}>
          {busy && <LoaderCircle className="motion-safe:animate-spin" />}
          {t(busy ? "writing.connecting" : "writing.agentConnect")}
        </Button>
      </form> : <>
        <div className="flex gap-2">
          <Button variant="outline" size="xs" disabled={busy || !!connection.owner.draft}
            onClick={() => { owner?.attachments.clear(); owner?.collaboration.clear(); void run(api.newSession(session)); }}>{t("writing.newChat")}</Button>
          <Button variant="ghost" size="xs" disabled={!!connection.owner.draft} onClick={async () => {
            generation.current++;
            owner?.attachments.clear();
            owner?.collaboration.clear();
            outgoing.current = undefined;
            await api.disconnect(session);
            setStatus("disconnected");
            setMessages([]);
            setInput("");
          }}>{t("writing.disconnect")}</Button>
        </div>
        <ChatThread attachments={owner?.attachments} activity={acp} messages={messages.filter(m => m.role !== "tool")} name={name} input={input} setInput={setInput} send={send} reviewing={owner?.reviewing}
          seeDraft={seeDraft} stop={busy ? <Button variant="outline" onClick={() => void api.cancel(session)}>
            <Square/>{t("writing.stopAnswer")}
          </Button> : undefined} />
      </>}
      {channel === "ACP" && error && <p role="alert" className="text-destructive">{error}</p>}
      </>}
    </aside>, document.body)}
  </>;
}
