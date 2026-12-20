import { useEffect, useState } from "react";
import { toast } from "sonner";
import { HighTexDB } from "@/editor/storage/hightex-db";
import { useIPC } from "@/hooks/use-ipc";
import type { SnapshotReadModel } from "@/review/snapshot-reader";
import { HighTexImporter } from "@/utils/import-v2";
import { t } from "@/utils/lang";
import { editorChapterPath } from "@/workspaces/editor-navigation";
import { Button } from "../ui/button";
import { NativeSelect } from "../ui/native-select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { LocalSubmissionComparison } from "./local-submission-comparison";

async function linkedDrafts(state: AdvisorReviewState) {
  const { cloud, submission } = useIPC("hightex").hightex;
  const session = await cloud.context();
  const drafts = await HighTexDB.getMainDocuments();
  const links = await Promise.all(drafts.map(doc => cloud.binding(session.sessionId, doc.id)));
  const current = await submission.context();
  if (!current.ok || current.data.sessionId !== state.session.sessionId ||
    session.serverUrl !== state.session.serverUrl || session.accountId !== state.session.accountId ||
    (await cloud.context()).sessionId !== session.sessionId) throw Error("session_changed");
  return drafts.filter((doc, i) => {
    const link = links[i];
    return link?.serverDocumentId === state.submission.documentId && link.localDocumentId === doc.id &&
      link.accountId === session.accountId && link.serverUrl === session.serverUrl;
  }).sort((a,b) => Number(new Date(b.updatedAt ?? 0)) - Number(new Date(a.updatedAt ?? 0)));
}

export function RevisionWork({ state, snapshot }: { state: AdvisorReviewState; snapshot: SnapshotReadModel }) {
  const [drafts, setDrafts] = useState<HighTexDocument[]>([]);
  const [id, setId] = useState("");
  const [compare, setCompare] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void linkedDrafts(state).then(items => {
      if (live) {
        setDrafts(items);
        setId(items[0]?.id ?? "");
      }
    }).catch(() => { if (live) toast.error(t("guidance_card.unavailable")); });
    return () => { live = false; };
  }, [state]);

  const open = async (copy: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      const { editor } = useIPC("editor");
      if (copy) {
        const file = new File([new Uint8Array(snapshot.originalFile())], "submission.hightex");
        const importer = await HighTexImporter.create(file, "");
        const current = await useIPC("hightex").hightex.submission.context();
        if (!current.ok || current.data.sessionId !== state.session.sessionId) throw Error("session_changed");
        const doc = await importer.import("copy");
        setConfirm(false);
        await editor.open(doc.id);
      } else {
        if (!(await linkedDrafts(state)).some(doc => doc.id === id)) throw Error("unlinked");
        await editor.open(id, undefined, editorChapterPath(id, "1") + "?guidance=" + encodeURIComponent(state.submission.id));
      }
    } catch {
      toast.error(t("dashboard.action_failed"));
    } finally {
      setBusy(false);
    }
  };
  return <div className="flex flex-wrap gap-2">
    {drafts.length > 1 && <NativeSelect value={id} onChange={e => setId(e.target.value)}>
      {drafts.map(doc => <option key={doc.id} value={doc.id}>{doc.title} · {doc.id}</option>)}
    </NativeSelect>}
    {id && <>
      <Button size="sm" disabled={busy} onClick={() => void open(false)}>{t("guidance_card.work")}</Button>
      <Button variant="outline" size="sm" onClick={() => setCompare(true)}>{t("mentoring.compare")}</Button>
      <LocalSubmissionComparison open={compare} onOpenChange={setCompare} documentId={id} previous={state.submission} />
    </>}
    <Button variant="outline" size="sm" disabled={busy} onClick={() => setConfirm(true)}>{t("guidance_card.copy")}</Button>
    <Dialog open={confirm} onOpenChange={setConfirm}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("guidance_card.copy")}</DialogTitle>
          <DialogDescription>{t("guidance_card.copy_confirm")}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setConfirm(false)}>{t("common.cancel")}</Button>
          <Button disabled={busy} onClick={() => void open(true)}>{t("guidance_card.copy")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>;
}
