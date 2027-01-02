import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Bot, Check } from "lucide-react";
import { toast } from "sonner";
import { t } from "@/utils/lang";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import type { WritingSession, Draft, MetadataDraft, Preview } from "./session";
import { paginationKey } from "@/editor/pagination/state";
import { DraftMarker } from "./draft-marker";
import { paginationReport } from "@/editor/pagination/report-error";

export function DraftPanel({ owner, draft, panel }: {
  owner: WritingSession; draft: Draft; panel: React.RefObject<HTMLElement>;
}) {
  const paper = useRef<DraftMarker>();
  const refreshStream = useRef<() => void>();
  const [shown, setShown] = useState<Preview>();
  const [original, setOriginal] = useState(false);
  const [renderError, setRenderError] = useState("");
  const [stale, setStale] = useState(false);
  const [paused, setPaused] = useState(false);
  const [animating, setAnimating] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const { editor, begin, status, preview, revision, markdown, resources } = draft;
  const hasSource = !!markdown;
  const reviewing = status === "review";
  const applying = status === "applying";
  useLayoutEffect(() => {
    if (editor.isDestroyed) return;
    toast.dismiss("mcp-copied");
    toast.dismiss("mcp-accepted");
    const check = () => setStale(!draft.review.current);
    editor.on("update", check);
    check();
    const surface = new DraftMarker(draft, () => setPaused(true), setAnimating);
    paper.current = surface;
    return () => {
      editor.off("update", check);
      surface.destroy();
      paper.current = undefined;
    };
  }, [draft, editor]);
  useLayoutEffect(() => {
    if (stale || !draft.review.current) return;
    paper.current?.show(original || status === "error" ? undefined : shown);
  }, [original, stale, status, shown, draft]);
  useLayoutEffect(() => {
    const surface = paper.current;
    if (!surface || stale || (!reviewing && status !== "writing")) return;
    if (!preview && !hasSource) {
      setShown(undefined);
      setWaiting(false);
      setRenderError("");
      return;
    }
    const task = new AbortController();
    const render = async (version: number) => {
      let proposal = preview;
      if (!proposal) {
        try {
          proposal = await owner.stream(draft, version);
        } catch {
          // Incomplete chunks are normal. Explicit evaluation owns diagnostics.
          if (!task.signal.aborted) setWaiting(true);
          return;
        }
      }
      if (!proposal || task.signal.aborted) return;
      try {
        if (!original) surface.show(proposal);
        if (task.signal.aborted) return;
        setShown(proposal);
        setWaiting(false);
        setRenderError("");
      } catch (error) {
        if (task.signal.aborted) return;
        setRenderError(error instanceof Error ? error.message : String(error));
        const report = paginationReport(error, "MCP draft preview " + begin.chapter);
        if (report) throw report;
      }
    };
    // Finish one visible revision while more chunks arrive. Keep just the
    // newest queued revision so a fast, continuous stream cannot starve paint.
    let busy = false;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      if (busy || task.signal.aborted) return;
      busy = true;
      timer = setTimeout(async () => {
        const version = draft.revision;
        try {
          await render(version);
        } finally {
          busy = false;
          if (draft.revision !== version) schedule();
        }
      }, preview ? 0 : 45);
    };
    refreshStream.current = schedule;
    schedule();
    return () => {
      refreshStream.current = undefined;
      clearTimeout(timer);
      task.abort();
    };
  }, [owner, draft, begin, status, preview, reviewing, stale, hasSource, original]);
  useLayoutEffect(() => refreshStream.current?.(), [revision]);
  const page = useSyncExternalStore(notify => {
    editor.on("transaction", notify);
    return () => { editor.off("transaction", notify); };
  }, () => editor.isDestroyed ? undefined : paginationKey.getState(editor.state));
  const ready = !animating && !!preview && shown === preview && (!page?.enabled || (!page.pending && !page.error));
  const automatic = owner.mode === "workspace";
  useLayoutEffect(() => {
    if (!automatic || !reviewing || !preview) return;
    const problem = stale ? t("writing.conflict") : renderError || page?.error;
    if (problem) return owner.previewFailed(draft, problem);
    if (!ready || owner.activity) return;
    const timer = setTimeout(() => void owner.accept(preview), 0);
    return () => clearTimeout(timer);
  }, [automatic, reviewing, ready, preview, stale, renderError, page?.error, draft, owner, owner.activity]);
  const editing = draft.revising || begin.action === "replace" || begin.action === "selection";
  const activity = editing ? "revising" : "writing";
  const label = animating ? activity :
    reviewing && (!ready || automatic) ? "evaluating" :
    status !== "writing" ? status :
    waiting ? "waiting" : hasSource ? activity : "preparing";
  return <aside ref={panel} tabIndex={-1} aria-label={t("editor.protected.review")}
    className="mcp-draft bg-popover text-popover-foreground shadow-xl focus:outline-2 focus:outline-ring" data-editor-ui="">
    <header className="flex flex-wrap items-center gap-2 text-sm">
      <Bot size={17} /><strong>{t("writing.agent")}</strong>
      <span role="status">{t(`writing.${label}`)}</span>
      <span className="text-xs text-muted-foreground">{begin.chapter} · {t(`writing.${begin.action}`, { index: begin.destination })}</span>
      <div className="ml-auto flex flex-wrap gap-2">
        {animating && <Button size="sm" variant="secondary" onClick={() => paper.current?.typing.skip()}>
          {t("writing.showAll")}
        </Button>}
        {paused && <Button size="sm" variant="ghost" onClick={() => { paper.current?.follow(); setPaused(false); }}>{t("writing.follow")}</Button>}
        {!automatic && shown && !stale && status !== "error" && <Button variant="ghost" size="sm"
          onClick={() => setOriginal(!original)}>{t(original ? "writing.proposal" : "writing.original")}</Button>}
        <Button variant="outline" size="sm" disabled={applying} onClick={() => owner.discard(reviewing)}>
          {t(reviewing && !automatic ? "writing.reject" : "writing.cancel")}
        </Button>
        {!automatic && reviewing && preview && <Button size="sm" disabled={!ready || original || !!renderError || stale}
          onClick={async () => {
            showUndo(await owner.accept(preview));
          }}>
          <Check />{t("writing.accept")}
        </Button>}
      </div>
    </header>
    <div className="mcp-scroll">
      {draft.warnings?.map(warning => <p key={warning} className="text-amber-700 dark:text-amber-300">{warning}</p>)}
      {markdown && <Disclosure label="HTX" triggerClassName="text-xs"><pre className="mcp-source">{markdown}</pre></Disclosure>}
      {(resources.images.size > 0 || resources.references.size > 0) && <Disclosure label={t("writing.resources")} triggerClassName="text-xs">
        <pre className="mcp-source">{[...resources.images.keys(), ...Array.from(resources.references.values(), c => c.bib)].join("\n")}</pre>
      </Disclosure>}
      {page?.error && <p role="alert" className="text-destructive">{page.error}</p>}
      {(stale || draft.error || renderError) && <p className="text-destructive whitespace-pre-wrap" role="alert">
        {stale ? t("writing.conflict") : renderError || draft.error}
      </p>}
    </div>
  </aside>;
}

