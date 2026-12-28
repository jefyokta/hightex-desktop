import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { CiteUtils } from "bibtex.js";
import { ChevronDown, Link2, X } from "lucide-react";
import { toast } from "sonner";
import { ReferencePickerDialog } from "@/components/citation/reference-picker-dialog";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { getEditorChapter } from "@/editor/buffer";
import {
  chapterCitationLocations, citationRepairTransaction, type CitationLocation,
} from "@/editor/extensions/citation/repair";
import { ReferenceRepository } from "@/editor/storage/reference-repository";
import { citationKeyLabel } from "@/utils/citation-keys";
import { t } from "@/utils/lang";
import { CitationExcerpt } from "./pagination-diagnostics";

interface RepairProps {
  editor: Editor;
  close(): void;
  onApplied(): void;
}

export function CitationRepair(props: RepairProps) {
  return (
    <Dialog open onOpenChange={open => { if (!open) props.close(); }}>
      <DialogContent
        data-citation-repair
        className="flex max-h-[85dvh] flex-col overflow-y-auto sm:max-w-xl [overflow-wrap:anywhere]"
      >
        <DialogHeader className="pr-6">
          <DialogTitle>{t("editor.repair.title")}</DialogTitle>
          <DialogDescription>{t("editor.repair.hint")}</DialogDescription>
        </DialogHeader>
        <RepairList {...props} />
      </DialogContent>
    </Dialog>
  );
}

interface MissingSource {
  key: string;
  locations: CitationLocation[];
  label: string;
}

function RepairList({ editor, close, onApplied }: RepairProps) {
  const [repository] = useState(() => new ReferenceRepository());
  const [original] = useState(() => editor.state.doc);
  const [chapter] = useState(() => getEditorChapter(editor)?.getId());
  const [groups, setGroups] = useState<MissingSource[]>();
  const [picking, setPicking] = useState<MissingSource>();
  const [chosen, setChosen] = useState(new Map<string, CiteRecord & { title: string }>());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const active = useRef(false);

  useEffect(() => {
    active.current = true;
    let cancelled = false;
    const locations = chapterCitationLocations(original);
    void repository.get([...locations.keys()]).then(records => {
      if (cancelled) return;
      for (const record of records) locations.delete(record.key);
      setGroups([...locations].map(([key, locations], index) => ({
        key, locations,
        label: citationKeyLabel(key) === "?"
          ? t("editor.repair.source", { number: index + 1 })
          : key,
      })));
    }).catch(() => {
      if (!cancelled) setError(t("citation.load_failed"));
    });
    return () => {
      active.current = false;
      cancelled = true;
    };
  }, [original, repository]);

  const choose = async (key: string) => {
    if (!picking || busy) return;
    setPicking(undefined);
    setBusy(true);
    setError("");
    try {
      const [record] = await repository.get([key]);
      if (!record) return setError(t("editor.repair.stale"));
      const reference = new CiteUtils(record.bib).setId(key);
      const title = [reference.getTitle(), reference.toCite()].filter(Boolean).join(" · ");
      setChosen(previous => new Map(previous).set(picking.key, { ...record, title }));
    } catch {
      setError(t("citation.load_failed"));
    } finally {
      setBusy(false);
    }
  };

  const count = new Set(groups?.flatMap(group =>
    chosen.has(group.key) ? group.locations.map(location => location.from) : [],
  )).size;
  const apply = async () => {
    if (!count || busy) return;
    setBusy(true);
    let records: CiteRecord[];
    try {
      records = await repository.get([...chosen].flatMap(([key, target]) => [key, target.key]));
    } catch {
      setError(t("citation.load_failed"));
      setBusy(false);
      return;
    }
    if (!active.current) return;
    const tr = !editor.isDestroyed && editor.isEditable && getEditorChapter(editor)?.getId() === chapter
      ? citationRepairTransaction(editor.state, original, chosen, records)
      : undefined;
    if (!tr) {
      setError(t("editor.repair.stale"));
      setBusy(false);
      return;
    }
    editor.view.dispatch(tr);
    editor.view.dispatch(closeHistory(editor.state.tr));
    close();
    onApplied();
    toast.success(t("editor.repair.done", { count }));
  };

  return (
    <>
      {!groups && !error && <p role="status">{t("common.loading")}</p>}
      {groups?.length === 0 && <p role="status">{t("editor.repair.empty")}</p>}
      {!!groups?.length && (
        <ol className="has-scrollbar min-h-0 divide-y overflow-y-auto overscroll-contain rounded-lg border">
          {groups.map(group => {
            const { key, label, locations } = group;
            const target = chosen.get(key);
            const first = locations[0];
            return (
              <li key={key} data-repair-group className="space-y-2 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium">
                    {label} · {t("editor.repair.locations", { count: locations.length })}
                    {first.size > 1 && " · " + t("editor.repair.position", { number: first.index + 1, total: first.size })}
                  </span>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => setPicking(group)}>
                    {t(target ? "editor.inline.citation_replace" : "editor.repair.choose")}
                  </Button>
                </div>
                <CitationExcerpt doc={original} from={first.from} />
                {locations.length > 1 && (
                  <Collapsible>
                    <CollapsibleTrigger className="group flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                      {t("editor.repair.more", { count: locations.length - 1 })}
                      <ChevronDown className="size-3 group-data-[state=open]:rotate-180" />
                    </CollapsibleTrigger>
                    <CollapsibleContent className="mt-2 space-y-2 border-l-2 pl-3">
                      {locations.slice(1).map(location => (
                        <CitationExcerpt key={location.from} doc={original} from={location.from} />
                      ))}
                    </CollapsibleContent>
                  </Collapsible>
                )}
                {target && (
                  <div className="flex items-center gap-2 rounded-md bg-muted px-2 py-1 text-xs">
                    <Link2 className="size-3.5 shrink-0" />
                    <span className="min-w-0 flex-1">{target.title}</span>
                    <Button
                      size="icon-xs" variant="ghost" disabled={busy}
                      aria-label={t("editor.repair.remove", { title: target.title })}
                      onClick={() => {
                        const next = new Map(chosen);
                        next.delete(key);
                        setChosen(next);
                      }}
                    >
                      <X />
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {picking && (
        <ReferencePickerDialog
          open
          title={t("editor.repair.choose")}
          description={picking.label + " · " + t("editor.repair.locations", { count: picking.locations.length })}
          onOpenChange={open => { if (!open) setPicking(undefined); }}
          onChoose={choose}
        />
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={close}>{t("common.cancel")}</Button>
        <Button disabled={!count || busy} onClick={apply} data-apply-citations>
          {t("editor.repair.apply", { count })}
        </Button>
      </div>
    </>
  );
}
