import { Bell, ChevronRight, CheckCheck, FileText, GraduationCap, Megaphone, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAppLanguage } from "@/hooks/use-app-language";
import { t, type LocaleKey } from "@/utils/lang";
import { InboxAction } from "./inbox-action";
import { useInbox } from "./inbox-provider";

const labels: Record<InboxKind, LocaleKey> = {
  "submission.created": "inbox.created",
  "submission.assigned": "inbox.assigned",
  "submission.on_review": "inbox.reviewing",
  "submission.reviewed": "inbox.reviewed",
  "submission.comment": "inbox.comment",
  "revision.created": "inbox.revision",
  "revision.open": "inbox.reopened",
  "revision.reply": "inbox.reply",
  "revision.ready": "inbox.ready",
  "revision.resolved": "inbox.resolved",
  announcement: "inbox.announcement",
  academic: "inbox.academic",
};

export function InboxActions() {
  const inbox = useInbox();
  if (!inbox?.online) return null;
  return (
    <div className="flex items-center gap-1">
      {!!inbox.page?.unreadCount && (
        <Button size="sm" variant="ghost" disabled={inbox.busy} onClick={() => void inbox.open()}>
          <CheckCheck className="size-4" />{t("inbox.mark_all")}
        </Button>
      )}
      <Button size="icon-sm" variant="ghost" aria-label={t("inbox.refresh")}
        disabled={inbox.busy} onClick={() => void inbox.refresh()}>
        <RefreshCw className="size-3.5" />
      </Button>
    </div>
  );
}

export function InboxList({
  items,
  onOpen,
  groupByMonth = false,
}: {
  items?: InboxItem[];
  onOpen?: () => void;
  groupByMonth?: boolean;
}) {
  const inbox = useInbox();
  const language = useAppLanguage();
  if (!inbox) return null;
  const locale = language === "id" ? "id-ID" : "en";
  const month = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" });
  const date = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium", timeStyle: "short",
  });
  return (
    <div className="@container space-y-1.5">
      {!inbox.online && <p role="status" className="px-3 py-2 text-xs text-muted-foreground">{t("inbox.offline")}</p>}
      {inbox.failed && <p role="alert" className="px-3 py-2 text-sm text-destructive">{t("inbox.failed")}</p>}
      {!items && !inbox.failed && inbox.online && <p role="status" className="p-4 text-sm">{t("common.loading")}</p>}
      {items?.length === 0 && !inbox.failed && (
        <div className="flex flex-col items-center gap-3 py-10 text-sm text-muted-foreground">
          <span className="workspace-tile grid size-10 place-items-center">
            <Bell className="size-4" />
          </span>
          {t("inbox.empty")}
        </div>
      )}
      {items?.map((item, index) => {
        const action = InboxAction.label(item.kind);
        const Icon = item.target ? FileText : item.kind === "academic" ? GraduationCap : Megaphone;
        const created = new Date(item.createdAt);
        const heading = groupByMonth ? month.format(created) : undefined;
        const previous = items[index - 1];
        return (
          <div key={item.id}>
            {heading && (!previous || month.format(new Date(previous.createdAt)) !== heading) && (
              <h2 className="px-2 pt-4 pb-2 text-sm font-semibold">{heading}</h2>
            )}
            <button type="button" data-inbox-action={action}
              title={inbox.online ? t(`inbox.actions.${action}`) : t("inbox.offline")}
              disabled={!inbox.online || inbox.busy}
              className={`group flex w-full items-start gap-3 rounded-lg px-2 py-2.5 @2xl:items-center text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default ${
                item.read ? "hover:bg-muted" : "bg-muted hover:bg-accent"
              }`}
              onClick={async () => { if (await inbox.open(item)) onOpen?.(); }}>
              <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${item.read ? "bg-muted text-muted-foreground" : "bg-[var(--workspace-brand)] text-[var(--workspace-brand-ink)]"}`}>
                <Icon className="size-4" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1 [overflow-wrap:anywhere] @2xl:flex-row @2xl:items-center @2xl:justify-between @2xl:gap-6">
                <span className={item.read ? "block break-words text-sm text-muted-foreground" : "block break-words text-sm font-semibold"}>
                  {item.title || t(labels[item.kind])}
                </span>
                <time dateTime={item.createdAt} className="shrink-0 text-xs tabular-nums text-muted-foreground">
                  {date.format(created)}
                </time>
              </span>
              {inbox.online && (
                <span className="flex shrink-0 items-center gap-1 self-center text-xs font-medium text-muted-foreground group-hover:text-foreground">
                  <span className="sr-only @2xl:not-sr-only">{t(`inbox.actions.${action}`)}</span>
                  <ChevronRight aria-hidden="true" className="size-4" />
                </span>
              )}
              {!item.read && <span className="sr-only">{t("inbox.unread")}</span>}
            </button>
          </div>
        );
      })}
    </div>
  );
}
