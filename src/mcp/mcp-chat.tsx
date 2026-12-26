import { useLayoutEffect, useState } from "react";
import { MessageSquareText, Square } from "lucide-react";
import type { ChatState } from "../../shared/writing-chat";
import { Button } from "@/components/ui/button";
import { useIPC } from "@/hooks/use-ipc";
import { t } from "@/utils/lang";
import { appendReply, ChatThread, type ChatMessage } from "./chat-thread";
import { CopyAction } from "./copy-action";

const labels = {
  idle: "writing.chatIdle",
  waiting: "writing.chatReady",
  replying: "writing.chatReplying",
  expired: "writing.chatExpired",
  cancelled: "writing.chatEnded",
  answered: "writing.chatAnswered",
} as const;

// Subscribe even while the panel is closed or the user is looking at ACP.
export function useMcpChat(session: string | undefined, seeDraft?: () => void) {
  const api = useIPC("writing").writing;
  const [state, setState] = useState<ChatState>({ status: "idle" });
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [failed, setFailed] = useState(false);
  const [sending, setSending] = useState(false);

  useLayoutEffect(() => {
    setMessages([]);
    setInput("");
    setSending(false);
    setFailed(false);
    setState({ status: "idle" });
    if (!session || !api?.onChat) return;
    let snapshotPending = true;
    const off = api.onChat((key, event) => {
      if (session !== key) return;
      snapshotPending = false;
      setState(event.state);
      const message = event.message;
      if (!message) return;
      if (message.role === "you") {
        setInput(current => current.trim() === message.text ? "" : current);
        setFailed(false);
      }
      setMessages(previous => appendReply(previous, message, message.append));
    });
    void api.chatState(session).then(initial => {
      if (snapshotPending) setState(initial);
    }).catch(() => { if (snapshotPending) setFailed(true); });
    return () => { snapshotPending = false; off(); };
  }, [session, api]);

  const send = async () => {
    if (!session || sending || state.status !== "waiting" || !input.trim()) return;
    setSending(true);
    const sent = await api.sendChat(session, state.ticket, input.trim()).catch(() => false);
    setFailed(!sent);
    setSending(false);
  };
  const listening = state.status === "waiting";
  const active = "ticket" in state;
  const activity = state.status === "replying" ? {
    label: t(state.streaming ? "writing.chatTyping" : "writing.chatReplying"),
    detail: state.lastTool ? t("writing.chatLastTool") + " · " + t(`writing.tools.${state.lastTool}`) : undefined,
  } : undefined;
  const cancel = async () => {
    if (session && active) await api.cancelChat(session, state.ticket).catch(() => setFailed(true));
  };
  const setup = <section className="space-y-2 text-xs leading-relaxed text-muted-foreground">
    <p>{t(messages.length ? "writing.chatResume" : "writing.chatHelp")}</p>
    <CopyAction placement="chat" action={t("writing.copyChat")} value={t("writing.chatPrompt")} />
  </section>;
  return {
    listening,
    activity,
    label: state.status === "replying" ? state.agent : t(labels[state.status]),
    content: <ChatThread messages={messages} name="MCP" input={input} setInput={setInput} send={send}
      activity={activity} seeDraft={seeDraft} disabled={sending || !listening}
      empty={<section className="flex min-h-full flex-col items-center justify-center gap-3 px-3 text-center">
        <MessageSquareText className="size-8 text-muted-foreground" />
        <strong>{t(listening ? "writing.chatFirst" : "writing.chatStart")}</strong>
        {!listening && setup}
      </section>}
      stop={state.status === "replying" ? <Button variant="outline" onClick={cancel}>
        <Square/>{t("writing.endTurn")}
      </Button> : undefined}>
      {listening ? <div className="flex items-center justify-between gap-2 text-xs">
        <strong className="truncate">{state.agent}</strong>
        <Button size="xs" variant="ghost" onClick={cancel}>{t("writing.stopWait")}</Button>
      </div> : !active && messages.length > 0 && setup}
      {failed && <p role="alert" className="text-xs text-destructive">{t("writing.chatFailure")}</p>}
    </ChatThread>,
  };
}
