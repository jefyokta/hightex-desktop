import { useEffect, useState } from "react";
import { ArrowUpRight, Check, Ellipsis, LoaderCircle, MessageSquareText, NotebookPen, RefreshCw, ScanText } from "lucide-react";
import { toast } from "sonner";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import { Textarea } from "@/components/ui/textarea";
import { t } from "@/utils/lang";
import type { Note } from "./collaboration";
import type { WritingSession } from "./session";
import { groups, type Finding } from "./health";

const panels = { comments: MessageSquareText, health: ScanText, memory: NotebookPen };
export type Panel = keyof typeof panels;
const fail = (error: unknown) => toast.error(error instanceof Error ? error.message : String(error));

export function DocumentMenu({ choose, count }: { choose(panel: Panel): void; count: number }) {
  return <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button size="icon-sm" variant="ghost" title={t("mcp.documentMenu")} aria-label={t("mcp.documentMenu")}><Ellipsis/></Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-56 max-w-[90vw]" data-editor-ui="">
      {(Object.keys(panels) as Panel[]).map(key => {
        const Icon = panels[key];
        return <DropdownMenuItem key={key} onSelect={() => choose(key)}>
          <Icon/>{t(`mcp.${key}`)}{key === "comments" && count > 0 && <span className="ml-auto">{count}</span>}
        </DropdownMenuItem>;
      })}
    </DropdownMenuContent>
  </DropdownMenu>;
}

function Preferences({ owner }: { owner: WritingSession }) {
  const [value, setValue] = useState("");
  const [saved, setSaved] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    void owner.memory().then(text => {
      if (active) { setValue(text); setSaved(text); }
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [owner]);
  const save = async (text: string) => {
    setBusy(true);
    try {
      const next = await owner.memory(text);
      setValue(next);
      setSaved(next);
      toast.success(t(next ? "mcp.preferencesSaved" : "mcp.preferencesCleared"), { id: "agent-preferences" });
    } catch (e) { fail(e); }
    finally { setBusy(false); }
  };
  if (error) return <p role="alert">{t("mcp.preferenceFailure")}</p>;
  if (saved === undefined) return <p role="status">{t("mcp.loading")}</p>;
  return <div className="grid gap-3">
    <p className="text-xs leading-relaxed text-muted-foreground">{t("mcp.memoryHint")}</p>
    <Textarea value={value} disabled={busy} maxLength={4000} aria-label={t("mcp.memory")}
      className="min-h-36 max-h-[40vh] resize-none" placeholder={t("mcp.preferencesExample")} onChange={e => setValue(e.target.value)}/>
    <div className="flex justify-end gap-2">
      {saved && <Button variant="ghost" size="sm" disabled={busy} onClick={() => void save("")}>{t("mcp.forget")}</Button>}
      <Button size="sm" disabled={busy || value.trim() === saved} onClick={() => void save(value)}>{t("mcp.savePreferences")}</Button>
    </div>
  </div>;
}

function HealthGroup({ group, rows, initial, active, busy, visit }: {
  group: typeof groups[number]; rows: Finding[]; initial: boolean; active?: Finding; busy: boolean;
  visit(row: Finding): void;
}) {
  const [limit, setLimit] = useState(15);
  return <Disclosure defaultOpen={initial} className="border-b last:border-none" data-health-group={group}
    triggerClassName="gap-2 px-1.5 py-3 text-[13px] hover:bg-muted"
    label={<span className="flex items-center gap-2">
      {t(`mcp.${group}`)}
      <span className="ml-auto text-xs tabular-nums text-muted-foreground">{rows.length}</span>
    </span>}>
    {!rows.length && <p className="px-2 pb-3 text-xs text-muted-foreground">{t("mcp.clean")}</p>}
    {rows.slice(0, limit).map((row, i) => row.target ?
      <button key={i} type="button" className="agent-finding" disabled={busy}
        aria-current={active === row || undefined} onClick={() => visit(row)}>
        <span className="mb-1 flex items-center justify-between gap-2 text-xs font-medium text-(--workspace-brand-text)">
          {t("mcp.location", { chapter: row.target.chapter, index: row.target.start + 1 })}
          <ArrowUpRight size={14} aria-hidden/>
        </span>
        {row.message}
      </button> : <p key={i} className="px-2 pb-3 text-[13px]">{row.message}</p>)}
    {rows.length > limit && <Button size="xs" variant="ghost" onClick={() => setLimit(n => n + 15)}>{t("mcp.more")}</Button>}
  </Disclosure>;
}

function Health({ owner }: { owner: WritingSession }) {
  const [run, setRun] = useState(0);
  const [report, setReport] = useState<Awaited<ReturnType<WritingSession["health"]>>>();
  const [error, setError] = useState(false);
  const [active, setActive] = useState<Finding>();
  const [peek, setPeek] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    setError(false);
    setPeek(false);
    setActive(undefined);
    setReport(undefined);
    void owner.health(abort.signal).then(value => {
      if (!abort.signal.aborted) setReport(value);
    }).catch(() => { if (!abort.signal.aborted) setError(true); });
    return () => abort.abort();
  }, [run, owner]);
  const visit = async (row: Finding) => {
    if (!row.target || busy) return;
    setBusy(true);
    try {
      await owner.collaboration.visit(row.target);
      setActive(row);
      setPeek(window.matchMedia("(width < 820px)").matches);
    } catch (cause) { fail(cause); }
    finally { setBusy(false); }
  };
  if (!report && !error) return <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
    <LoaderCircle size={16} className="motion-safe:animate-spin"/>{t("mcp.checking")}
  </p>;
  const total = report ? groups.reduce((sum, key) => sum + report.results[key].length, 0) : 0;
  const first = report && groups.find(key => report.results[key].length);
  return <>
    {peek && <Button className="agent-return w-full min-[820px]:hidden" autoFocus variant="ghost" onClick={event => {
      const panel = event.currentTarget.parentElement;
      setPeek(false);
      requestAnimationFrame(() => panel?.querySelector<HTMLButtonElement>('[aria-current="true"]')?.focus());
    }}><ScanText/>{t("mcp.backFindings")}</Button>}
    {error && <p role="alert">{t("mcp.checkFailure")}</p>}
    <div className="flex items-center justify-between gap-2">
      {report && <strong role="status" className="text-base font-semibold">
        {total || report.failed.length ? t("mcp.findings", { count: total }) : t("mcp.clean")}
      </strong>}
      <Button size="sm" disabled={busy} variant="outline" onClick={() => setRun(n => n + 1)}><RefreshCw/>{t("mcp.checkAgain")}</Button>
    </div>
    {report && <>
      <p className="mt-2 mb-3 text-xs leading-relaxed text-muted-foreground">{t("mcp.healthHint")}</p>
      {report.failed.length > 0 && <p role="alert" className="mb-2 text-xs text-destructive">{t("mcp.partial")}</p>}
      {groups.map(key => <HealthGroup key={key} group={key} rows={report.results[key]} initial={first === key}
        active={active} busy={busy} visit={visit}/>)}
    </>}
  </>;
}

