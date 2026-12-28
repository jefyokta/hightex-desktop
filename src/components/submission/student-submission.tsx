import { CloudDocumentPicker } from "@/components/cloud/cloud-document-picker";
import { useCloudDocumentLabels, useCloudDocumentSelection } from "@/hooks/use-cloud-document-selection";
import { useDocumentEditorOpen } from "@/hooks/use-document-editor-open";
import { useIPC } from "@/hooks/use-ipc";
import { getCloudErrorCode } from "../../../sharable-types/cloud-error";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDown,
  BookOpen,
  Check,
  CircleAlert,
  LoaderCircle,
  RefreshCw,
  Send,
  ChevronRight,
  UserRound,
} from "lucide-react";
import { HighTexDB } from "@/editor/storage/hightex-db";
import { exportCloudArtifact } from "@/cloud/academic-data";
import { readSnapshot } from "@/review/snapshot-reader";
import { confirm } from "@/utils/confirm";
import { ParsedItalic } from "@/utils/parse-italic";
import { getCurrentLanguage, t } from "@/utils/lang";
import { useOnline } from "@/hooks/use-online";
import { Button } from "../ui/button";
import { Disclosure } from "../ui/disclosure";
import { Alert, AlertDescription } from "../ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import { SubmissionHistoryList } from "./history-list";
import { LocalSubmissionComparison } from "./local-submission-comparison";
import { recipientSubmissionHistory } from "@/review/submission-comparison";
import { SubmissionDocumentCheck } from "./submission-document-check";
import { submissionDocumentProblems } from "../../../shared/submission-document";

const retryMessage = (retryAt: string) =>
  t("submission_student.retry_at", {
    date: new Intl.DateTimeFormat(getCurrentLanguage(), {
      dateStyle: "medium", timeStyle: "short",
    }).format(new Date(retryAt)),
  });

