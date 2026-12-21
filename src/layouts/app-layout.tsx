import { useAppLanguage } from "@/hooks/use-app-language";
import { InboxProvider } from "@/components/inbox/inbox-provider";
import { InboxBell } from "@/components/inbox/inbox-bell";
import { WorkspaceGuide } from "@/components/dashboard/workspace-guide";
import { useUIGuide } from "@/hooks/use-ui-guide";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { Cloud, HardDrive, Menu, Settings, WifiOff } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useCallback } from "react";
import { Sidebar } from "@/components/dashboard/sidebar";
import { workspacePageLabel } from "@/components/dashboard/navigation";
import { PageHeaderSlotContext } from "@/components/dashboard/page-header-slot";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { isMac } from "@/utils/is-mac";
import { HighTexDB } from "@/editor/storage/hightex-db";
import { Manager } from "@/editor/manager";
import { useUser } from "@/hooks/use-user";
import { useOnline } from "@/hooks/use-online";
import { useWorkspaces } from "@/hooks/use-workspaces";
import { t } from "@/utils/lang";
import { recentDocuments } from "@/utils/document-list";
import "@/css/workspace.css";
import {
  SubmissionOverviewProvider,
  useSubmissionOverview,
} from "@/context/submission-overview-context";

export const AppLayout = () => (
  <SubmissionOverviewProvider>
    <InboxProvider>
      <WorkspaceLayout />
    </InboxProvider>
  </SubmissionOverviewProvider>
);

