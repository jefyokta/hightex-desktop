import { useAppLanguage } from "@/hooks/use-app-language";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  MessageCircle,
  Send,
  UsersRound,
  ArrowLeft,
  LogOut,
  Eye,
} from "lucide-react";
import { useSharing } from "@/hooks/use-sharing";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import { Avatar } from "../avatar";
import { Comment } from "./comment";
import {
  getNearestPageNum,
  resolveSelectionText,
  scrollToPage,
} from "@/utils/sharing";
import { RoleBadge, roleLabel } from "./role-bage";
import { truncate } from "@/utils/truncate";
import { sharingTypeLabel } from "@/utils/sharing-labels";
import { useNavigate } from "react-router-dom";
import { t } from "@/utils/lang";

export const ExpandableSharingSidebar = () => {
  useAppLanguage();
  const {
    participants,
    identity,
    comments,
    send,
    rename,
    canComment,
    connected,
    connecting,
    disconnect,
    generalInfo,
  } = useSharing();

  const navigate = useNavigate();
  const [name, setName] = useState(identity.name);
  const [selection, setSelection] = useState<SelectionPayload | null>(null);
  const [comment, setComment] = useState("");

  useEffect(() => {
    setName(identity.name);
  }, [identity]);

  useEffect(() => {
    const listener = (e: any) => setSelection(e.detail ?? null);
    document.addEventListener("selection:change", listener);
    return () => document.removeEventListener("selection:change", listener);
  }, []);

  useEffect(() => {
    requestAnimationFrame(() => {
      const el = document.querySelector(
        "[data-radix-scroll-area-viewport]",
      ) as HTMLDivElement | null;
      if (!el) return;
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    });
  }, [comments]);

  function handleSend() {
    if (!comment.trim() || !selection) return;
    send("comment", { ...selection, text: comment.trim() });
    setSelection(null);
    setComment("");
  }

  return (
    <div className="flex h-full w-full flex-col">
      {generalInfo && (
        <div className="shrink-0 space-y-0.5 px-4 py-3">
          <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
            {sharingTypeLabel(generalInfo.type)}
          </div>
          <div className="text-sm font-semibold leading-snug truncate text-foreground">
            {generalInfo.document.title}
          </div>
          {generalInfo.document.category?.name && (
            <div className="text-xs text-muted-foreground truncate">
              {generalInfo.document.category.name}
            </div>
          )}
        </div>
      )}

      <div className="shrink-0 space-y-3 p-4">
        <div className="flex items-center gap-3 rounded-lg bg-foreground/4 px-3 py-2.5">
          <Avatar name={name} size="md" />
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold leading-tight truncate">
              {identity.name}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <RoleBadge role={identity.role} />
              <span
                role="status"
                className="flex items-center gap-1 text-[10px] text-muted-foreground"
              >
                <span
                  aria-hidden="true"
                  className={`size-1.5 rounded-full ${
                    connected
                      ? "bg-foreground"
                      : connecting
                        ? "animate-pulse bg-muted-foreground"
                        : "bg-destructive"
                  }`}
                />
                {t(
                  connected
                    ? "sharing.status_connected"
                    : connecting
                      ? "sharing.status_connecting"
                      : "sharing.status_disconnected",
                )}
              </span>
            </div>
          </div>
        </div>

        <div className="flex gap-2">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && rename(name)}
            placeholder={t("sharing.display_name")}
            className="h-8 text-sm"
          />
          <Button
            size="sm"
            className="h-8 shrink-0 px-3"
            onClick={() => rename(name)}
          >
            {t("sharing.save_name")}
          </Button>
        </div>
      </div>

      <Tabs defaultValue="comments" className="flex flex-1 flex-col min-h-0">
        <TabsList className="mx-3 mt-2 mb-1 grid w-auto shrink-0 grid-cols-2 rounded-lg bg-background/70 p-1">
          <TabsTrigger value="comments" aria-label={t("sharing.comments_tab")} className="rounded-md">
            <MessageCircle />
          </TabsTrigger>
          <TabsTrigger value="info" aria-label={t("sharing.participants", { count: participants.length })} className="rounded-md">
            <UsersRound />
          </TabsTrigger>
        </TabsList>

        <TabsContent
          value="comments"
          className="flex flex-1 flex-col min-h-0 mt-0 data-[state=inactive]:hidden"
        >
          <ScrollArea className="flex-1 min-h-0">
            <div className="p-3 space-y-3">
              {comments.map((c, i) =>
                c.type === "comment" ? (
                  <Comment comment={c} key={i} />
                ) : (
                  <div
                    key={i}
                    className="flex gap-2 items-center text-muted-foreground"
                  >
                    <Eye className="h-3.5 w-3.5 shrink-0" />
                    <p className="text-[11px]">
                      <Tooltip>
                        <TooltipTrigger>
                          <span className="font-medium text-foreground">
                            {c.payload.name ?? roleLabel(c.payload.role)}
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>{roleLabel(c.payload.role)}</TooltipContent>
                      </Tooltip>{" "}
                      {t("sharing.wants_you_to_see")}{" "}
                      <span
                        className="font-medium text-foreground underline cursor-pointer"
                        onClick={() => scrollToPage(Number(c.payload.page))}
                      >
                        {t("sharing.page", { page: c.payload.page })}
                      </span>
                    </p>
                  </div>
                ),
              )}
            </div>
          </ScrollArea>

          <div className="shrink-0 p-3">
            {selection && (
              <div className="mb-2 overflow-hidden rounded-lg bg-background/70">
                <div className="flex items-center justify-between px-3 py-2">
                  <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                    {t("sharing.selection")}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-muted-foreground">
                      {(() => {
                        const s = getNearestPageNum(selection.start) ?? "";
                        const e = getNearestPageNum(selection.end) ?? "";
                        return s === e
                          ? t("sharing.page", { page: s })
                          : t("sharing.page_range", { start: s, end: e });
                      })()}
                    </span>
                    <button
                      onClick={() => setSelection(null)}
                      className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-destructive/15 text-destructive transition-colors hover:bg-destructive/25 group"
                      aria-label={t("sharing.clear_selection")}
                    >
                      <span className="text-[14px] leading-none opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                        ×
                      </span>
                    </button>
                  </div>
                </div>
                <div className="px-3 py-2">
                  <p className="text-xs text-muted-foreground leading-relaxed line-clamp-3">
                    {truncate(
                      resolveSelectionText({
                        start: selection.start,
                        end: selection.end,
                      }),
                      160,
                    )}
                  </p>
                </div>
              </div>
            )}
            <div className="flex gap-2 items-center">
              <Avatar name={name} />
              <Input
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSend()}
                placeholder={t("sharing.comment_placeholder")}
                disabled={!connected || !canComment}
                className="h-8 text-sm flex-1"
              />
              <Button
                size="icon"
                className="h-8 w-8 shrink-0"
                onClick={handleSend}
                disabled={!connected || !canComment || !comment.trim()}
              >
                <Send className="h-3.5 w-3.5" />
              </Button>
            </div>
            {connected && !canComment && (
              <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                {t("sharing.comment_locked")}
              </p>
            )}
          </div>
        </TabsContent>

        <TabsContent
          value="info"
          className="flex flex-1 flex-col min-h-0 mt-0 data-[state=inactive]:hidden"
        >
          <ScrollArea className="flex-1 min-h-0">
            <div className="p-3 space-y-2">
              <div className="text-[11px] uppercase tracking-wide text-muted-foreground px-1">
                {t("sharing.participants", { count: participants.length })}
              </div>
              {participants.map((u) => (
                <div
                  key={u.id}
                  className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-muted/40"
                >
                  <Avatar name={u.name} />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate">{u.name}</div>
                    <div className="mt-0.5">
                      <RoleBadge role={u.role} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>

          <div className="shrink-0 space-y-2 p-3">
            {identity.role !== "host" && (
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-start gap-2 text-destructive hover:text-destructive hover:bg-destructive/10"
                onClick={() => {
                  disconnect();
                  navigate("/dashboard/present");
                }}
              >
                <LogOut className="h-3.5 w-3.5" />
                {t("sharing.leave_session")}
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-start gap-2 text-muted-foreground"
              onClick={() => navigate("/dashboard/present")}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t("sharing.back")}
            </Button>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};