export const StudentSubmission = ({
  onUpdated,
  fallbackHistory,
  revision = 0,
}: {
  onUpdated(): void;
  fallbackHistory?: SubmissionSummary[];
  revision?: number;
}) => {
  const online = useOnline();
  const alive = useRef(true);
  const operation = useRef(false);
  const [session, setSession] = useState<CloudSession>();
  const [docs, setDocs] = useState<HighTexDocument[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [bindings, setBindings] = useState<Record<string, CloudBinding | null>>(
    {},
  );
  const {
    selectedId: selected,
    setSelectedId: setSelected,
    selectDefault,
  } = useCloudDocumentSelection();
  const [recipients, setRecipients] = useState<SubmissionRecipient[]>([]);
  const [recipientId, setRecipientId] = useState("");
  const [current, setCurrent] =
    useState<CommitListResponse["commits"][number]>();
  const [history, setHistory] = useState<SubmissionSummary[]>([]);
  const [attempt, setAttempt] = useState<SubmissionAttempt | null>(null);
  const [task, setTask] = useState<string | null>("load");
  const [error, setError] = useState<string>();
  const [loaded, setLoaded] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);

  const assertCurrent = async (context: CloudSession) => {
    if (
      !alive.current ||
      (await useIPC("hightex").hightex.cloud.context()).sessionId !==
        context.sessionId
    )
      throw new Error("submission_error:session_changed");
  };
  const historyDocumentId = fallbackHistory?.[0]?.documentId;
  const load = useCallback(async () => {
    setLoaded(false);
    const context = await useIPC("hightex").hightex.cloud.context();
    const [list, local, available, pending] = await Promise.all([
      useIPC("hightex").hightex.cloud.list(context.sessionId),
      HighTexDB.getMainDocuments(),
      useIPC("hightex").hightex.categories(),
      useIPC("hightex").hightex.submission.workflow.pending(context.sessionId),
    ]);
    const mapped = Object.fromEntries(
      await Promise.all(
        local.map(async (doc) => [
          doc.id,
          await useIPC("hightex").hightex.cloud.binding(
            context.sessionId,
            doc.id,
          ),
        ]),
      ),
    );
    const latest = list.commits.find((item) => item.type === "current");
    let items: SubmissionSummary[] = [];
    let targets: SubmissionRecipient[] = [];
    const documentId = latest?.document_id ?? historyDocumentId;
    if (documentId) {
      const review = await useIPC("hightex").hightex.submission.context();
      if (!review.ok) throw new Error(`submission_error:${review.error.code}`);
      const response = await useIPC("hightex").hightex.submission.history({
        sessionId: review.data.sessionId,
        documentId,
      });
      if (!response.ok)
        throw new Error(`submission_error:${response.error.code}`);
      if (response.data.ownerId !== context.accountId)
        throw new Error("submission_error:forbidden");
      items = response.data.items;
      const availableRecipients = await useIPC(
        "hightex",
      ).hightex.submission.recipients({
        sessionId: review.data.sessionId,
      });
      if (!availableRecipients.ok)
        throw new Error(`submission_error:${availableRecipients.error.code}`);
      targets = availableRecipients.data.items;
    }
    await assertCurrent(context);
    setSession(context);
    setDocs(local);
    setCategories(available);
    setBindings(mapped);
    setCurrent(latest);
    setHistory(items);
    setRecipients(targets);
    setRecipientId((previous) =>
      targets.some((item) => item.id === previous) ? previous : "",
    );
    setAttempt(pending);
    setLoaded(true);
    selectDefault(local, mapped, latest?.document_id);
  }, [selectDefault, historyDocumentId]);

  useEffect(() => {
    alive.current = true;
    let canceled = false;
    void load()
      .catch((cause) => {
        if (!canceled) setError(submissionError(cause));
      })
      .finally(() => {
        if (!canceled) setTask(null);
      });
    return () => {
      canceled = true;
      alive.current = false;
    };
  }, [load, revision]);

  const run = async (kind: string, action: () => Promise<void>) => {
    if (operation.current) return;
    operation.current = true;
    setTask(kind);
    setError(undefined);
    try {
      await action();
    } catch (cause) {
      if (alive.current) setError(submissionError(cause));
    } finally {
      operation.current = false;
      if (alive.current) setTask(null);
    }
  };
  const labels = useCloudDocumentLabels(docs, categories);
  const selectedDoc = docs.find((doc) => doc.id === selected);
  const category = categories.find(
    (item) => String(item.id) === selectedDoc?.category,
  );
  const kp = Boolean(
    selectedDoc?.config.intern || category?.variant === "intern",
  );
  const linked = Boolean(
    current &&
    selectedDoc &&
    bindings[selectedDoc.id]?.serverDocumentId === current.document_id,
  );
  const { editorOpen, checkEditor } = useDocumentEditorOpen(
    loaded && linked ? selected : undefined,
  );
  const recipient = recipients.find((item) => item.id === recipientId);
  const retryAt = recipient?.retryAt;
  useEffect(() => {
    if (!retryAt) return;
    const delay = Date.parse(retryAt) - Date.now();
    if (delay <= 0) return;
    const timer = window.setTimeout(() => {
      setRecipients((items) => items.map((item) =>
        item.retryAt === retryAt ? { ...item, retryAt: undefined } : item));
    }, delay);
    return () => window.clearTimeout(timer);
  }, [retryAt]);
  const latestToRecipient = recipientSubmissionHistory(
    { documentId: current?.document_id ?? "", recipientId },
    history,
  ).slice(-1)[0];
  const active = history.some(
    (item) => item.recipientId === recipientId && item.status !== "reviewed",
  );
  const ongoing =
    attempt && ["uploaded", "uncertain", "unverified"].includes(attempt.state);
  const busy = task !== null;
  const historyHeading = useRef<HTMLHeadingElement>(null);
  const visibleHistory = loaded && (current || historyDocumentId) ? history : fallbackHistory;
  const setupHint = !loaded
    ? t(task === "load" ? "submission_student.readiness.loading" : "submission_student.readiness.load_failed")
    : kp ? t("submission_student.errors.kp_unsupported")
    : !docs.length ? t("submission_student.readiness.no_document")
    : !selectedDoc ? t("submission_student.choose_document")
    : !linked ? t("submission_student.link_first")
    : !recipients.length ? t("submission_student.no_recipients") : undefined;
  const blockers = [
    !online && t("submission_student.readiness.offline"),
    busy &&
      t(
        task === "load"
          ? "submission_student.readiness.loading"
          : "submission_student.readiness.busy",
      ),
    !busy && !loaded && t("submission_student.readiness.load_failed"),
    loaded && !selectedDoc && t(selected && docs.length
      ? "remote.selection_missing"
      : "submission_student.readiness.no_document"),
    editorOpen && t("submission_student.errors.editor_open"),
    loaded &&
      selectedDoc &&
      !category &&
      t("submission_student.readiness.unknown_category"),
    loaded && kp && t("submission_student.errors.kp_unsupported"),
    loaded && selectedDoc && !kp && !linked && t("submission_student.link_first"),
    loaded && active && t("submission_student.errors.active_submission"),
    loaded && !active && retryAt && Date.parse(retryAt) > Date.now() &&
      `${t("submission_student.errors.daily_limit")} ${retryMessage(retryAt)}`,
    loaded &&
      linked &&
      !recipients.length &&
      t("submission_student.no_recipients"),
    loaded &&
      linked &&
      recipients.length > 0 &&
      !recipient &&
      t("submission_student.readiness.recipient_required"),
  ].filter((message): message is string => Boolean(message));
  const prepare = () =>
    run("prepare", async () => {
      if (
        blockers.length ||
        !session ||
        !selectedDoc ||
        !current ||
        !category ||
        !recipient
      )
        return;
      if (kp) throw new Error("submission_error:kp_unsupported");
      if (await checkEditor(selectedDoc.id)) return;
      if (
        !(await confirm({
          title: t("submission_student.confirm_title", {
            title: labels.label(selectedDoc),
          }),
          confirmText: t("submission_student.submit"),
          desc: `${t("submission_student.recipient")}: ${recipient.name}. ${t("submission_student.confirm_description")}`,
        }))
      )
        return;
      await assertCurrent(session);
      if (await checkEditor(selectedDoc.id)) return;
      const artifact = await exportCloudArtifact(
        selectedDoc.id,
        session,
        current.document_id,
      );
      const model = await readSnapshot(artifact.file, {
        kind: "local",
        filename: "submission.hightex",
      });
      if (
        submissionDocumentProblems({
          title: model.document.title,
          profile: model.document.profile,
          chapters: model.chapters,
        }).length
      )
        throw new Error("submission_error:invalid_document");
      await assertCurrent(session);
      const prepared = await useIPC(
        "hightex",
      ).hightex.submission.workflow.prepare({
        recipientId: recipient.id,
        sessionId: session.sessionId,
        file: artifact.file,
        document: { ...artifact.document, profile: undefined },
        message: t("submission_student.commit_message"),
        expectedServerDocumentId: current.document_id,
        expectedCloudSha256: current.sha256 ?? null,
        replace: false,
      });
      await assertCurrent(session);
      setAttempt(prepared);
      await HighTexDB.getInstance().cacheCloudAcademic(selectedDoc.id, {
        ...artifact.academic,
        serverDocumentId: prepared.documentId,
      });
      setTask("submit");
      const result = await useIPC("hightex").hightex.submission.workflow.submit(
        session.sessionId,
      );
      await assertCurrent(session);
      setAttempt(result);
      await load();
      onUpdated();
    });
  const resume = (check: boolean) =>
    run(check ? "check" : "submit", async () => {
      if (!session) return;
      await assertCurrent(session);
      const result = check
        ? await useIPC("hightex").hightex.submission.workflow.reconcile(
            session.sessionId,
          )
        : await useIPC("hightex").hightex.submission.workflow.submit(
            session.sessionId,
          );
      await assertCurrent(session);
      setAttempt(result);
      await load();
      onUpdated();
    });
  const reassign = (item: SubmissionSummary, target: SubmissionRecipient) =>
    run("reassign", async () => {
      if (!session || !item.canReassign || !(await confirm({
        title: t("submission_student.reassign_title", { name: target.name }),
        desc: t("submission_student.reassign_description"),
        confirmText: t("submission_student.reassign"),
      }))) return;
      await assertCurrent(session);
      const api = useIPC("hightex").hightex.submission;
      const review = await api.context();
      if (!review.ok) throw new Error(`submission_error:${review.error.code}`);
      if (review.data.accountId !== session.accountId || review.data.serverUrl !== session.serverUrl)
        throw new Error("submission_error:session_changed");
      const result = await api.reassign({
        sessionId: review.data.sessionId,
        documentId: item.documentId,
        submissionId: item.id,
        recipientId: target.id,
      });
      await assertCurrent(session);
      if (!result.ok) throw new Error(`submission_error:${result.error.code}`);
      if (attempt?.submissionId === item.id && attempt.state === "unverified")
        await api.workflow.reconcile(session.sessionId);
      await load();
      onUpdated();
    });
  const canClose = attempt?.state === "unverified" ||
    (attempt?.state === "uncertain" && attempt.error === "check_history");
  const dismiss = () =>
    run("dismiss", async () => {
      if (!session || !attempt) return;
      await useIPC("hightex").hightex.submission.workflow.discard(session.sessionId, attempt.id);
      await load();
    });
  const discard = () =>
    run("discard", async () => {
      if (
        !session ||
        !(await confirm({
          title: t(canClose ? "submission_student.close_check" : "submission_student.discard_title"),
          destructive: true,
          confirmText: t(canClose ? "submission_student.close_check" : "submission_student.discard"),
          desc: t(canClose ? "submission_student.close_description" : "submission_student.discard_description"),
        }))
      )
        return;
      await assertCurrent(session);
      await useIPC("hightex").hightex.submission.workflow.discard(
        session.sessionId, canClose ? attempt?.id : undefined,
      );
      await load();
    });

  return (
    <section className="workspace-student grid min-w-0 items-start gap-5">
      <div className="workspace-compose min-w-0 space-y-4 rounded-xl bg-(--workspace-soft) p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <header className="min-w-0 flex-1 basis-44">
            <h2 className="text-base font-semibold tracking-tight">{t("submission_student.title")}</h2>
            <p className="mt-1 text-[13px] text-muted-foreground">
              {t("submission_student.description")}
            </p>
          </header>
          <div className="flex shrink-0 items-center gap-2">
            {visibleHistory && visibleHistory.length > 0 && (
              <Button
                size="sm"
                variant="secondary"
                className="submission-jump"
                onClick={() => {
                  historyHeading.current?.focus({ preventScroll: true });
                  historyHeading.current?.scrollIntoView({ block: "start" });
                }}
              >
                {t("submission_student.history_shortcut")} ({visibleHistory.length})
                <ArrowDown aria-hidden />
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              aria-label={t("submission_student.refresh_setup")}
              title={t("submission_student.refresh_setup")}
              onClick={() => void run("load", load)}
            >
              <RefreshCw
                className={`size-4 ${task === "load" ? "animate-spin" : ""}`}
              />
            </Button>
          </div>
        </div>
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {attempt && (
          <div
            className="space-y-3 rounded-lg bg-background p-4 wrap-anywhere"
            role="status"
          >
            <p className="font-medium flex items-center gap-2">
              {attempt.state === "submitted" && <Check className="size-4" />}
              <ParsedItalic text={attempt.title} />
            </p>
            {attempt.recipientName && (
              <p className="text-sm text-muted-foreground">
                {t("submission_student.recipient")}: {attempt.recipientName}
              </p>
            )}
            <p className="text-sm text-muted-foreground">
              {t(`submission_student.attempt.${attempt.state}`)}
            </p>
            {attempt.datesPending && (
              <p className="text-sm text-amber-700 dark:text-amber-300">{t("remote.dates_pending")}</p>
            )}
            {attempt.retryAt && (
              <p className="text-sm">{retryMessage(attempt.retryAt)}</p>
            )}
            {attempt.error &&
              !["submitted", "mismatch"].includes(attempt.state) && (
                <p className="text-sm">
                  {submissionError(
                    new Error(`submission_error:${attempt.error}`),
                  )}
                </p>
              )}
            <div className="flex flex-wrap gap-2">
              {attempt.state === "uploaded" && (
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() => void resume(false)}
                >
                  {task === "submit" && (
                    <LoaderCircle className="size-4 animate-spin" />
                  )}
                  {t("submission_student.retry")}
                </Button>
              )}
              {["uncertain", "unverified"].includes(attempt.state) && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void resume(true)}
                >
                  {task === "check" && (
                    <LoaderCircle className="size-4 animate-spin" />
                  )}
                  {t("submission_student.check")}
                </Button>
              )}
              {attempt.submissionId && attempt.state !== "purged" && (
                <Button asChild variant="outline" size="sm">
                  <Link
                    to={`/dashboard/submissions/${encodeURIComponent(attempt.documentId)}/${encodeURIComponent(attempt.submissionId)}`}
                  >
                    {t("submission_review.open_snapshot")}
                  </Link>
                </Button>
              )}
              {["rejected", "purged", "reassigned"].includes(attempt.state) && (
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => void dismiss()}>
                  {t("remote.close_notice")}
                </Button>
              )}
              {(attempt.state === "uploaded" || canClose) && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => void discard()}
                >
                  {t(canClose ? "submission_student.close_check" : "submission_student.discard")}
                </Button>
              )}
            </div>
          </div>
        )}
        {!ongoing && (
          <>
            <button
              type="button"
              data-submission-setup-open
              className="submission-selection grid w-full min-w-0 gap-3 rounded-lg bg-background p-4 text-left transition-colors disabled:opacity-60"
              disabled={busy}
              onClick={() => setSetupOpen(true)}
            >
              <span data-submission-summary-document>
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <BookOpen className="size-3.5" />
                  {t("submission_student.document")}
                </span>
                <span className="mt-1 block text-sm font-medium [overflow-wrap:anywhere]">
                  {selectedDoc ? (
                    <ParsedItalic text={labels.label(selectedDoc)} />
                  ) : (
                    t("submission_student.choose_document")
                  )}
                </span>
              </span>
              <span data-submission-summary-recipient>
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <UserRound className="size-3.5" />
                  {t("submission_student.recipient")}
                </span>
                <span className="mt-1 block text-sm font-medium [overflow-wrap:anywhere]">
                  {recipient
                    ? recipient.name
                    : t("submission_student.choose_recipient")}
                </span>
              </span>
              <span className="workspace-highlight flex items-center justify-between border-t pt-3 text-[13px] font-semibold">
                {t("submission_student.setup")}
                <ChevronRight className="size-4" />
              </span>
            </button>
            <div
              id="submission-readiness"
              role="status"
              className="space-y-3 py-1 text-sm"
            >
              <div className="flex items-start gap-2">
                <span
                  className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full ${blockers.length ? "bg-[var(--workspace-warning-soft)] text-[var(--workspace-warning)]" : "bg-[var(--workspace-success-soft)] text-[var(--workspace-success)]"}`}
                >
                  {blockers.length ? (
                    <CircleAlert className="size-3.5" />
                  ) : (
                    <Check className="size-3.5" />
                  )}
                </span>
                <div className="min-w-0 space-y-1">
                  <p className="font-medium">
                    {t(
                      blockers.length
                        ? "submission_student.readiness.blocked"
                        : "submission_student.readiness.ready",
                    )}
                  </p>
                  {blockers.length > 0 && (
                    <ul className="space-y-1 text-xs leading-relaxed text-muted-foreground">
                      {blockers.map((message) => (
                        <li key={message}>{message}</li>
                      ))}
                    </ul>
                  )}
                  {editorOpen && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => void run("check-editor", async () => {
                        await checkEditor(selected);
                      })}
                    >
                      <RefreshCw />
                      {t("submission_student.check_editor")}
                    </Button>
                  )}
                  {loaded && !docs.length && (
                    <Link className="workspace-link inline-block underline underline-offset-4" to="/dashboard/projects/local">
                      {t("workspace.back_documents")}
                    </Link>
                  )}
                  {loaded && selectedDoc && !kp && !linked && (
                    <Link
                      className="inline-block underline underline-offset-4"
                      to="/dashboard/projects/cloud"
                      state={{ localDocumentId: selected }}
                    >
                      {t("submission_student.open_cloud")}
                    </Link>
                  )}
                </div>
              </div>
              {loaded &&
                selectedDoc &&
                linked &&
                session &&
                current &&
                category &&
                recipient && (
                  <SubmissionDocumentCheck
                    key={`${session.sessionId}:${selectedDoc.id}:${recipient.id}:${current.sha256}`}
                    documentId={selectedDoc.id}
                    category={category}
                    session={session}
                    serverDocumentId={current.document_id}
                    recipientId={recipient.id}
                    disabled={busy || !online || editorOpen}
                  />
                )}
            </div>
            <div className="space-y-2">
              {linked && latestToRecipient && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="w-full"
                  disabled={busy}
                  onClick={() => setCompareOpen(true)}
                >
                  {t("mentoring.compare")}
                </Button>
              )}
              <Button
                size="sm"
                className="workspace-primary w-full"
                disabled={blockers.length > 0}
                aria-describedby="submission-readiness"
                title={blockers.join(" ")}
                onClick={() => void prepare()}
              >
                {busy ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : (
                  <Send className="size-4" />
                )}
                {t(
                  task === "submit"
                    ? "submission_student.submitting"
                    : task === "prepare"
                      ? "submission_student.preparing"
                      : "submission_student.submit",
                )}
              </Button>
            </div>
            <Dialog open={setupOpen} onOpenChange={setSetupOpen}>
              <DialogContent
                data-submission-setup
                className="workspace-dialog max-h-[85dvh] overflow-y-auto sm:max-w-lg"
              >
                <DialogHeader>
                  <DialogTitle>{t("submission_student.setup_title")}</DialogTitle>
                  <DialogDescription>
                    {t("submission_student.setup_description")}
                  </DialogDescription>
                </DialogHeader>
                <div className="min-w-0 space-y-4">
                  <div className="min-w-0 space-y-2">
                    <label
                      htmlFor="submission-document"
                      className="text-sm font-medium"
                    >
                      {t("submission_student.document")}
                    </label>
                    <CloudDocumentPicker
                      id="submission-document"
                      documents={docs}
                      details={labels.details}
                      selected={selectedDoc}
                      onChange={setSelected}
                      disabled={busy}
                      placeholder={t("submission_student.choose_document")}
                    />
                  </div>
                  <div className="min-w-0 space-y-2">
                    <label
                      htmlFor="submission-recipient"
                      className="text-sm font-medium"
                    >
                      {t("submission_student.recipient")}
                    </label>
                    <Select
                      value={recipientId}
                      onValueChange={setRecipientId}
                      disabled={busy || !linked || !recipients.length}
                    >
                      <SelectTrigger
                        id="submission-recipient"
                        className="w-full min-w-0"
                      >
                        <SelectValue
                          placeholder={t("submission_student.choose_recipient")}
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {recipients.map((target) => (
                          <SelectItem key={target.id} value={target.id}>
                            {target.name}
                            {Object.values(target.roles).length
                              ? ` · ${Object.values(target.roles).join(", ")}`
                              : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {setupHint && <div role="status" className="text-sm leading-relaxed text-muted-foreground">
                    <p>{setupHint}</p>
                    {loaded && !docs.length && <Link className="workspace-link underline" to="/dashboard/projects/local">
                      {t("workspace.back_documents")}
                    </Link>}
                    {loaded && selectedDoc && !kp && !linked && (
                      <Link className="workspace-link underline" to="/dashboard/projects/cloud" state={{ localDocumentId: selected }}>
                        {t("submission_student.open_cloud")}
                      </Link>
                    )}
                  </div>}
                  <Disclosure label={t("submission_student.storage_rules")}
                    contentClassName="space-y-1 pt-2 text-xs leading-relaxed text-muted-foreground">
                    <p>{t("submission_student.archive_policy")}</p>
                    <p>{t("submission_student.version_limit")}</p>
                  </Disclosure>
                </div>
                <DialogFooter>
                  <Button
                    size="sm"
                    className="workspace-primary"
                    data-submission-setup-done
                    onClick={() => setSetupOpen(false)}
                  >
                    {t("submission_student.setup_done")}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        )}
      </div>
      {visibleHistory && (
        <div className="submission-history min-w-0 space-y-3">
          <h2 ref={historyHeading} tabIndex={-1} className="submission-heading scroll-mt-3">
            {t("submission_review.student_history")}
            <span>{visibleHistory.length}</span>
          </h2>
          <SubmissionHistoryList
            audience="student"
            items={visibleHistory}
            renderAction={(item) => loaded && item.canReassign && (
              <div className="mx-4 mb-3 space-y-2 border-t pt-3">
                <p className="text-sm text-muted-foreground">
                  {t(recipients.length ? "submission_student.reassign_hint" : "submission_student.no_recipients")}
                </p>
                <div className="flex flex-wrap gap-2">
                  {recipients.map((target) => {
                    const pending = history.some((other) =>
                      other.recipientId === target.id && other.status !== "reviewed");
                    return (
                      <Button
                        key={target.id}
                        size="sm"
                        variant="outline"
                        className="h-auto max-w-full whitespace-normal"
                        disabled={!online || busy || pending}
                        onClick={() => void reassign(item, target)}
                      >
                        {target.name}{pending && ` · ${t("submission_student.recipient_busy")}`}
                      </Button>
                    );
                  })}
                </div>
              </div>
            )}
          />
        </div>
      )}
      {selectedDoc && linked && latestToRecipient && (
        <LocalSubmissionComparison
          key={`${selectedDoc.id}:${latestToRecipient.id}`}
          open={compareOpen}
          onOpenChange={setCompareOpen}
          documentId={selectedDoc.id}
          previous={latestToRecipient}
        />
      )}
    </section>
  );
};

const submissionError = (cause: unknown) => {
  const code =
    getCloudErrorCode(cause) ??
    (cause instanceof Error
      ? /(?:submission_error|cloud_error):([a-zA-Z0-9_]+)/.exec(
          cause.message,
        )?.[1]
      : undefined);
  const known = [
    "active_submission",
    "daily_limit",
    "pull_required",
    "invalid_document",
    "invalid_recipient",
    "recipient_required",
    "not_linked",
    "busy",
    "pending_attempt",
    "check_history",
    "cloud_changed",
    "cloud_conflict",
    "kp_unsupported",
    "editor_open",
    "forbidden",
    "not_authenticated",
    "session_changed",
    "integrity_failed",
    "not_found",
    "invalid_response",
    "request_failed",
    "pending_missing",
    "academic_changed",
    "academic_invalid",
    "academic_scope",
  ] as const;
  const matched = known.find((item) => item === code) ?? "request_failed";
  return t(`submission_student.errors.${matched}`);
};