const WorkspaceLayout = () => {
  useAppLanguage();
  const { pathname, search, hash } = useLocation();
  const contentRef = useRef<HTMLDivElement>(null);
  const [pageHeaderSlot] = useState(() => document.createElement("div"));
  // The page header mounts above the scroll container, so it stays put while
  // only the page body scrolls.
  const attachPageHeader = useCallback(
    (node: HTMLDivElement | null) => {
      node?.appendChild(pageHeaderSlot);
    },
    [pageHeaderSlot],
  );
  const overview = useSubmissionOverview();
  const guide = useUIGuide(
    "workspace",
    pathname === "/profile" ||
      pathname === "/profile/cv" ||
      pathname === "/workspaces",
  );
  const online = useOnline();
  const { state: workspaceState, error: workspaceError } = useWorkspaces();
  const { user } = useUser();
  const accountId = user && user.id;
  // Keep unsent notes in memory while navigating, scoped to this workspace and account.
  const cloudNotes = useMemo(
    () => ({ current: new Map<string, string>() }),
    [workspaceState?.activeId, accountId],
  );
  const [recent, setRecent] = useState<HighTexDocument[]>([]);
  const [navigationOpen, setNavigationOpen] = useState(false);

  const activeWorkspace = workspaceState?.profiles.find(
    (profile) => profile.id === workspaceState.activeId,
  );

  const cloud = activeWorkspace?.type === "cloud" || activeWorkspace?.pendingCloudBinding;
  const WorkspaceIcon = !online ? WifiOff : cloud ? Cloud : HardDrive;

  // Route changes reuse the same scroll container; without this a new page
  // opens at the previous page's scroll offset. Hash navigation owns its
  // scroll position instead.
  useLayoutEffect(() => {
    if (hash) return;
    contentRef.current?.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname, search, hash]);

  useEffect(() => {
    let alive = true;
    let revision = 0;
    const fillRecent = async () => {
      const request = ++revision;
      const docs = await HighTexDB.getMainDocuments();
      if (!alive || request !== revision) return;
      setRecent(recentDocuments(docs).slice(0, 5));
    };
    const refresh = () => {
      void fillRecent().catch(console.error);
    };
    refresh();
    const offUpdated = Manager.app.on("document:updated", refresh);
    const offDeleted = Manager.app.on("documents:deleted", refresh);
    return () => {
      alive = false;
      offUpdated();
      offDeleted();
    };
  }, []);

  if (!workspaceState) {
    return (
      <main className="workspace flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        {workspaceError || t("common.loading")}
      </main>
    );
  }

  return (
    <div
      className="workspace workspace-shell flex h-screen flex-col overflow-hidden text-foreground"
    >
      {isMac && <div className="drag-bar workspace-titlebar" aria-hidden="true" />}
      <a
        href="#workspace-content"
        className="sr-only z-50 rounded-lg bg-background p-3 focus:not-sr-only focus:absolute"
      >
        {t("workspace.skip_content")}
      </a>
      <div className="flex min-h-0 flex-1">
        <div id="workspace-rail" className="workspace-rail hidden lg:block">
          <Sidebar
            workspaceState={workspaceState}
            recent={recent}
            onGuide={() => void guide.replay()}
          />
        </div>
        <div className="workspace-desk flex min-h-0 min-w-0 flex-1 flex-col py-3">
          <div className="workspace-toolbar flex shrink-0 items-center gap-2">
            <button
              type="button"
              className="workspace-tool grid lg:hidden"
              data-tour="workspace-navigation"
              aria-label={t("workspace.open_navigation")}
              onClick={() => setNavigationOpen(true)}
            >
              <Menu className="size-5" />
            </button>
            <div className="workspace-status flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
              <WorkspaceIcon aria-hidden="true" className="size-4 shrink-0" />
              <span className="truncate font-medium text-foreground">{activeWorkspace?.name}</span>
              <span className={online ? "max-sm:sr-only" : "text-(--workspace-warning)"}>
                {online
                  ? t(cloud ? "workspace.cloud_workspace" : "workspace.local_workspace")
                  : t("splash.offline")}
              </span>
            </div>
            <div className="ml-auto flex items-center gap-1">
              <InboxBell />
              <NavLink
                to="/settings"
                className="workspace-tool grid"
                aria-label={t("settings.title")}
                title={t("settings.title")}
              >
                <Settings className="size-4.5" />
              </NavLink>
            </div>
          </div>
          <div className="workspace-topbar relative z-10 shrink-0 my-1">
            <div className="mx-auto flex w-full max-w-6xl items-center gap-3">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <div ref={attachPageHeader} className="workspace-title min-w-0 flex-1" />
                <p className="workspace-fallback-title truncate text-sm font-medium">
                  {t(
                    pathname.startsWith("/dashboard/submissions") &&
                      overview?.result?.audience === "advisor"
                      ? "mentoring.title"
                      : workspacePageLabel(pathname),
                  )}
                </p>
              </div>
            </div>
          </div>
          <main className="workspace-panel relative flex min-h-0 flex-1 flex-col ">
            <div
              ref={contentRef}
              id="workspace-content"
              tabIndex={-1}
              className="has-scrollbar  min-h-0 flex-1 overflow-auto overscroll-none outline-none"
            >
              <PageHeaderSlotContext.Provider value={pageHeaderSlot}>
                <div
                  key={pathname}
                  className="workspace-body mx-auto min-h-full w-full max-w-6xl space-y-5 pb-10"
                >
                  <Outlet context={{ cloudNotes }} />
                </div>
              </PageHeaderSlotContext.Provider>
            </div>
          </main>
        </div>
      </div>
      <Dialog open={navigationOpen} onOpenChange={setNavigationOpen}>
        <DialogContent
          overlayClassName="workspace-drawer-overlay"
          className="workspace workspace-drawer left-0 w-64 max-w-[85vw] translate-x-0 translate-y-0 gap-0 rounded-none p-0 sm:max-w-64"
        >
          <DialogTitle className="sr-only">
            {t("workspace.navigation")}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {t("workspace.navigation_description")}
          </DialogDescription>
          <Sidebar
            workspaceState={workspaceState}
            recent={recent}
            onGuide={() => void guide.replay()}
            onNavigate={() => setNavigationOpen(false)}
          />
        </DialogContent>
      </Dialog>
      <WorkspaceGuide guide={guide} />
    </div>
  );
};
