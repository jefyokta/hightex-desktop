import { useEffect, useState } from "react";
import { onWorkspaceChange } from "@/workspaces/editor/identity";
import { editorCloud } from "@/workspaces/editor/cloud";
import { useOnline } from "@/hooks/use-online";

export function useLocalSubmissions(documentId: string, enabled: boolean) {
  const online = useOnline();
  const [history, setHistory] = useState<Awaited<ReturnType<typeof editorCloud.history>>>();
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
    const stop = onWorkspaceChange(invalidate);
    void editorCloud.history(documentId)
      .then(result => { if (active) setHistory(result); })
      .catch(cause => {
        if (active) setError(cause instanceof Error && cause.message === "submission_error:unlinked"
          ? "unlinked" : "failed");
      });
    return () => {
      active = false;
      stop();
    };
  }, [documentId, enabled, online, revision]);
  return { history: enabled && online ? history : undefined, failed: !!error || !online,
    unlinked: enabled && error === "unlinked",
    retry: () => setRevision(v => v + 1) };
}
