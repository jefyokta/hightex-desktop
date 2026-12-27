import { useEffect, useMemo, useState } from "react";
import { useLocalSubmissions } from "@/hooks/use-local-submissions";
import { cardHistory, type CardPeriod } from "@/forms/guidance";
import { PERSON_LABELS, type FormStage } from "@/forms/model";
import { t } from "@/utils/lang";
import { RefreshCw } from "lucide-react";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { Disclosure } from "../ui/disclosure";
import { Input } from "../ui/input";

export function useGuidanceHistory(documentId: string, stage: FormStage, proposalDate: string, enabled: boolean) {
  const { history, failed, unlinked, retry } = useLocalSubmissions(documentId, enabled);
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
  return { cards, enabled: enabled && !unlinked, unlinked, failed, loaded: !!items, range, period, setPeriod,
    setManual, automatic, retry };
}

export function GuidanceHistory({ history: h, toggle }: {
  history: ReturnType<typeof useGuidanceHistory>;
  toggle(value: boolean): void;
}) {
  const count = h.cards?.reduce((total, card) => total + card.rows.length, 0);
  return (
    <div className="mr-3 ml-[2.625rem] space-y-2 pb-3 text-xs">
      {h.unlinked ? (
        <div className="flex items-center gap-2 text-muted-foreground">
          <span>{t("guidance_card.unlinked")}</span>
          <Button type="button" size="icon-xs" variant="ghost" aria-label={t("mentoring.refresh")} onClick={h.retry}>
            <RefreshCw />
          </Button>
        </div>
      ) : (
        <label className="flex cursor-pointer items-center gap-2 font-medium">
          <Checkbox data-guidance-auto checked={h.enabled} onCheckedChange={v => toggle(v === true)} />
          {t("guidance_card.auto")}
        </label>
      )}
      {h.enabled && (h.failed ? (
        <div role="alert" className="text-muted-foreground">
          {t("guidance_card.failed")}
          <Button type="button" variant="link" size="sm" onClick={h.retry}>{t("forms.retry")}</Button>
        </div>
      ) : !h.loaded ? (
        <p role="status">{t("forms.loading")}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
            {count !== undefined && count > 0 && (
              <Disclosure
                className="min-w-0 flex-1 basis-20 data-[state=open]:basis-full"
                triggerClassName="gap-1 text-xs"
                label={t("guidance_card.count", { count })}
              >
                {h.cards?.map(card => (
                  <div className="mt-2 break-words" key={card.recipient + card.recipientId}>
                    <p className="font-medium text-foreground">
                      {card.recipient === "unknown" ? t("guidance_card.unknown") : PERSON_LABELS[card.recipient]} {card.name}
                    </p>
                    {card.rows.map(row => (
                      <p className="mt-1" key={row.number}>
                        {row.number}. {row.date} {[row.chapters, row.summary].filter(Boolean).join(" · ")}
                      </p>
                    ))}
                  </div>
                ))}
              </Disclosure>
            )}
            {!h.automatic.needsPeriod && (
              <button type="button" data-guidance-period aria-expanded={h.range} className="workspace-link hover:underline"
                onClick={() => h.setManual(!h.range)}>
                {t(h.range ? "guidance_card.by_date" : "guidance_card.range")}
              </button>
            )}
            <Button type="button" size="icon-xs" variant="ghost" className="ml-auto"
              aria-label={t("mentoring.refresh")} title={t("mentoring.refresh")} onClick={h.retry}>
              <RefreshCw />
            </Button>
          </div>
          {h.range && (
            <div className="flex flex-wrap gap-2">
              {!h.cards && <p className="w-full" role="status">{t("guidance_card.dates")}</p>}
              {(["from", "to"] as const).map(key => (
                <label key={key} className="min-w-0 flex-1 basis-32">
                  {t(`guidance_card.${key}`)}
                  <Input type="date" data-period={key} className="mt-1 text-xs" value={h.period[key]}
                    onChange={event => h.setPeriod({ ...h.period, [key]: event.target.value })} />
                </label>
              ))}
            </div>
          )}
          {h.automatic.unavailable > 0 && <p role="alert">{t("guidance_card.incomplete", { count: h.automatic.unavailable })}</p>}
          {count === 0 && <p>{t("guidance_card.empty")}</p>}
        </>
      ))}
    </div>
  );
}