type ReviewProps = { owner: WritingSession; compose(text: string): void };
function Thread({ owner, note, compose }: ReviewProps & { note: Note }) {
  const [reply, setReply] = useState<string>();
  const target = note.target;
  const review = owner.collaboration;
  const location = target.start + 1 === target.end ? t("mcp.location", { chapter: target.chapter, index: target.end })
    : t("mcp.passageLocation", { chapter: target.chapter, start: target.start + 1, end: target.end });
  return <section className="space-y-2 border-b py-3 text-sm">
    <button className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
      onClick={() => void review.visit(target).catch(fail)}>
      <ArrowUpRight size={14}/>{note.author} · {location}
    </button>
    <p className="whitespace-pre-wrap">{note.text}</p>
    {note.replies.map((message, i) => <p key={i} className="ml-3 whitespace-pre-wrap text-xs">
      <strong>{message.role === "user" ? t("writing.you") : note.author}</strong> {message.text}
    </p>)}
    {reply !== undefined ? <>
      <p className="text-xs text-muted-foreground">{t("mcp.threadHint")}</p>
      <Textarea autoFocus aria-label={t("mcp.reply")} maxLength={2000} value={reply} onChange={e => setReply(e.target.value)}/>
      <div className="flex justify-end gap-1">
        <Button variant="ghost" size="xs" onClick={() => setReply(undefined)}>{t("mcp.dismiss")}</Button>
        <Button size="xs" disabled={!reply.trim()} onClick={() => void review.visit(target, note, reply)
          .then(() => setReply(undefined)).catch(fail)}>{t("mcp.postReply")}</Button>
      </div>
    </> : <div className="flex flex-wrap gap-1">
      <Button size="xs" variant="ghost" onClick={() => setReply("")}>{t("mcp.reply")}</Button>
      <Button size="xs" variant="ghost" onClick={() => void review.visit(target).then(() => {
        owner.attachments.include({ label: location, detail: note.text, tool: "list_comments",
          args: { id: note.id }, source: target });
        compose(t("mcp.fixPrompt", { chapter: target.chapter }));
      }).catch(fail)}>{t("mcp.requestFix")}</Button>
      <Button size="xs" variant="ghost" onClick={() => void review.visit(target, note).catch(fail)}><Check/>{t("mcp.done")}</Button>
    </div>}
  </section>;
}

export function DocumentPanel({ panel, owner, compose }: ReviewProps & { panel: Panel }) {
  return (
    <div className="agent-panel min-h-0 flex-1 overflow-y-auto">
      {panel === "health" ? <Health owner={owner}/> : panel === "memory" ? <Preferences owner={owner}/> :
        owner.collaboration.comments.length ? owner.collaboration.comments.map(note =>
          <Thread key={note.id} owner={owner} note={note} compose={compose}/>) :
          <p className="text-sm text-muted-foreground">{t("mcp.noComments")}</p>}
    </div>
  );
}
