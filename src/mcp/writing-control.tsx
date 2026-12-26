import { useBlocker } from "react-router-dom";
import { useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/core";
import { Power, Server, Undo2 } from "lucide-react";
import { toast } from "sonner";
import type { WritingConnection } from "../../shared/writing";
import { useIPC } from "@/hooks/use-ipc";
import { useAppLanguage } from "@/hooks/use-app-language";
import { t } from "@/utils/lang";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAgentChat } from "./agent-chat";
import { ConnectionGuide } from "./connection-guide";
import { Endpoint } from "./copy-action";
import type { ClientId } from "./client-setup";
import { DraftPanel } from "./draft-panel";
import { requireChapter } from "@/editor/htx";
import { WritingSession } from "./session";
import "@/css/writing.css";

type Connection = WritingConnection & { owner: WritingSession; close(): void };
const failure = (e: unknown) => toast.error(e instanceof Error ? e.message : String(e));

// Keep authorization above the chapter-keyed editor and the two toolbar layouts.
export function useWriting(id: string | undefined, editor: Editor | null, navigate: (key: string) => void) {
  useAppLanguage();
  const live = useRef({ editor, navigate });
  const active = useRef<Connection | undefined>(undefined);
  const scope = useRef<object | undefined>(undefined);
  const [client, setClient] = useState<ClientId>("codex");
  const [starting, setStarting] = useState(false);
  const [, refresh] = useReducer(n => n + 1, 0);
  const api = useIPC("writing").writing;
  useLayoutEffect(() => {
    scope.current = {};
    setStarting(false);
    refresh();
    return () => {
      scope.current = undefined;
      active.current?.close();
      active.current = undefined;
    };
  }, [id]);
  useLayoutEffect(() => {
    live.current = { editor, navigate };
    const owner = active.current?.owner;
    if (owner?.draft && owner.draft.editor !== editor) owner.discard();
  });
  const chat = useAgentChat(active.current);
  if (!api || !id) return null;
  const connection = active.current;
  const owner = connection?.owner;
  const start = async () => {
    const current = scope.current;
    if (!editor || !current || starting || active.current) return;
    setStarting(true);
    try {
      if (requireChapter(editor).getDocumentId() !== id) throw Error(t("writing.unavailable"));
      const auth = await api.start(id);
      if (current !== scope.current) return await api.stop(auth.session);
      const session = new WritingSession(id, () => live.current.editor, key => live.current.navigate(key), refresh);
      const off = api.listen(async (key, call) => key === auth.session
        ? session.handle(call) : { error: "Session expired" });
      active.current = { ...auth, owner: session, close() {
        session.dispose();
        off();
        void api.stop(auth.session).catch(failure);
      } };
    } catch (cause) { failure(cause); }
    finally { if (current === scope.current) setStarting(false); }
  };
  const stop = () => {
    connection?.close();
    active.current = undefined;
    refresh();
  };
  return <>
    <Popover>
      <PopoverTrigger asChild>
        <Button size="xs" variant={connection ? "secondary" : "ghost"} title={t("writing.title")}>
          {connection && <span className="size-2 rounded-full bg-emerald-500" />}MCP
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} collisionPadding={10} data-editor-ui=""
        aria-label={t("writing.title")} className={connection
          ? "mcp-popup w-[26rem] gap-0 overflow-hidden p-0"
          : "mcp-popup w-[22rem] gap-3 overflow-y-auto p-4"}>
        {connection && owner ? <>
          <header className="flex shrink-0 items-center gap-3 px-4 pt-4 pb-2">
            <span className="mcp-server-icon"><Server size={18} /><i /></span>
            <div className="min-w-0 flex-1">
              <strong className="font-semibold">{t("writing.title")}</strong>
              <Endpoint url={connection.url} />
            </div>
            <Button variant="outline" size="xs" className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              disabled={owner.draft?.status === "applying"} onClick={stop}>
              <Power />{t("writing.stop")}
            </Button>
          </header>
          <ConnectionGuide connection={connection} client={client} onClientChange={setClient} />
          {owner.last && <footer className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-t px-4 py-2">
            <span role="status" className="text-xs">{t(`writing.${owner.last.status}`)}</span>
            {owner.canUndo && <Button variant="outline" size="xs" title={t("writing.undo")}
              aria-label={t("writing.undo")} onClick={() => owner.undo().catch(failure)}>
              <Undo2 />{t("writing.undoChange")}</Button>}
          </footer>}
        </> : <>
          <strong className="flex items-center gap-3 font-semibold">
            <span className="mcp-server-icon"><Server size={18} /></span>{t("writing.title")}
          </strong>
          <p className="text-[13px] leading-relaxed text-muted-foreground">{t("writing.permission")}</p>
          <Button disabled={starting || !editor} onClick={start}>{t("writing.start")}</Button>
        </>}
      </PopoverContent>
    </Popover>
    {chat}
    {owner && <DraftNavigation owner={owner} />}
    {owner?.draft && createPortal(
      <DraftPanel key={owner.draft.begin.draftId} owner={owner} draft={owner.draft} />, document.body)}
  </>;
}

function DraftNavigation({ owner }: { owner: WritingSession }) {
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    !!owner.draft && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    if (owner.draft && (owner.draft.status === "applying" || !window.confirm(t("writing.leave")))) {
      blocker.reset();
      return;
    }
    owner.discard();
    blocker.proceed();
  }, [blocker, owner]);
  return null;
}
