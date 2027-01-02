import { InteractionPanel } from "./interaction-panel";
import { attachSelection } from "@/editor/context-menu/selection-action";
import { useBlocker } from "react-router-dom";
import { useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/core";
import { MessageSquareText, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { writingModes, type WritingConnection, type WritingMode } from "../../shared/writing";
import { type ClientChoice, type McpState, type McpStatus } from "../../shared/mcp";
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
import { AccessPicker, ClientPicker, ConnectionDetails, ConnectSteps, SessionHeader, type SetupStep } from "./connection-panel";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAgentChat } from "./agent-chat";
import { ActionDialog, mcpError, OwnerDialog, PeerDetails, VerifyDialog } from "./access";
import { DraftPanel, MetadataPanel } from "./draft-panel";
import { requireChapter } from "@/editor/htx";
import { getEditorChapter } from "@/editor/buffer";
import { WritingSession } from "./session";
import "@/css/writing.css";
import "@/css/mcp-popup.css";

type Connection = WritingConnection & { owner: WritingSession; close(stop?: boolean): void };
const failure = (e: unknown) => toast.error(mcpError(e));

export function useWriting(id: string | undefined, editor: Editor | null, navigate: (key: string) => void) {
  useAppLanguage();
  const live = useRef({ editor, navigate });
  const active = useRef<Connection>();
  const draftPanel = useRef<HTMLElement>(null);
  const scope = useRef<object>();
  const latestStatus = useRef<{ active?: McpStatus }>();
  const [state, setState] = useState<McpState>();
  const [client, setClient] = useState<ClientChoice>();
  const [setupStep, setSetupStep] = useState<SetupStep>();
  const [problem, setProblem] = useState("");
  const [starting, setStarting] = useState(false);
  const [mode, setMode] = useState<WritingMode>("readOnly");
  const [name, setName] = useState("");
  const [comparing, setComparing] = useState(false);
  const [popup, setPopup] = useState(false);
  const [launch, openChat] = useReducer(n => n + 1, 0);
  const [dialog, setDialog] = useState<"setup" | "manual">();
  const settings = useDocumentSettings();
  const windows = useIPC("editor").editor;
  const [, refresh] = useReducer(n => n + 1, 0);
  const api = useIPC("writing").writing;
  const data = editor ? getEditorChapter(editor)?.document.getDocument() : undefined;
  const compare = () => {
    if (!active.current?.owner.setReview(true)) {
      toast.warning(t("writing.busy"));
      return false;
    }
    setPopup(false);
    setComparing(true);
    return true;
  };
  const chat = useAgentChat(active.current, compare, state, launch, client === "acp", editor);
  const connection = active.current;
  const owner = connection?.owner;
  const status = state?.active;
  const pending = status?.documentId === id && !status?.transfer ? status?.pending : undefined;
  const suggested = () => t("writing.versionName", { date: new Date().toLocaleString() });
  const load = async () => {
    const current = scope.current;
    const before = latestStatus.current;
    const snapshot = await api.state();
    // A branch may receive its handoff while the initial state request is in flight.
    if (current === scope.current)
      setState(before === latestStatus.current ? snapshot : { ...snapshot, ...latestStatus.current });
    return snapshot;
  };
  const stop = (remote = false) => {
    active.current?.close(!remote);
    active.current = undefined;
    setComparing(false);
    setDialog(undefined);
    refresh();
  };

  const attach = (documentId: string, auth: WritingConnection, access: WritingMode) => {
    active.current?.close(false);
    setSetupStep(undefined);
    const session = new WritingSession(documentId, () => live.current.editor, key => live.current.navigate(key), refresh, access, value => api.memory(auth.session, value));
    const off = api.listen(async (key, call) => {
      if (key !== auth.session) return { error: "Session expired" };
      const notify = call.name === "request_review" && !session.reviewing;
      const reply = await session.handle(call);
      if (notify && session.reviewing && active.current?.owner === session)
        toast.success(t("writing.readyReview"), {
          id: "workspace-review", action: { label: t("writing.reviewChanges"), onClick: compare },
        });
      return reply;
    });
    active.current = { ...auth, owner: session, close(revoke = true) {
      toast.dismiss("workspace-review");
      session.dispose();
      off();
      if (revoke) void api.stop(auth.session).catch(failure);
    } };
    refresh();
  };

  useLayoutEffect(() => {
    if (!id || !api?.state) return;
    scope.current = {};
    latestStatus.current = undefined;
    setStarting(false);
    setProblem("");
    setClient(undefined);
    setMode("readOnly");
    setComparing(false);
    setName("");
    setState(undefined);
    setDialog(undefined);
    refresh();
    void load().catch(failure);
    const off = api.onStatus((next, reason) => {
      const session = active.current?.session;
      if (session && (next?.session !== session || (next.documentId !== id && next.transfer?.target !== id))) {
        stop(true);
        if (reason && reason !== "revoked") setProblem(t(`mcp.${reason}`));
      }
      if (session && next?.session === session && reason === "timeout") {
        setProblem(t("mcp.timeout"));
        setPopup(true);
      }
      if (next?.pending && next.documentId === id && !next.transfer) {
        setProblem("");
        setMode(next.mode);
        setName(suggested());
        setPopup(false);
        setDialog(undefined);
      }
      latestStatus.current = { active: next };
      setState(old => old && { ...old, active: next,
        configuredClient: next?.connected && next.peer?.kind === "oauth" && next.documentId === id
          ? old.client : old.configuredClient });
    });
    return () => {
      off();
      scope.current = undefined;
      active.current?.close();
      active.current = undefined;
    };
  }, [id, api]);

  useLayoutEffect(() => {
    live.current = { editor, navigate };
    const current = active.current?.owner;
    if (current) current.agentName = status?.peer?.name || "MCP";
    if (current?.draft && current.draft.editor !== editor) current.discard();
  });

  useLayoutEffect(() => {
    if (!owner || !editor || !status?.connected) return;
    const attach = () => {
      void owner.attachments.capture().then(() => {
        if (active.current?.owner === owner) { setPopup(false); openChat(); }
      }).catch(failure);
    };
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key === "Enter" && !editor.state.selection.empty) {
        event.preventDefault();
        event.stopPropagation();
        attach();
      }
    };
    const root = editor.view.dom;
    attachSelection.set(editor, attach);
    root.addEventListener("keydown", shortcut, true);
    return () => {
      attachSelection.delete(editor);
      root.removeEventListener("keydown", shortcut, true);
    };
  }, [owner, editor, status?.connected]);

  const transfer = status?.transfer;
  useEffect(() => {
    if (!status || !transfer || transfer.target !== id || !id || !editor) return;
    let cancelled = false;
    const accept = async (auth: McpStatus) => {
      if (requireChapter(editor).getDocumentId() !== id) throw Error("mcp.expired");
      const branch = transfer.mode === "workspace" ? await checkWorkspace(id, true) : undefined;
      if (cancelled) return;
      attach(id, auth, transfer.mode);
      await api.ready(auth.session, transfer.request, branch?.parentId ?? undefined);
    };
    void accept(status).catch(cause => { if (!cancelled) { failure(cause); stop(); } });
    return () => { cancelled = true; };
  }, [transfer?.request, id, editor]);
  const reviewing = owner?.reviewing;
  useEffect(() => {
    if (!reviewing || comparing) toast.dismiss("workspace-review");
  }, [reviewing, comparing]);
  if (!api || !id) return null;
  const creating = mode === "workspace" && !data?.parentId;
  const blocked = !editor || (mode === "workspace" && (settings.dirty || settings.saving || (creating && !name.trim())));
  const destination = async () => {
    if (mode !== "workspace") return id;
    await windows.flush(id);
    if (!creating) {
      await checkWorkspace(id, true);
      return id;
    }
    const branch = await createDocumentBranch(id, name, { agentWorkspace: true });
    await windows.open(branch.id, branch.file);
    return branch.id;
  };
  const start = async (configured = state?.configured) => {
    const current = scope.current;
    if (!editor || !current || starting || active.current || blocked) return;
    if (!configured) { setPopup(false); setDialog("setup"); return; }
    setProblem("");
    setStarting(true);
    try {
      if (requireChapter(editor).getDocumentId() !== id) throw Error(t("writing.unavailable"));
      if (client && client !== state?.client) {
        await api.update({ type: "client", client });
        if (current === scope.current) setState(old => old && { ...old, client });
      }
      if (current !== scope.current) return;
      if (await destination() !== id) {
        setPopup(false);
        setName("");
        toast.success(t("writing.openWorkspace"));
        return;
      }
      if (current !== scope.current) return;
      const auth = await api.start(id, mode);
      if (current !== scope.current) return await api.stop(auth.session);
      attach(id, auth, mode);
      if (client === "acp") { setPopup(false); openChat(); }
    } catch (cause) { setProblem(mcpError(cause)); }
    finally { if (current === scope.current) setStarting(false); }
  };
  const modes = <>
    <fieldset disabled={starting} className="space-y-1">
      <legend className="sr-only">{t("writing.access")}</legend>
      {writingModes.map(value => {
        const disabled = value === "workspace" && !!(data?.recovery || (data?.parentId && !data.parentRevision));
        return <label key={value} className="mcp-mode flex cursor-pointer items-start gap-3 rounded-lg border border-transparent p-2.5 hover:bg-muted has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50">
          <input className="mt-0.5 size-4 shrink-0 accent-(--workspace-brand-text)" type="radio" name="writing-mode" value={value}
            checked={value === mode} disabled={disabled} onChange={() => setMode(value)} />
          <span className="min-w-0 text-sm font-medium">{t(`writing.${value}`)}
            <span className="mt-0.5 block text-xs font-normal leading-relaxed text-muted-foreground">
              {value === "workspace" && data?.parentId ? t("writing.existingHint", { name: data.branchName }) : t(`writing.${value}Hint`)}
            </span>
          </span>
        </label>;
      })}
    </fieldset>
  </>;
  const versionField = creating && <label className="grid gap-1.5 text-xs font-medium">{t("writing.versionLabel")}
      <Input required maxLength={64} value={name} onChange={event => setName(event.target.value)} />
    </label>;
  const openSettings = (guide = false) => { setPopup(false); void api.settings(guide).catch(failure); };
  const peer = status?.peer;
  const plain = !!state?.settings.lan && !state.settings.lanHttps;
  const connected = status?.connected;
  const showSetup = !peer && !status?.pending;
  const stopButton = <Button className="text-muted-foreground hover:text-destructive" variant="ghost" size="sm"
    onClick={() => stop()}>{t("writing.stop")}</Button>;
  const controls = <>
    <Popover open={popup} onOpenChange={open => {
      if (open && !connection) {
        void load().then(next => {
          setClient(last => last ?? next.client);
          setMode(data?.agentWorkspace ? "workspace" : next.settings.mode);
        }).catch(cause => setProblem(mcpError(cause)));
        if (!name) setName(suggested());
      }
      setPopup(open);
    }}>
      <PopoverTrigger asChild>
        <Button size="xs" variant={connection ? "secondary" : "ghost"} title={t("mcp.title")}>
          {connection && <span className={connected ? "size-2 rounded-full bg-emerald-500" : "size-2 rounded-full bg-muted-foreground"}/>}
          MCP{connection && plain && <span className="text-destructive" title={t("mcp.plain")}>HTTP</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} collisionPadding={10} data-editor-ui="" aria-label="MCP"
        className="mcp-popup w-[min(23rem,94vw)] gap-3 overflow-y-auto p-4 motion-reduce:animate-none">
        <SessionHeader status={connection ? status : undefined} client={client} settings={() => openSettings()}/>
        {problem && <p role="alert" className="text-xs text-destructive">{problem}</p>}
        {plain && <strong className="text-xs text-destructive">{t("mcp.plain")}</strong>}
        {connection && owner && status ? <>
          {owner.collaboration.progress && <p className="text-xs text-muted-foreground" role="status">{t("mcp.agentUpdate")} · {owner.collaboration.progress}</p>}
          {showSetup && <ConnectSteps stop={stopButton} key={connection.session} client={client ?? "other"}
            step={setupStep ?? (client && state?.configuredClient === client ? "ready" : "register")}
            setStep={setSetupStep} url={connection.url} plain={plain}
            guide={() => openSettings(true)} chat={() => { setPopup(false); openChat(); }}
            manual={() => { setPopup(false); setDialog("manual"); }}/>}
          {connected && owner.mode === "workspace" && (owner.saved.length > 0 || owner.reviewing) ?
            <WorkspaceActivity owner={owner} compare={compare}/> :
            (owner.activity || owner.last) && <div className="flex items-center justify-between gap-2 text-xs">
              <span role="status">{owner.activity ? t(`writing.tools.${owner.activity}`) : owner.last && t(`writing.${owner.last.status}`)}</span>
              {owner.canUndo && <Button variant="outline" size="xs" aria-label={t("writing.undo")} onClick={() => owner.undo().catch(failure)}>
                <Undo2/>{t("writing.undoChange")}</Button>}
            </div>}
          {owner.draft && <p className="text-xs text-muted-foreground">{t("mcp.discardOnStop")}</p>}
          {!showSetup && <div className="flex flex-wrap items-center justify-between gap-2">
            {connected && <Button className="flex-1" onClick={() => { setPopup(false); openChat(); }}><MessageSquareText/>{t("mcp.openChat")}</Button>}
            {stopButton}
          </div>}
          {peer && <ConnectionDetails status={status} guide={() => openSettings(true)}
            disabled={!!owner.draft || !!owner.activity} change={() => { setClient(undefined); stop(); }}/>}
        </> : <>
          <ClientPicker value={client} change={setClient}/>
          <AccessPicker mode={mode}>{modes}</AccessPicker>
          {versionField}
          <Button disabled={!client || starting || blocked || !state || !!status} onClick={() => void start()}>
            {t(!state?.configured ? "mcp.setup" : creating ? "writing.createWorkspace" : "mcp.start")}{starting && "…"}
          </Button>
          {status && <p className="text-xs text-muted-foreground">{t("mcp.busy")}</p>}
          {problem && <Button size="xs" variant="link" onClick={() => openSettings()}>{t("mcp.settings")}</Button>}
        </>}
      </PopoverContent>
    </Popover>
    {state && dialog === "setup" && <OwnerDialog state={state} action="setup" close={saved => {
      setDialog(undefined); setPopup(true);
      void load().then(next => { if (saved) void start(next.configured); }).catch(failure);
    }}/>}
    {state && dialog === "manual" && connection && <VerifyDialog state={state} title={t("mcp.manual")}
      description={t("mcp.manualHint")} submit={t("writing.token")} close={() => setDialog(undefined)} run={async proof => {
        const token = await api.manual(connection.session, proof);
        setDialog(undefined);
        setPopup(true);
        await navigator.clipboard.writeText(token).then(() => toast.success(t("writing.copied")),
          () => toast.error(t("mcp.copyFailed")));
      }}>
      <strong>{data?.title}</strong><span>{t(`writing.${connection.owner.mode}`)}</span>
    </VerifyDialog>}
    {state && status && pending && <VerifyDialog key={pending.request} state={state} title={t("mcp.request")}
      description={t("mcp.reported")} cancel={t("mcp.deny")} submit={t("mcp.approve")}
      close={() => void api.decide(status.session, pending.request).catch(failure)}
      run={async proof => {
        if (blocked) throw Error("mcp.unavailable");
        await api.decide(status.session, pending.request, { proof, mode });
        const target = await destination();
        await api.destination(status.session, pending.request, target);
      }}>
      <PeerDetails peer={pending}/><code className="break-all text-xs">{pending.redirect}</code>
      <div className="break-words">{t("mcp.document")} · <strong>{data?.title}</strong></div>
      {modes}{versionField}
    </VerifyDialog>}
    {chat}
    {owner?.collaboration.pending && <InteractionPanel key={owner.collaboration.pending.id} owner={owner}/>}
    {owner?.mode === "workspace" && <BranchComparisonDialog branchId={id} open={comparing} allowMerge={!settings.dirty && !settings.saving}
      onReturnToEditor={() => {
        if (active.current?.owner === owner && editor && live.current.editor === editor &&
            !editor.isDestroyed && editor.isEditable && editor.view.dom.isConnected) editor.view.focus();
      }}
      onResume={() => { if (owner.setReview(false)) setComparing(false); }}
      onOpenChange={setComparing} onMerged={() => stop()} />}
    {owner && <DraftNavigation owner={owner} />}
    {owner?.draft && createPortal(
      "review" in owner.draft
        ? <DraftPanel key={owner.draft.begin.draftId} owner={owner} draft={owner.draft} panel={draftPanel} />
        : <MetadataPanel key={owner.draft.begin.draftId} owner={owner} draft={owner.draft} />, document.body)}
  </>;
  const draft = owner?.draft;
  return {
    controls, reviewWorkspace: owner?.mode === "workspace" ? compare : undefined,
    review: draft && "review" in draft ? {
      state: draft.review,
      saving: draft.status === "applying",
      focus() {
        if (active.current?.owner.draft !== draft || !draft.review.current || draft.status === "applying") return;
        draftPanel.current?.focus({ preventScroll: true });
      },
    } : undefined,
  };
}

function DraftNavigation({ owner }: { owner: WritingSession }) {
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    !!owner.draft && currentLocation.pathname !== nextLocation.pathname);
  if (blocker.state !== "blocked") return null;
  return <ActionDialog title={t("writing.title")} description={t("writing.leave")} submit={t("writing.cancel")}
    close={blocker.reset} run={async () => {
      if (owner.draft?.status === "applying") throw Error(t("writing.busy"));
      owner.discard();
      blocker.proceed();
    }}/>;
}
