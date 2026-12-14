import { useIPC } from "@/hooks/use-ipc";
import { useAppLanguage } from "@/hooks/use-app-language";
import { Page } from "@/components/dashboard/page";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { FolderOpen, LoaderCircle, RefreshCw } from "lucide-react";
import { useUser } from "@/hooks/use-user";
import { useOnline } from "@/hooks/use-online";
import {
  readSnapshot,
  SnapshotReadError,
  type SnapshotReadModel,
} from "@/review/snapshot-reader";
import { snapshotCache } from "@/review/snapshot-cache";
import { t } from "@/utils/lang";
import { LoginGate } from "../login-gate";
import { Button } from "../ui/button";
import { Alert, AlertDescription } from "../ui/alert";
import { SubmissionSnapshotViewer } from "./snapshot-viewer";
import { AdvisorSubmissions } from "./advisor-submissions";
import { StudentSubmission } from "./student-submission";
import { useWorkspaces } from "@/hooks/use-workspaces";
import { useSubmissionOverview } from "@/context/submission-overview-context";

export const SubmissionListView = () => {
  useAppLanguage();
  const { user } = useUser();
  const overview = useSubmissionOverview();
  const online = useOnline();
  const { state } = useWorkspaces();
  const local =
    !state ||
    state.profiles.find((profile) => profile.id === state.activeId)?.type ===
      "local";
  const [result, setResult] = useState<SubmissionList>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [snapshot, setSnapshot] = useState<SnapshotReadModel>();
  const [opening, setOpening] = useState(false);
  const [revision, setRevision] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const localRequest = useRef(0);

  useEffect(() => {
    if (overview) {
      if (overview.result) snapshotCache.useSession(overview.result.session);
      else snapshotCache.clear();
      setResult(overview.result);
      setLoading(overview.loading);
      setError(
        overview.error
          ? t(`submission_review.errors.${overview.error}`)
          : undefined,
      );
      return;
    }
    let canceled = false;
    setResult(undefined);
    setError(undefined);
    snapshotCache.clear();
    if (local || !user || !online) {
      setLoading(false);
      return;
    }
    setLoading(true);
    void useIPC("hightex")
      .hightex.submission.list()
      .then((response) => {
        if (canceled) return;
        if (response.ok) {
          snapshotCache.useSession(response.data.session);
          setResult(response.data);
        } else setError(t(`submission_review.errors.${response.error.code}`));
      })
      .catch(() => {
        if (!canceled) setError(t("submission_review.errors.request_failed"));
      })
      .finally(() => {
        if (!canceled) setLoading(false);
      });
    return () => {
      canceled = true;
      snapshotCache.clear();
    };
  }, [
    local,
    user,
    online,
    revision,
    overview?.result,
    overview?.loading,
    overview?.error,
  ]);

  const refresh = () => {
    setRevision((value) => value + 1);
    void overview?.refresh();
  };

  useEffect(
    () => () => {
      localRequest.current++;
    },
    [],
  );

  const openFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const request = ++localRequest.current;
    setOpening(true);
    setError(undefined);
    try {
      if (file.size > 64 * 1024 * 1024)
        throw new SnapshotReadError("too_large");
      const model = await readSnapshot(
        new Uint8Array(await file.arrayBuffer()),
        { kind: "local", filename: file.name },
      );
      if (request === localRequest.current) setSnapshot(model);
    } catch (error) {
      if (request === localRequest.current)
        setError(
          t(
            `submission_review.errors.${error instanceof SnapshotReadError ? error.code : "invalid_archive"}`,
          ),
        );
    } finally {
      if (request === localRequest.current) setOpening(false);
    }
  };

  if (local || !user) return <LoginGate />;

  if (snapshot)
    return (
      <SubmissionSnapshotViewer
        key={snapshot.sha256}
        snapshot={snapshot}
        onBack={() => setSnapshot(undefined)}
      />
    );

  return (
    <main data-tour="submission-page" className="min-w-0 w-full">
      <Page
        tone="ink"
        className="submission-page"
        title={t(
          result?.audience === "advisor"
            ? "mentoring.title"
            : "submission_review.title",
        )}
        description={t(
          result?.audience === "advisor"
            ? "mentoring.description"
            : "submission_review.description",
        )}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".hightex"
              className="hidden"
              onChange={openFile}
            />
            <Button
              size="sm"
              variant="outline"
              disabled={opening}
              onClick={() => fileRef.current?.click()}
            >
              {opening ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <FolderOpen className="size-4" />
              )}
              {t("submission_review.open_file")}
            </Button>
            {user && (
              <Button
                size="sm"
                variant="outline"
                disabled={!online || loading}
                onClick={refresh}
              >
                <RefreshCw
                  className={`size-4 ${loading ? "animate-spin" : ""}`}
                />
                {t("submission_review.refresh")}
              </Button>
            )}
          </div>
        }
      >
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {user &&
          online &&
          (result?.audience === "student" ||
            user.roles.some((role) => role.name === "student")) && (
            <StudentSubmission
              key={`${user.id}:${online}`}
              revision={revision}
              fallbackHistory={
                result?.audience === "student" ? result.items : undefined
              }
              onUpdated={refresh}
            />
          )}
        {!user ? (
          <LoginGate />
        ) : !online ? (
          <Alert variant="warning">
            <AlertDescription>{t("submission_review.offline")}</AlertDescription>
          </Alert>
        ) : loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((key) => (
              <div
                key={key}
                className="h-24 motion-safe:animate-pulse rounded-xl bg-muted"
              />
            ))}
          </div>
        ) : (
          result?.audience === "advisor" && (
            <AdvisorSubmissions key={user.id} revision={revision} />
          )
        )}
      </Page>
    </main>
  );
};
