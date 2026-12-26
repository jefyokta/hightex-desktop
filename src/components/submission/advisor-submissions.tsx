import { useIPC } from "@/hooks/use-ipc";
import { ParsedItalic } from "@/utils/parse-italic";
import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Users } from "lucide-react";
import { t } from "@/utils/lang";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { SubmissionHistoryList } from "./history-list";
import { advisorSubmissionWork } from "@/review/advisor-work";

export const AdvisorSubmissions = ({ revision = 0 }: { revision?: number }) => {
  const [directory, setDirectory] = useState<AdvisorDirectory>();
  const [search, setSearch] = useState("");
  const [studentId, setStudentId] = useState("");
  const [documentId, setDocumentId] = useState("");
  const [history, setHistory] = useState<SubmissionHistory>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [opening, setOpening] = useState(false);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const request = useRef(0);
  const operation = useRef(false);

  useEffect(() => {
    const generation = ++request.current;
    setDirectory(undefined);
    setStudentId("");
    setHistory(undefined);
    setError(undefined);
    setLoading(true);
    setOpening(false);
    setDirectoryOpen(false);
    void useIPC("hightex")
      .hightex.submission.advisor.directory()
      .then((response) => {
        if (generation !== request.current) return;
        if (response.ok) setDirectory(response.data);
        else setError(t(`submission_review.errors.${response.error.code}`));
      })
      .catch(() => {
        if (generation === request.current)
          setError(t("submission_review.errors.request_failed"));
      })
      .finally(() => {
        if (generation === request.current) setLoading(false);
      });
    return () => {
      // Invalidate late directory responses when this effect ends.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      request.current++;
    };
  }, [revision]);

  const openHistory = async (target: string) => {
    if (!directory || !studentId || operation.current || !target.trim()) return;
    operation.current = true;
    const generation = ++request.current;
    setOpening(true);
    setError(undefined);
    setHistory(undefined);
    setDocumentId(target);
    try {
      const response = await useIPC(
        "hightex",
      ).hightex.submission.advisor.history({
        sessionId: directory.session.sessionId,
        studentId,
        documentId: target.trim(),
      });
      if (generation !== request.current) return;
      if (response.ok) {
        setHistory(response.data);
        const remembered = {
          id: response.data.documentId,
          title: response.data.title ?? "",
        };
        setDirectory(
          (previous) =>
            previous && {
              ...previous,
              students: previous.students.map((student) =>
                student.id !== studentId
                  ? student
                  : {
                      ...student,
                      documents: [
                        ...student.documents.filter(
                          (doc) => doc.id !== remembered.id,
                        ),
                        remembered,
                      ],
                    },
              ),
            },
        );
      } else setError(t(`submission_review.errors.${response.error.code}`));
    } catch {
      if (generation === request.current)
        setError(t("submission_review.errors.request_failed"));
    } finally {
      operation.current = false;
      if (generation === request.current) setOpening(false);
    }
  };
  const openDirectory = () => {
    request.current++;
    setSearch("");
    setDirectoryOpen(true);
    setError(undefined);
    const next =
      directory?.students.find((item) => item.id === studentId)?.id ??
      directory?.students[0]?.id ??
      "";
    if (next !== studentId) {
      setStudentId(next);
      setDocumentId("");
      setHistory(undefined);
    }
  };
  const query = search.trim().toLocaleLowerCase();
  const students = directory?.students.filter(item =>
    !query || `${item.name} ${item.nim ?? ""}`.toLocaleLowerCase().includes(query),
  );
  const student = students?.find(item => item.id === studentId);
  const queue = directory && advisorSubmissionWork(directory);
  return (
    <section className="min-w-0 space-y-5">
      <div className="workspace-inverse flex flex-wrap items-center gap-4 rounded-xl p-5">
        <div className="min-w-0 flex-1 basis-56">
          <h2 className="workspace-highlight flex items-center gap-2 font-semibold">
            <Users className="size-4" />
            {t("submission_advisor.students")}
            {directory && <span className="tabular-nums">{directory.students.length}</span>}
          </h2>
          <p className="mt-1 text-[13px] leading-relaxed text-neutral-300">
            {t("submission_advisor.students_description")}
          </p>
        </div>
        <Button
          className="workspace-primary"
          data-advisor-directory-open
          disabled={!directory || loading}
          onClick={openDirectory}
        >
          {t("submission_advisor.history")}
        </Button>
      </div>
      {error && !directoryOpen && (
        <p role="alert" className="text-sm text-destructive">{error}</p>
      )}
      <div className="min-w-0 space-y-3">
        <h2 className="submission-heading">
          {t("submission_review.advisor_queue")}
          {queue && <span>{queue.length}</span>}
        </h2>
        {loading ? (
          <div className="h-24 motion-safe:animate-pulse rounded-xl bg-muted" />
        ) : queue && (
          <SubmissionHistoryList
            audience="advisor"
            items={queue}
            readyRevisionSubmissionIds={directory?.readyRevisionSubmissionIds}
          />
        )}
      </div>
      <Dialog
        open={directoryOpen}
        onOpenChange={(open) => {
          setDirectoryOpen(open);
          if (!open) {
            request.current++;
            setOpening(false);
          }
        }}
      >
        <DialogContent
          data-advisor-history-dialog
          className="max-h-[85dvh] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden sm:max-w-4xl!"
        >
          <DialogHeader>
            <DialogTitle>{t("submission_advisor.students")}</DialogTitle>
            <DialogDescription>
              {t("submission_advisor.students_description")}
            </DialogDescription>
          </DialogHeader>
          <div className="grid min-h-0 min-w-0 auto-rows-max content-start items-start gap-4 overflow-y-auto overscroll-contain p-1 md:grid-cols-[15rem_minmax(0,1fr)]">
            {error && (
              <p role="alert" className="col-span-full text-sm text-destructive">
                {error}
              </p>
            )}
            {directory && !directory.students.length && (
              <p className="text-sm text-muted-foreground">
                {t("submission_advisor.no_students")}
              </p>
            )}
            <div className="max-h-44 space-y-1 overflow-y-auto rounded-xl bg-muted p-2 empty:hidden md:sticky md:top-0 md:max-h-[50vh]">
              {directory && directory.students.length > 1 && (
                <Input
                  type="search"
                  value={search}
                  disabled={opening}
                  aria-label={t("submission_advisor.search_students")}
                  placeholder={t("submission_advisor.search_students")}
                  onChange={event => setSearch(event.target.value)}
                  className="sticky top-0 mb-2 bg-background"
                />
              )}
              {query && students?.length === 0 && (
                <p role="status" className="p-2 text-xs text-muted-foreground">
                  {t("submission_advisor.no_matches")}
                </p>
              )}
              {students?.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  data-advisor-student={item.id}
                  aria-pressed={studentId === item.id}
                  className={`flex w-full flex-wrap items-center justify-between gap-2 rounded-lg p-3 text-left transition-colors [overflow-wrap:anywhere] ${studentId === item.id ? "bg-background" : "hover:bg-accent"}`}
                  disabled={opening}
                  onClick={() => {
                    request.current++;
                    setStudentId(item.id);
                    setSearch("");
                    setDocumentId("");
                    setHistory(undefined);
                    setError(undefined);
                  }}
                >
                  <span className="min-w-0 space-y-1">
                    <span className="block font-semibold">{item.name}</span>
                    {item.nim && (
                      <span className="block text-sm text-muted-foreground">
                        {item.nim}
                      </span>
                    )}
                  </span>
                  <Badge variant="secondary">
                    {t(`submission_advisor.${item.advisorRole}`)}
                  </Badge>
                </button>
              ))}
            </div>
            {student && (
              <div className="min-w-0 space-y-3">
                <h3 className="text-sm font-medium">
                  {t("submission_advisor.student_history", {
                    name: student.name,
                  })}
                </h3>
                <div className="flex flex-wrap gap-2">
                  {student.documents.map((doc) => (
                    <Button
                      key={doc.id}
                      className="h-auto w-full justify-start py-2 text-left whitespace-normal [overflow-wrap:anywhere]"
                      size="sm"
                      variant="outline"
                      disabled={opening}
                      aria-current={history?.documentId === doc.id ? "true" : undefined}
                      onClick={() => void openHistory(doc.id)}
                    >
                      <ParsedItalic text={doc.title || doc.id} />
                    </Button>
                  ))}
                </div>
                <p className="text-sm text-muted-foreground">
                  {t("submission_advisor.document_hint")}
                </p>
                <form
                  className="flex flex-wrap items-end gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void openHistory(documentId);
                  }}
                >
                  <div className="min-w-40 flex-1 space-y-2">
                    <label
                      htmlFor="advisor-document"
                      className="text-sm font-medium"
                    >
                      {t("submission_advisor.document_id")}
                    </label>
                    <Input
                      id="advisor-document"
                      value={documentId}
                      disabled={opening}
                      onChange={(event) => {
                        setDocumentId(event.target.value);
                        setHistory(undefined);
                      }}
                    />
                  </div>
                  <Button
                    type="submit"
                    size="sm"
                    variant="outline"
                    disabled={opening || !documentId.trim()}
                  >
                    {opening && (
                      <LoaderCircle className="size-4 animate-spin" />
                    )}
                    {t("submission_advisor.open_history")}
                  </Button>
                </form>
                {history && <SubmissionHistoryList audience="advisor" items={history.items} />}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button
              size="sm"
              className="workspace-primary"
              data-advisor-directory-done
              onClick={() => setDirectoryOpen(false)}
            >
              {t("common.close")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
};
