import {
  Bell, Cloud, FileStack, FileText, Folder, Layers, Quote, Settings,
  SplitSquareVertical, UserRound, UsersRound, PanelsTopLeft, Contact, type LucideIcon,
} from "lucide-react";
import type { LocaleKey } from "@/utils/lang";

type PageLink = {
  path: string;
  label: LocaleKey;
  Icon: LucideIcon;
  group?: "primary" | "tools";
  cloud?: boolean;
};

export const workspacePages: PageLink[] = [
  { path: "/dashboard/projects/local", label: "workspace.documents", Icon: Folder, group: "primary" },
  { path: "/dashboard/categories", label: "settings.categories.title", Icon: Layers, group: "primary" },
  { path: "/dashboard/citation", label: "workspace.citations", Icon: Quote, group: "primary" },
  { path: "/dashboard/lecturers", label: "lecturers.title", Icon: UsersRound, group: "primary" },
  { path: "/dashboard/projects/cloud", label: "workspace.cloud_documents", Icon: Cloud, group: "primary", cloud: true },
  { path: "/dashboard/submissions", label: "workspace.submissions", Icon: FileText, group: "primary", cloud: true },
  { path: "/dashboard/notifications", label: "inbox.title", Icon: Bell, cloud: true },
  { path: "/dashboard/splitter", label: "workspace.splitter", Icon: SplitSquareVertical, group: "tools" },
  { path: "/dashboard/forms", label: "workspace.forms", Icon: FileStack, group: "tools" },
  { path: "/workspaces", label: "workspace_profiles.title", Icon: PanelsTopLeft },
  { path: "/profile/cv", label: "document_profile.cv_title", Icon: Contact },
  { path: "/profile", label: "profile.title", Icon: UserRound },
  { path: "/settings", label: "settings.title", Icon: Settings },
];

export function workspaceLinks(cloud: boolean, advisor: boolean, inbox: boolean) {
  const pages = workspacePages.filter(page =>
    (!page.cloud || cloud) && (page.path !== "/dashboard/notifications" || inbox),
  );
  if (!advisor) return pages;
  return [
    { path: "/dashboard/submissions", label: "mentoring.title" as const, Icon: UsersRound, group: "primary" as const },
    ...pages.filter(page => page.path !== "/dashboard/submissions"),
  ];
}

export const isWorkspacePageActive = (pathname: string, path: string) =>
  (path === "/dashboard/projects/local" && pathname === "/dashboard") ||
  pathname === path ||
  pathname.startsWith(`${path}/`);

export const workspacePageLabel = (pathname: string): LocaleKey =>
  workspacePages.find(({ path }) => isWorkspacePageActive(pathname, path))
    ?.label ?? "workspace.title";