function showUndo(undo?: () => Promise<void>) {
  if (undo) toast.success(t("writing.applied"), {
    id: "mcp-accepted",
    action: { label: t("writing.undoChange"), onClick: () => {
      void undo().catch(error => toast.error(error.message));
    } },
  });
}

export function MetadataPanel({ owner, draft }: { owner: WritingSession; draft: MetadataDraft }) {
  const { before, after, status } = draft;
  const automatic = owner.mode === "workspace";
  useLayoutEffect(() => {
    if (!automatic || status !== "review" || owner.activity) return;
    const timer = setTimeout(() => void owner.acceptMetadata(draft), 0);
    return () => clearTimeout(timer);
  }, [owner, owner.activity, automatic, draft, status]);
  const fields = [
    [t("dashboard.document_title"), before.title, after.title],
    [t("dashboard.alt_title"), before.altTitle, after.altTitle],
    [t("dashboard.keywords_id"), before.keywords.indonesian.join(", "), after.keywords.indonesian.join(", ")],
    [t("dashboard.keywords_en"), before.keywords.english.join(", "), after.keywords.english.join(", ")],
  ];
  return <aside className="mcp-draft bg-popover text-popover-foreground shadow-xl" data-editor-ui="">
    <header className="flex flex-wrap items-center gap-2 text-sm">
      <Bot size={17} /><strong>{t("writing.metadata")}</strong>
      <span role="status">{t(`writing.${status}`)}</span>
      <div className="ml-auto flex gap-2">
        <Button size="sm" variant="outline" disabled={status === "applying"}
          onClick={() => owner.discard(status === "review")}>
          {t(status === "review" ? "writing.reject" : "writing.cancel")}
        </Button>
        {!automatic && status === "review" && <Button size="sm" disabled={!!owner.activity}
          onClick={async () => showUndo(await owner.acceptMetadata(draft))}>
          <Check />{t("writing.accept")}
        </Button>}
      </div>
    </header>
    <div className="mcp-scroll">
      {fields.map(([label, oldValue, newValue]) => oldValue !== newValue &&
        <div key={label} className="break-words py-1">
          <strong>{label}</strong>
          <p><del>{oldValue || "—"}</del></p>
          <p><ins>{newValue || "—"}</ins></p>
        </div>)}
      {draft.error && <p role="alert" className="text-destructive">{draft.error}</p>}
    </div>
  </aside>;
}
