import Hightex from "@/assets/hightex.svg";
import { useIPC } from "@/hooks/use-ipc";
import { useAppLanguage } from "@/hooks/use-app-language";
import { BookOpen, CircleHelp, FileText } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import { enUS, id as indonesian } from "date-fns/locale";
import { toast } from "sonner";
import type { DocumentListItem } from "@/utils/document-list";
import { ParsedItalic } from "@/utils/parse-italic";
import { t } from "@/utils/lang";
import { WorkspaceMenu } from "./workspace-menu";
import { isWorkspacePageActive, type workspaceLinks } from "./navigation";

type Props = {
  workspaceState: WorkspaceState;
  links: ReturnType<typeof workspaceLinks>;
  recent?: DocumentListItem[];
  onNavigate?: () => void;
  onGuide?: () => void;
};

export async function openWorkspaceDocument(doc: DocumentListItem) {
  try {
    await useIPC("editor").editor.open(doc.id, doc.file);
  } catch (error) {
    toast.error(t("open_file.open_failed"), {
      description: error instanceof Error ? error.message : String(error),
    });
  }
}

export const Sidebar = ({
  workspaceState,
  links,
  recent = [],
  onNavigate,
  onGuide,
}: Props) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const language = useAppLanguage();
  const activeWorkspace = workspaceState.profiles.find(
    (profile) => profile.id === workspaceState.activeId,
  );
  const go = (path: string) => {
    navigate(path);
    onNavigate?.();
  };
  const item = ({ path, Icon, label }: Props["links"][number]) => (
    <button
      key={path}
      type="button"
      className="workspace-nav-item"
      aria-current={isWorkspacePageActive(pathname, path) ? "page" : undefined}
      onClick={() => go(path)}
    >
      <span className="workspace-nav-icon" aria-hidden="true">
        <Icon size={17} />
      </span>
      <span className="truncate">{t(label)}</span>
    </button>
  );

  return (
    <aside
      className="flex h-full min-h-0 w-full shrink-0 flex-col px-2 pb-2 pt-3"
      aria-label={t("workspace.navigation")}
    >
      <button
        type="button"
        className="workspace-logo mb-5 flex shrink-0 items-center gap-2.5 self-start rounded-md px-4 py-1 focus-visible:outline-2 focus-visible:outline-ring"
        aria-label={t("workspace.home")}
        onClick={() => go("/")}
      >
        <img src={Hightex} className="size-7" alt="" />
        HighTex
      </button>
      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto [scrollbar-width:none] pb-3">
        <nav aria-label={t("workspace.primary")} className="space-y-0.5 px-1">
          <p className="workspace-eyebrow px-3 pb-2">{t("workspace.title")}</p>
          {links.filter(page => page.group === "primary").map(item)}
        </nav>
        <nav aria-label={t("workspace.tools")} className="space-y-0.5 px-1">
          <p className="workspace-eyebrow px-3 pb-2">{t("workspace.tools")}</p>
          {links.filter(page => page.group === "tools").map(item)}
        </nav>
        <section aria-label={t("workspace.recent")} className="px-1">
          <p className="workspace-eyebrow px-3 pb-2">{t("workspace.recent")}</p>
          {recent.length === 0 ? (
            <p className="px-3 text-xs leading-relaxed text-muted-foreground">
              {t("workspace.no_recent")}
            </p>
          ) : (
            <div className="space-y-1">
              {recent.slice(0, 5).map((doc) => {
                const date = doc.updatedAt
                  ? new Date(doc.updatedAt)
                  : undefined;
                const time =
                  date && Number.isFinite(date.getTime())
                    ? formatDistanceToNow(date, {
                        addSuffix: true,
                        locale: language === "id" ? indonesian : enUS,
                      })
                    : t("workspace.no_activity");
                return (
                  <button
                    type="button"
                    key={doc.id}
                    title={doc.title}
                    onClick={() => {
                      void openWorkspaceDocument(doc);
                      onNavigate?.();
                    }}
                    className="workspace-list-row flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left"
                  >
                    <FileText className="mt-0.5 size-[17px] shrink-0 text-muted-foreground" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-[13px] leading-snug font-medium [overflow-wrap:anywhere]">
                        <ParsedItalic
                          text={doc.title || t("common.untitled_document")}
                        />
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {time}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
      <div data-sidebar-footer className="shrink-0 space-y-1 px-1 pt-2">
        <button
          type="button"
          className="workspace-nav-item"
          onClick={async () => {
            try {
              const url = await useIPC("hightex").hightex.serverUrl("/docs");
              await useIPC("file").file.openExternal(url);
              onNavigate?.();
            } catch {
              toast.error(t("guide.docs_failed"));
            }
          }}
        >
          <span className="workspace-nav-icon" aria-hidden="true">
            <BookOpen size={17} />
          </span>
          <span>{t("guide.docs")}</span>
        </button>
        <button
          type="button"
          className="workspace-nav-item disabled:pointer-events-none disabled:opacity-50"
          onClick={() => {
            onNavigate?.();
            onGuide?.();
          }}
          disabled={!onGuide}
        >
          <span className="workspace-nav-icon" aria-hidden="true">
            <CircleHelp size={17} />
          </span>
          <span>{t("guide.replay")}</span>
        </button>
        <WorkspaceMenu
          state={workspaceState}
          active={activeWorkspace}
          onNavigate={go}
        />
      </div>
    </aside>
  );
};
