import { useState } from "react";
import { Check, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/utils/lang";
import { templates } from "./source";
import type { DiagramTemplate } from "./templates";

export function TemplateList({ saved, selected, choose, remove }: {
  saved: DiagramTemplate[];
  selected: DiagramTemplate;
  choose(template: DiagramTemplate): void;
  remove(template: DiagramTemplate): void;
}) {
  const [confirm, setConfirm] = useState<DiagramTemplate>();
  const savedSelection = saved.includes(selected);
  function row(template: DiagramTemplate, custom: boolean) {
    const { name, code } = template;
    const active = selected.code === code && selected.name === name && custom === savedSelection;
    return (
      <div key={(custom ? "saved:" : "builtin:") + name} className="flex items-center gap-1">
        <button type="button" data-template={name} title={name}
          className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md px-3 py-2 text-left hover:bg-muted aria-pressed:bg-(--workspace-selection) aria-pressed:text-(--workspace-selection-ink)"
          aria-pressed={active}
          onClick={() => { setConfirm(undefined); choose(template); }}>
          <span className="truncate">{name}</span>
          {active && <Check aria-hidden className="size-4 shrink-0" />}
        </button>
        {custom && (confirm === template ? (
          <Button size="sm" variant="destructive" onClick={() => { setConfirm(undefined); remove(template); }}>
            {t("diagramTemplates.confirm")}
          </Button>
        ) : (
          <Button size="icon-sm" variant="ghost" aria-label={t("diagramTemplates.remove") + " " + name}
            onClick={() => setConfirm(template)}><Trash2 /></Button>
        ))}
      </div>
    );
  }
  return (
    <section className="min-h-0 min-w-0 overflow-y-auto text-sm" data-template-list>
      <h3 className="px-3 py-2 text-xs text-muted-foreground">{t("diagramTemplates.builtIn")}</h3>
      {(Object.keys(templates) as (keyof typeof templates)[]).map(key =>
        row({ name: t(key === "class" ? "diagram.classLabel" : `diagram.${key}`), code: templates[key] }, false))}
      {!!saved.length && <>
        <h3 className="mt-2 border-t px-3 py-2 text-xs text-muted-foreground">{t("diagramTemplates.saved")}</h3>
        {saved.map(template => row(template, true))}
      </>}
    </section>
  );
}
