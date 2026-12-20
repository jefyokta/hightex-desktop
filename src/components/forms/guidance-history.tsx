import { useEffect, useMemo, useState } from "react";
import { useLocalSubmissions } from "@/hooks/use-local-submissions";
import { cardHistory, type CardPeriod } from "@/forms/guidance";
import { PERSON_LABELS, type FormStage } from "@/forms/model";
import { t } from "@/utils/lang";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { Input } from "../ui/input";

export function useGuidanceHistory(documentId: string, stage: FormStage, proposalDate: string, enabled: boolean) {
  const { history, failed, retry } = useLocalSubmissions(documentId, enabled);
  const items = history?.items;
  const [manual, setManual] = useState(false);
  const [period, setPeriod] = useState<CardPeriod>({ from: "", to: "" });
  useEffect(() => {
    setPeriod({ from: "", to: "" });
    setManual(false);
  }, [stage, documentId]);
  const automatic = useMemo(() => cardHistory(items ?? [], stage, proposalDate), [items, stage, proposalDate]);
  const range = manual || automatic.needsPeriod;
  const cards = useMemo(() => {
    if (!enabled || !items) return;
    if (!range) return automatic.groups;
    if (period.from && period.to && period.from <= period.to)
      return cardHistory(items, stage, proposalDate, period).groups;
  }, [enabled, items, range, period, stage, proposalDate, automatic]);
  return { cards, enabled, failed, loaded: !!items, range, period, setPeriod,
    setManual, automatic, retry };
}

export function GuidanceHistory({ history: h, toggle }: {
  history: ReturnType<typeof useGuidanceHistory>;
  toggle(value: boolean): void;
}) {
  return <div className="ml-6 space-y-2 rounded-lg border p-3 text-xs">
    <label className="flex items-center gap-2">
      <Checkbox data-guidance-auto checked={h.enabled} onCheckedChange={v => toggle(v === true)} />
      {t("guidance_card.auto")}
    </label>
    {h.enabled && (h.failed ? <div role="alert">
      {t("guidance_card.failed")}
      <Button type="button" variant="link" size="sm" onClick={h.retry}>{t("forms.retry")}</Button>
    </div> : !h.loaded ? <p role="status">{t("forms.loading")}</p> : <>
      <label className="flex items-center gap-2">
        <Checkbox checked={h.range} disabled={h.automatic.needsPeriod} onCheckedChange={v => h.setManual(v === true)} />
        {t("guidance_card.range")}
      </label>
      {h.range && <div className="grid gap-2">
        {(["from","to"] as const).map(key => <label key={key}>{t(`guidance_card.${key}`)}
          <Input type="date" value={h.period[key]} onChange={event => h.setPeriod({ ...h.period, [key]: event.target.value })} />
        </label>)}
        {!h.cards && <p role="status">{t("guidance_card.dates")}</p>}
      </div>}
      {h.automatic.unavailable > 0 && <p role="alert">{t("guidance_card.incomplete", { count: h.automatic.unavailable })}</p>}
      {h.cards?.length === 0 && <p>{t("guidance_card.empty")}</p>}
      {h.cards?.map(card => <details key={card.recipient + card.recipientId}>
        <summary className="cursor-pointer">{card.recipient === "unknown" ? t("guidance_card.unknown") : PERSON_LABELS[card.recipient]} {card.name} ({card.rows.length})</summary>
        {card.rows.map(row => <p className="mt-1 break-words" key={row.number}>
          {row.number}. {row.date} · {row.chapters} {row.summary}
        </p>)}
      </details>)}
      <Button type="button" size="sm" variant="link" onClick={h.retry}>{t("mentoring.refresh")}</Button>
    </>)}
  </div>;
}
