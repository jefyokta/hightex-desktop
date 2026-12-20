import { useEffect, useState } from "react";
import { useIPC } from "@/hooks/use-ipc";
import { useOnline } from "@/hooks/use-online";
import { readLocalSubmissionHistory } from "@/review/local-submission-history";

export function useLocalSubmissions(documentId: string, enabled: boolean) {
  const online = useOnline();
  const [history, setHistory] = useState<Awaited<ReturnType<typeof readLocalSubmissionHistory>>>();
  const [error, setError] = useState<"unlinked" | "failed">();
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    setHistory(undefined);
    setError(undefined);
    if (!enabled || !online) return;
    let active = true;
    const invalidate = () => {
      active = false;
      setHistory(undefined);
      setRevision(v => v + 1);
    };
    const session = useIPC("session").session?.onChange?.(invalidate);
    const workspace = useIPC("workspaces").workspaces?.onChange?.(invalidate);
    void readLocalSubmissionHistory(documentId, useIPC("hightex").hightex)
      .then(result => { if (active) setHistory(result); })
      .catch(cause => {
        if (active) setError(cause instanceof Error && cause.message === "submission_error:unlinked"
          ? "unlinked" : "failed");
      });
    return () => {
      active = false;
      session?.();
      workspace?.();
    };
  }, [documentId, enabled, online, revision]);
  return { history: enabled && online ? history : undefined, failed: !!error || !online,
    unlinked: enabled && error === "unlinked",
    retry: () => setRevision(v => v + 1) };
}
