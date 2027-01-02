import { useEffect, useRef, useState } from "react";
import { Page } from "@/components/dashboard/page";
import { Button } from "@/components/ui/button";
import { useIPC } from "@/hooks/use-ipc";
import { t } from "@/utils/lang";
import { InboxActions, InboxList } from "./inbox-list";
import { useInbox } from "./inbox-provider";

export function NotificationHistory() {
  const inbox = useInbox();
  const page = inbox?.page;
  const [filter, setFilter] = useState<InboxFilter>("all");
  const [extra, setExtra] = useState<InboxPage>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const revision = useRef(0);

  async function load(before?: string) {
    if (!page) return;
    const request = ++revision.current;
    setPending(true);
    setError(false);
    try {
      const next = await useIPC("hightex").hightex.inbox.page({ filter, before });
      if (request !== revision.current) return;
      if (!next || next.accountId !== page.accountId) {
        setError(true);
        return;
      }
      const previous = before ? (extra ?? page).items : [];
      setExtra({ ...next, items: [...previous, ...next.items] });
    } catch {
      if (request === revision.current) setError(true);
    } finally {
      if (request === revision.current) setPending(false);
    }
  }

  useEffect(() => {
    setExtra(undefined);
    setError(false);
    setPending(false);
    if (page && filter !== "all" && inbox?.online) void load();
    return () => { revision.current++; };
  }, [page, filter, inbox?.online]);

  if (!inbox || inbox.unsupported)
    return <p className="text-sm text-muted-foreground">{t("inbox.unavailable")}</p>;
  const visible = extra?.accountId === page?.accountId && extra ? extra : filter === "all" ? page : undefined;
  const items = inbox.online ? visible?.items : page?.items.filter(item =>
    filter === "all" || (filter === "guidance" ? !!item.target :
      item.kind === (filter === "hightex" ? "announcement" : "academic")));
  const before = visible?.nextBefore;
  return (
    <Page
      tone="ink"
      className="space-y-2"
      title={t("inbox.title")}
      description={t("inbox.description")}
      actions={<InboxActions />}
    >
      <section className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 bg-background py-2">
        <div
          className="workspace-segments"
          data-tour="inbox-filters"
        >
          {(["all", "guidance", "academic", "hightex"] as const).map(value => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
            >
              {t(`inbox.${value}`)}
            </button>
          ))}
        </div>
        <p className={page?.unreadCount ? "workspace-summary" : "text-xs text-muted-foreground"} role="status">
          {page && t("inbox.unread_count", { count: page.unreadCount })}
        </p>
      </section>
      <section className={items?.length ? "workspace-list-box" : undefined}>
        {(!error || items) && <InboxList items={items} groupByMonth />}
        {error && <p role="alert" className="p-3 text-sm text-destructive">{t("inbox.failed")}</p>}
        {inbox.online && (before || error) && (
          <Button className="w-full" variant="ghost" disabled={pending}
            onClick={() => void load(before ?? undefined)}>
            {pending ? t("common.loading") : error ? t("inbox.refresh") : t("inbox.more")}
          </Button>
        )}
      </section>
    </Page>
  );
}
