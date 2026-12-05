import { useIPC } from "@/hooks/use-ipc";
import { getCloudErrorCode } from "../../../sharable-types/cloud-error";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, LoaderCircle, RefreshCw, Send } from "lucide-react";
import { HighTexDB } from "@/editor/storage/hightex-db";
import { exportCloudArtifact } from "@/cloud/academic-data";
import { readSnapshot } from "@/review/snapshot-reader";
import { confirm } from "@/utils/confirm";
import { ParsedItalic } from "@/utils/parse-italic";
import { t } from "@/utils/lang";
import { useOnline } from "@/hooks/use-online";
import { Button } from "../ui/button";
import { Alert, AlertDescription } from "../ui/alert";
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
  const [selected, setSelected] = useState("");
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

  const assertCurrent = async (context: CloudSession) => {
    if (
      !alive.current ||
      (await useIPC("hightex").hightex.cloud.context()).sessionId !==
        context.sessionId
    )
      throw new Error("submission_error:session_changed");
  };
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
    if (latest) {
      const review = await useIPC("hightex").hightex.submission.context();
      if (!review.ok) throw new Error(`submission_error:${review.error.code}`);
      const response = await useIPC("hightex").hightex.submission.history({
        sessionId: review.data.sessionId,
        documentId: latest.document_id,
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
    setSelected((previous) =>
      local.some((doc) => doc.id === previous)
        ? previous
        : (local.find(
            (doc) => mapped[doc.id]?.serverDocumentId === latest?.document_id,
          )?.id ??
          local[0]?.id ??
          ""),
    );
  }, []);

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
  const recipient = recipients.find((item) => item.id === recipientId);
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
  const blockers = [
    !online && t("submission_student.readiness.offline"),
    busy &&
      t(
        task === "load"
          ? "submission_student.readiness.loading"
          : "submission_student.readiness.busy",
      ),
    !busy && !loaded && t("submission_student.readiness.load_failed"),
    loaded && !selectedDoc && t("submission_student.readiness.no_document"),
    loaded &&
      selectedDoc &&
      !category &&
      t("submission_student.readiness.unknown_category"),
    loaded && kp && t("submission_student.errors.kp_unsupported"),
    loaded && selectedDoc && !linked && t("submission_student.link_first"),
    loaded && active && t("submission_student.errors.active_submission"),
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
      if (await useIPC("editor").editor.has(selectedDoc.id))
        throw new Error("submission_error:editor_open");
      if (
        !(await confirm({
          title: t("submission_student.confirm_title"),
          desc: `${t("submission_student.recipient")}: ${recipient.name}. ${t("submission_student.confirm_description")}`,
        }))
      )
        return;
      await assertCurrent(session);
      if (await useIPC("editor").editor.has(selectedDoc.id))
        throw new Error("submission_error:editor_open");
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
  const discard = () =>
    run("discard", async () => {
      if (
        !session ||
        !(await confirm({
          title: t("submission_student.discard_title"),
          desc: t("submission_student.discard_description"),
        }))
      )
        return;
      await assertCurrent(session);
      await useIPC("hightex").hightex.submission.workflow.discard(
        session.sessionId,
      );
      await load();
    });

  return (
    <section className="space-y-5">
      <div className="rounded-2xl bg-neutral-50 p-5 dark:bg-neutral-900 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Send className="size-5" />
            </div>
            <div>
              <h2 className="font-semibold">{t("submission_student.title")}</h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {t("submission_student.description")}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            aria-label={t("submission_review.refresh")}
            onClick={() => void run("load", load)}
          >
            <RefreshCw
              className={`size-4 ${task === "load" ? "animate-spin" : ""}`}
            />
          </Button>
        </div>
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {attempt && (
          <div
            className="rounded-xl border bg-background p-4 space-y-3"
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
              {attempt.submissionId && (
                <Button asChild variant="outline" size="sm">
                  <Link
                    to={`/dashboard/submissions/${encodeURIComponent(attempt.documentId)}/${encodeURIComponent(attempt.submissionId)}`}
                  >
                    {t("submission_review.open_snapshot")}
                  </Link>
                </Button>
              )}
              {attempt.state === "uploaded" && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => void discard()}
                >
                  {t("submission_student.discard")}
                </Button>
              )}
            </div>
          </div>
        )}
        {!ongoing && (
          <>
            <div className="space-y-2">
              <label
                htmlFor="submission-document"
                className="text-sm font-medium"
              >
                {t("submission_student.document")}
              </label>
              <Select
                value={selected}
                onValueChange={setSelected}
                disabled={busy || !docs.length}
              >
                <SelectTrigger
                  id="submission-document"
                  className="w-full bg-white dark:bg-neutral-950"
                >
                  <SelectValue
                    placeholder={t("submission_student.choose_document")}
                  />
                </SelectTrigger>
                <SelectContent>
                  {docs.map((doc) => (
                    <SelectItem key={doc.id} value={doc.id}>
                      <ParsedItalic
                        text={doc.title || t("common.untitled_document")}
                      />
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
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
                  className="w-full bg-white dark:bg-neutral-950"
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
            <p className="text-xs text-muted-foreground">
              {t("submission_student.archive_policy")}
            </p>
            <Button
              size="sm"
              variant="outline"
              disabled={busy || !linked || !latestToRecipient}
              onClick={() => setCompareOpen(true)}
            >
              {t("mentoring.compare")}
            </Button>
            <p className="text-xs text-muted-foreground">
              {t("submission_student.version_limit")}
            </p>
            <Button
              size="sm"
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
            <div
              id="submission-readiness"
              role="status"
              className="rounded-xl border bg-background p-3 text-sm"
            >
              <p className="font-medium">
                {t(
                  blockers.length
                    ? "submission_student.readiness.blocked"
                    : "submission_student.readiness.ready",
                )}
              </p>
              {blockers.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
                  {blockers.map((message) => (
                    <li key={message}>{message}</li>
                  ))}
                </ul>
              )}
              {loaded && selectedDoc && !linked && (
                <Link
                  className="mt-2 inline-block underline underline-offset-4"
                  to="/dashboard/projects/cloud"
                >
                  {t("submission_student.open_cloud")}
                </Link>
              )}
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
                    disabled={busy || !online}
                  />
                )}
            </div>
          </>
        )}
      </div>
      {((loaded && current) || fallbackHistory !== undefined) && (
        <div className="space-y-3">
          <h2 className="text-sm font-medium">
            {t("submission_review.student_history")}
          </h2>
          <SubmissionHistoryList
            items={loaded && current ? history : (fallbackHistory ?? [])}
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
