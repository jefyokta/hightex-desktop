import { useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { useCurrentEditor } from "@/hooks/use-editor";
import { editorCloud } from "@/workspaces/editor/cloud";
import { editorWindows } from "@/workspaces/editor/windows";
import { useChapterNavigation } from "@/hooks/use-editor-navigation";
import { useLocalSubmissions } from "@/hooks/use-local-submissions";
import { getEditorChapterBuffer } from "@/editor/buffer";
import { matchesDraftBlock, resolveRevisionAnchor } from "@/review/revision-anchor";
import { readSnapshot, type SnapshotReadModel } from "@/review/snapshot-reader";
import { GuidanceRevisions } from "@/components/submission/guidance-revisions";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { t } from "@/utils/lang";
import type { RevisionAnchor } from "../../../../shared/guidance-contract";

export default function Guidance() {
  const { id = "", version } = useParams();
  const [params] = useSearchParams();
  const requested = params.get("guidance");
  const [selected, setSelected] = useState(requested);
  const { history, failed, retry } = useLocalSubmissions(id, !!id);
  const { editor } = useCurrentEditor();
  const { chapter, chapters, goTo } = useChapterNavigation();
  const request = useRef(0);
  const [jump, setJump] = useState<{ anchor: RevisionAnchor; snapshot: SnapshotReadModel }>();
  const items = history?.items.filter(item => item.status !== "waiting_for_review")
    .sort((a,b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? "")) ?? [];
  const item = selected ? items.find(value => value.id === selected) : items[0];
  useEffect(() => { if (requested) setSelected(requested); }, [requested]);
  useEffect(() => {
    setJump(undefined);
    return () => { request.current++; };
  }, [history, selected]);

  useEffect(() => {
    if (!jump || !item || !history) return;
    let active = true;
    const { anchor, snapshot } = jump;
    const stale = () => {
      setJump(undefined);
      toast.info(t("mentoring.source_stale"));
    };
    if (snapshot.source.kind !== "submission" || snapshot.source.submissionId !== item.id ||
      snapshot.source.session.sessionId !== history.session.sessionId) return;
    if (version || !anchor.nodeId || !resolveRevisionAnchor(snapshot, anchor)) return stale();
    if (!chapter) return;
    const target = chapters.find(c => c.getChapter() === anchor.chapterId);
    if (!target) return stale();
    if (chapter.getId() !== target.getId()) {
      goTo(target);
      return;
    }
    const started = performance.now();
    let frame = 0;
    const reveal = () => {
      if (!active) return;
      const buffer = editor && getEditorChapterBuffer(editor);
      if (!editor || !buffer || buffer.id !== target.getId()) {
        if (performance.now() - started > 4000) return stale();
        frame = requestAnimationFrame(reveal);
        return;
      }
      // Require the same path, ID and quote in the live editor. Never search by substring.
      if (!matchesDraftBlock(buffer.content, anchor)) return stale();
      const nodes = editor.view.dom.querySelectorAll<HTMLElement>('[id="' + CSS.escape(anchor.nodeId!) + '"]');
      if (nodes.length !== 1) return stale();
      nodes[0].scrollIntoView({ block: "center" });
      setJump(undefined);
    };
    reveal();
    return () => { active = false; cancelAnimationFrame(frame); };
  }, [jump, editor, chapter, item, history, version]);

  if (!history || failed) return <div className="p-4 text-sm">
    {failed ? <>{t("guidance_card.unavailable")} <Button size="sm" onClick={retry}>{t("forms.retry")}</Button></> : t("common.loading")}
  </div>;
  const target = item && { sessionId: history.session.sessionId, documentId: item.documentId, submissionId: item.id };
  const reveal = async (anchor: RevisionAnchor) => {
    if (!target || item?.snapshotPurgedAt) return toast.info(t("submission_review.archive_purged"));
    const sequence = ++request.current;
    setJump(undefined);
    const api = editorCloud.submissions();
    try {
      const result = await api.file(target);
      if (!result.ok) throw Error(result.error.code);
      const { session, submissionId, documentId, sha256, file } = result.data;
      if (submissionId !== target.submissionId || documentId !== target.documentId ||
        session.sessionId !== target.sessionId) throw Error("session_changed");
      const snapshot = await readSnapshot(file, { kind: "submission", session, submissionId, documentId, sha256 });
      const current = await api.context();
      if (request.current !== sequence || !current.ok || current.data.sessionId !== target.sessionId) return;
      setJump({ anchor, snapshot });
    } catch {
      if (request.current === sequence) toast.error(t("guidance_card.unavailable"));
    }
  };
  return <section className="space-y-3 p-3 text-sm [overflow-wrap:anywhere]">
    <label>{t("guidance_card.history")}
      <NativeSelect value={item?.id ?? ""} onChange={event => setSelected(event.target.value)}>
        {!item && <option value="">{t("mentoring.empty")}</option>}
        {items.map(entry => <option key={entry.id} value={entry.id}>
          #{entry.id} · {entry.recipientName} · {entry.createdAt && new Date(entry.createdAt).toLocaleDateString()}
        </option>)}
      </NativeSelect>
    </label>
    <Button size="sm" variant="ghost" onClick={retry}>{t("mentoring.refresh")}</Button>
    {item && target && <>
      {item.snapshotPurgedAt ? <p>{t("submission_review.archive_purged")}</p> :
        <Button size="sm" variant="outline" onClick={() => void editorWindows.openSection(`/dashboard/submissions/${item.documentId}/${item.id}?panel=revisions`)
          .catch(() => toast.error(t("dashboard.action_failed")))}>{t("guidance_card.source")}</Button>}
      {item.comments?.map(comment => <p className="rounded-lg bg-muted p-3 whitespace-pre-wrap" key={comment.id}>{comment.text}</p>)}
      <GuidanceRevisions key={item.id} target={target} onSource={reveal} />
    </>}
  </section>;
}
