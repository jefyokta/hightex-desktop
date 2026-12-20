import { useEffect, useRef, useState, type RefObject } from "react";
import type { RevisionAnchor, GuidanceRevision } from "../../../shared/guidance-contract";
import { selectionMap } from "@/review/selection-map";
import type { SnapshotReadModel } from "@/review/snapshot-reader";
import { t } from "@/utils/lang";
import { Button } from "../ui/button";

type Popup = { x: number; y: number; anchor?: RevisionAnchor; item?: GuidanceRevision };

export function useReviewMarks(
  frame: RefObject<HTMLIFrameElement>, snapshot: SnapshotReadModel,
  ready: boolean, items: GuidanceRevision[] | undefined, canSelect: boolean, hideResolved: boolean,
) {
  const [popup, setPopup] = useState<Popup>();
  const index = useRef<ReturnType<typeof selectionMap>>();
  useEffect(() => {
    const doc = frame.current?.contentDocument;
    if (!ready || !doc || snapshot.source.kind !== "submission") return;
    index.current = selectionMap(doc, snapshot);
    return () => { index.current = undefined; setPopup(undefined); };
  }, [ready, snapshot, frame]);
  useEffect(() => {
    const iframe = frame.current, doc = iframe?.contentDocument, win = doc?.defaultView;
    const map = index.current;
    if (!ready || !map || !doc || !win || !iframe || !win.Highlight || !win.CSS.highlights) return;
    const style = doc.createElement("style");
    style.textContent = `
      ::highlight(review-open) { background-color: #facc1566; }
      ::highlight(review-resolved) { background-color: #34d39938; }
    `;
    doc.head.append(style);
    const open = new win.Highlight(), resolved = new win.Highlight();
    const ranges = new Map<Range, GuidanceRevision>();
    for (const item of items ?? []) {
      if (!item.anchor.range || (hideResolved && item.status === "resolved")) continue;
      const range = map.resolve(item.anchor);
      if (!range) continue;
      (item.status === "resolved" ? resolved : open).add(range);
      ranges.set(range, item);
    }
    win.CSS.highlights.set("review-open", open);
    win.CSS.highlights.set("review-resolved", resolved);
    const show = (x: number, y: number, props: Partial<Popup>) => {
      const bounds = iframe.getBoundingClientRect();
      const scale = bounds.width / iframe.offsetWidth;
      setPopup({ x: Math.max(8, Math.min(innerWidth - 330, bounds.left + x * scale)),
        y: Math.max(8, Math.min(innerHeight - (props.item ? 325 : 85), bounds.top + y * scale + 8)), ...props });
    };
    const select = () => {
      const selection = doc.getSelection();
      if (!canSelect || !selection?.rangeCount || selection.isCollapsed) return;
      const range = selection.getRangeAt(0);
      if (!range.toString().trim()) return;
      const rect = range.getBoundingClientRect();
      show(rect.left, rect.bottom, { anchor: map.selection(range) });
    };
    const close = () => setPopup(undefined);
    const click = (event: MouseEvent) => {
      if (!doc.getSelection()?.isCollapsed) return;
      for (const [range, item] of ranges) {
        if ([...range.getClientRects()].some(r => event.clientX >= r.left && event.clientX <= r.right &&
          event.clientY >= r.top && event.clientY <= r.bottom)) {
          event.preventDefault();
          event.stopPropagation();
          show(event.clientX, event.clientY, { item });
          return;
        }
      }
      close();
    };
    const key = (event: KeyboardEvent) => event.key === "Escape" ? close() : select();
    doc.addEventListener("pointerup", select);
    doc.addEventListener("keyup", key);
    doc.addEventListener("click", click, true);
    win.addEventListener("scroll", close);
    window.addEventListener("resize", close);
    return () => {
      doc.removeEventListener("pointerup", select);
      doc.removeEventListener("keyup", key);
      doc.removeEventListener("click", click, true);
      win.removeEventListener("scroll", close);
      window.removeEventListener("resize", close);
      win.CSS.highlights.delete("review-open");
      win.CSS.highlights.delete("review-resolved");
      style.remove();
      setPopup(undefined);
    };
  }, [ready, frame, items, canSelect, hideResolved, snapshot]);
  const jump = (anchor: RevisionAnchor) => {
    const range = index.current?.resolve(anchor);
    const win = frame.current?.contentWindow;
    if (!range || !win) return false;
    const rect = range.getBoundingClientRect();
    win.scrollBy({ top: rect.top - win.innerHeight / 3, left: rect.left - win.innerWidth / 3 });
    const selection = win.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    return true;
  };
  return { popup, close: () => setPopup(undefined), jump };
}

export function ReviewMarkPopup({ popup, close, select, open }: {
  popup: Popup; close(): void; select(anchor: RevisionAnchor): void; open(id: string): void;
}) {
  const { item, anchor } = popup;
  const author = item?.events.find(event => event.action === "created");
  return <div role="dialog" aria-label={t("guidance_card.feedback")}
    className="fixed z-50 max-h-[min(19rem,80vh)] w-80 max-w-[95vw] space-y-2 overflow-auto rounded-xl border bg-popover p-3 text-sm text-popover-foreground shadow-xl"
    style={{ top: popup.y, left: popup.x }} onKeyDown={event => { if (event.key === "Escape") close(); }}>
    {item ? <>
      <p className="text-xs text-muted-foreground">{author?.author || item.reviewerId} · {item.createdAt && new Date(item.createdAt).toLocaleString()}</p>
      <blockquote className="border-l-2 pl-2">{item.anchor.quote}</blockquote>
      <p className="whitespace-pre-wrap break-words">{item.instruction}</p>
      <p>{t(`mentoring.${item.status}`)}</p>
      {item.events.filter(e => e.action === "reply").map(e => <p key={e.id}>{e.author || e.authorId} · {e.message}</p>)}
      <Button size="sm" onClick={() => open(item.id)}>{t("mentoring.revisions")}</Button>
    </> : anchor ? <Button size="sm" onClick={() => select(anchor)}>{t("guidance_card.add")}</Button>
      : <p>{t("guidance_card.unmapped")}</p>}
    <Button size="sm" variant="ghost" onClick={close}>{t("common.close")}</Button>
  </div>;
}
