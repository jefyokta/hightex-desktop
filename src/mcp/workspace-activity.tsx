import { GitCompare, LoaderCircle, Pause, Play, TriangleAlert, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { t } from "@/utils/lang";
import type { WritingSession } from "./session";

function revisionStatus({ reviewing, activity, draft }: WritingSession) {
  if (reviewing) return t("writing.paused");
  if (activity) return t(`writing.tools.${activity}`);
  if (!draft) return t("writing.workspaceIdle");
  if (!("review" in draft)) return t("writing.tools.update_metadata");
  return t(draft.status === "review" ? "writing.evaluating" : `writing.${draft.status}`) + " · " + draft.begin.chapter;
}

export function WorkspaceActivity({ owner, compare }: { owner: WritingSession; compare(): void }) {
  const chapters = new Map<string | null, { count: number; warnings: Set<string>; images: number; references: number }>();
  for (const save of owner.saved) {
    const chapter = chapters.get(save.chapter) ?? { count: 0, warnings: new Set<string>(), images: 0, references: 0 };
    chapter.count++;
    chapter.images += save.images;
    chapter.references += save.references;
    for (const text of save.warnings) chapter.warnings.add(text);
    chapters.set(save.chapter, chapter);
  }
  const busy = !!owner.activity || !!owner.draft;
  return <section className="flex min-h-0 flex-col gap-3 py-3 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span role="status" className="flex items-center gap-2 font-medium">
        {owner.reviewing ? <Pause size={15}/> : busy && owner.draft?.status !== "error" &&
          <LoaderCircle className="size-4 motion-safe:animate-spin" />}
        {revisionStatus(owner)}
      </span>
      {owner.reviewing && <Button size="sm" onClick={() => owner.setReview(false)}>
        <Play />{t("writing.resume")}
      </Button>}
    </div>
    {chapters.size ? <ul className="has-scrollbar min-h-0 divide-y overflow-auto border-y">
      {Array.from(chapters, ([chapter, { count, warnings, images, references }]) =>
        <li key={chapter ?? "metadata"} className="space-y-1 py-3 text-xs">
          <div className="flex items-baseline justify-between gap-3">
            <strong className="text-sm font-medium">{chapter === null ? t("writing.metadata") : t("writing.savedChapter", { chapter })}</strong>
            <span className="text-muted-foreground">{t("writing.draftCount", { count })}</span>
          </div>
          {!!(images || references) && <p className="text-muted-foreground">
            {t("writing.workspaceAssets", { images, references })}
          </p>}
          {Array.from(warnings, text => <p key={text} className="flex gap-2 leading-relaxed">
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-amber-700 dark:text-amber-300" />{text}
          </p>)}
        </li>)}
    </ul> : <p className="py-3 text-xs text-muted-foreground">{t("writing.noRevisions")}</p>}
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="outline" className="flex-1" disabled={busy && !owner.reviewing} onClick={compare}>
        <GitCompare />{t("writing.reviewChanges")}
      </Button>
      {owner.canUndo && <Button size="sm" variant="ghost" title={t("writing.undo")}
        aria-label={t("writing.undo")} disabled={busy} onClick={() => owner.undo().catch(e => toast.error(e.message))}>
        <Undo2 />{t("writing.undoChange")}
      </Button>}
    </div>
  </section>;
}
