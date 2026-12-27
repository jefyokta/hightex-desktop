import { useBlocker } from "react-router-dom";
import { useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/core";
import { Power, Server, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { writingModes, type WritingConnection, type WritingMode } from "../../shared/writing";
import { Input } from "@/components/ui/input";
import { useDocumentSettings } from "@/hooks/use-document-settings";
import { createDocumentBranch } from "@/editor/storage/document-branches";
import { BranchComparisonDialog } from "@/components/editor/branch-comparison-dialog";
import { WorkspaceActivity } from "./workspace-activity";
import { checkWorkspace } from "./workspace";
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
import { getEditorChapter } from "@/editor/event";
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
  const [mode, setMode] = useState<WritingMode>("interactive");
  const [name, setName] = useState("");
  const [comparing, setComparing] = useState(false);
  const [popup, setPopup] = useState(false);
  const settings = useDocumentSettings();
  const windows = useIPC("editor").editor;
  const [, refresh] = useReducer(n => n + 1, 0);
  const api = useIPC("writing").writing;
  useLayoutEffect(() => {
    scope.current = {};
    setStarting(false);
    setMode("interactive");
    setComparing(false);
    setName("");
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
  const compare = () => {
    if (!active.current?.owner.setReview(true)) {
      toast.warning(t("writing.busy"));
      return false;
    }
    setPopup(false);
    setComparing(true);
    return true;
  };
  const chat = useAgentChat(active.current, compare);
  const reviewing = active.current?.owner.reviewing;
  useEffect(() => {
    if (!reviewing || comparing) toast.dismiss("workspace-review");
  }, [reviewing, comparing]);
  if (!api || !id) return null;
  const connection = active.current;
  const owner = connection?.owner;
  const data = editor ? getEditorChapter(editor)?.document.getDocument() : undefined;
  const creating = mode === "workspace" && !data?.parentId;
  const suggested = () => t("writing.versionName", { date: new Date().toLocaleString() });
  const start = async () => {
    const current = scope.current;
    if (!editor || !current || starting || active.current) return;
    setStarting(true);
    try {
      if (requireChapter(editor).getDocumentId() !== id) throw Error(t("writing.unavailable"));
      if (mode === "workspace") {
        await windows.flush(id);
        if (current !== scope.current) return;
        if (creating) {
          const branch = await createDocumentBranch(id, name, { agentWorkspace: true });
          await windows.open(branch.id, branch.file);
          setPopup(false);
          setName("");
          toast.success(t("writing.openWorkspace"));
          return;
        }
      }
      const auth = await api.start(id, mode);
      if (current !== scope.current) return await api.stop(auth.session);
      if (mode === "workspace") {
        try {
          await checkWorkspace(id, true);
        } catch (cause) {
          await api.stop(auth.session);
          throw cause;
        }
        if (current !== scope.current) return await api.stop(auth.session);
      }
      const session = new WritingSession(id, () => live.current.editor, key => live.current.navigate(key), refresh, mode);
      const off = api.listen(async (key, call) => {
        if (key !== auth.session) return { error: "Session expired" };
        const notify = call.name === "request_review" && !session.reviewing;
        const reply = await session.handle(call);
        if (notify && session.reviewing && active.current?.owner === session)
          toast.success(t("writing.readyReview"), {
            id: "workspace-review",
            action: { label: t("writing.reviewChanges"), onClick: compare },
          });
        return reply;
      });
      active.current = { ...auth, owner: session, close() {
        toast.dismiss("workspace-review");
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
  const controls = <>
    <Popover open={popup} onOpenChange={open => {
      if (open && !connection) {
        setMode(data?.agentWorkspace ? "workspace" : "interactive");
        if (!name) setName(suggested());
      }
      setPopup(open);
    }}>
      <PopoverTrigger asChild>
        <Button size="xs" variant={connection ? "secondary" : "ghost"} title={t("writing.title")}>
          {connection && <span className="size-2 rounded-full bg-emerald-500" />}MCP
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} collisionPadding={10} data-editor-ui=""
        aria-label={t("writing.title")} className={connection
          ? "mcp-popup w-[min(26rem,94vw)] gap-0 overflow-y-auto p-0"
          : "mcp-popup w-[min(23rem,94vw)] gap-3 overflow-y-auto p-4"}>
        {connection && owner ? <>
          <header className="flex shrink-0 items-center gap-3 px-4 pt-4 pb-2">
            <span className="mcp-server-icon"><Server size={18} /><i /></span>
            <div className="min-w-0 flex-1">
              <strong className="block truncate font-semibold">{t(`writing.${owner.mode}`)}{data?.branchName && ` · ${data.branchName}`}</strong>
              <Endpoint url={connection.url} />
            </div>
            <Button variant="outline" size="xs" className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              disabled={owner.draft?.status === "applying"} onClick={stop}>
              <Power />{t("writing.stop")}
            </Button>
          </header>
          <ConnectionGuide mode={owner.mode} connection={connection} client={client} onClientChange={setClient}
            reviewing={reviewing} revisions={owner.mode === "workspace" && <WorkspaceActivity owner={owner} compare={compare} />} />
          {owner.last && owner.mode !== "workspace" && <footer className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-t px-4 py-2">
            <span role="status" className="text-xs">{t(`writing.${owner.last.status}`)}</span>
            {owner.canUndo && <Button variant="outline" size="xs" title={t("writing.undo")}
              aria-label={t("writing.undo")} onClick={() => owner.undo().catch(failure)}>
              <Undo2 />{t("writing.undoChange")}</Button>}
          </footer>}
        </> : <>
          <strong className="flex items-center gap-3 font-semibold">
            <span className="mcp-server-icon"><Server size={18} /></span>{t("writing.title")}
          </strong>
          <fieldset disabled={starting} className="space-y-1">
            <legend className="sr-only">{t("writing.access")}</legend>
            {writingModes.map(value => {
              const disabled = value === "workspace" && !!(data?.recovery || (data?.parentId && !data.parentRevision));
              return <label key={value} className="flex cursor-pointer items-start gap-3 rounded-md p-2 hover:bg-muted has-[:checked]:bg-muted has-[:disabled]:opacity-50">
                <input className="mt-1 accent-foreground" type="radio" name="writing-mode" value={value}
                  checked={value === mode} disabled={disabled} onChange={() => setMode(value)} />
                <span className="min-w-0 text-sm font-medium">{t(`writing.${value}`)}
                  <span className="mt-0.5 block text-xs font-normal leading-relaxed text-muted-foreground">
                    {value === "workspace" && data?.parentId ? t("writing.existingHint", { name: data.branchName }) : t(`writing.${value}Hint`)}
                  </span>
                </span>
              </label>;
            })}
          </fieldset>
          {creating && <label className="grid gap-1.5 text-xs font-medium">
            {t("writing.versionLabel")}
            <Input maxLength={64} value={name} onChange={event => setName(event.target.value)} />
          </label>}
          <p className="text-xs leading-relaxed text-muted-foreground">{t("writing.provider")}</p>
          <Button disabled={starting || !editor || (mode === "workspace" && (settings.dirty || settings.saving || (creating && !name.trim())))}
            onClick={start}>{t(creating ? "writing.createWorkspace" : "writing.start")}</Button>
        </>}
      </PopoverContent>
    </Popover>
    {chat}
    {owner?.mode === "workspace" && <BranchComparisonDialog branchId={id} open={comparing} allowMerge={!settings.dirty && !settings.saving}
      onResume={() => { if (owner.setReview(false)) setComparing(false); }}
      onOpenChange={setComparing} onMerged={stop} />}
    {owner && <DraftNavigation owner={owner} />}
    {owner?.draft && createPortal(
      <DraftPanel key={owner.draft.begin.draftId} owner={owner} draft={owner.draft} />, document.body)}
  </>;
  return { controls, reviewWorkspace: owner?.mode === "workspace" ? compare : undefined };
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
