import { useState } from "react";
import { Bell } from "lucide-react";
import { Link } from "react-router-dom";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { t } from "@/utils/lang";
import { InboxActions, InboxList } from "./inbox-list";
import { useInbox } from "./inbox-provider";

export function InboxBell() {
  const inbox = useInbox();
  const [open, setOpen] = useState(false);
  if (!inbox || inbox.unsupported) return null;
  const count = inbox.page?.unreadCount;
  return (
    <Popover open={open} onOpenChange={value => {
      setOpen(value);
      if (value) void inbox.refresh(false);
    }}>
      <PopoverTrigger asChild>
        <button type="button" data-tour="inbox-bell"
          aria-label={count ? t("inbox.badge", { count }) : t("inbox.title")}
          title={t("inbox.title")}
          className="workspace-tool relative grid">
          <Bell className="size-[18px]" />
          {!!count && <span className="workspace-badge absolute -right-1.5 -top-1 min-w-[18px] rounded-full px-1 text-center text-[11px] font-bold leading-[18px]">
            {count > 99 ? "99+" : count}
          </span>}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={10} aria-label={t("inbox.title")}
        className="workspace-inbox max-h-[min(80vh,36rem,var(--radix-popover-content-available-height))] w-[min(25rem,90vw)] gap-2 p-3">
        <div className="flex flex-wrap items-center justify-between gap-1 pb-2 pl-3">
          <h2 className="font-semibold">{t("inbox.title")}</h2>
          <InboxActions />
        </div>
        <div className="min-h-0 overflow-auto">
          <InboxList items={inbox.page?.items.slice(0, 5)} onOpen={() => setOpen(false)} />
        </div>
        <Link to="/dashboard/notifications" onClick={() => setOpen(false)}
          className="workspace-primary rounded-full py-2 text-center text-sm font-medium">{t("inbox.history")}</Link>
      </PopoverContent>
    </Popover>
  );
}
