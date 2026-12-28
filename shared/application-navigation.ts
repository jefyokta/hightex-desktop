export const workspaceSectionRoutes = {
  categories: "/dashboard/categories",
  cloud: "/dashboard/projects/cloud",
  submissions: "/dashboard/submissions",
} as const;

export type WorkspaceSection = keyof typeof workspaceSectionRoutes;
const guideDestinations = [
  ...Object.values(workspaceSectionRoutes),
  "/dashboard/projects/local", "/dashboard/citation", "/dashboard/forms",
  "/dashboard/lecturers", "/dashboard/notifications", "/dashboard/splitter",
  "/workspaces", "/settings", "/profile",
] as const;

export function guideDestination(url: URL) {
  return guideDestinations.find(path => url.href === "hightex://open" + path);
}

export type ReviewRoute = `/dashboard/submissions/${string}/${string}?panel=revisions`;
export function isReviewRoute(value: unknown): value is ReviewRoute {
  return typeof value === "string" && /^\/dashboard\/submissions\/[a-zA-Z0-9_-]{1,128}\/[a-zA-Z0-9_-]{1,128}\?panel=revisions$/.test(value);
}

type DocumentRoute = `${(typeof workspaceSectionRoutes)["cloud" | "submissions"]}?localDocumentId=${string}`;

export function workspaceRoute(
  section: WorkspaceSection | ReviewRoute,
  documentId: string,
): ApplicationRoute {
  if (isReviewRoute(section)) return section;
  if (section === "categories") return workspaceSectionRoutes.categories;
  return `${workspaceSectionRoutes[section]}?localDocumentId=${encodeURIComponent(documentId)}`;
}

export type ApplicationRoute =
  | "/settings#settings-mcp"
  | "/settings#settings-mcp-guide"
  | DocumentRoute
  | ReviewRoute
  | (typeof guideDestinations)[number];

export function isWorkspaceSection(value: unknown): value is WorkspaceSection {
  return value === "categories" || value === "cloud" || value === "submissions";
}

export function isApplicationRoute(value: unknown): value is ApplicationRoute {
  if (typeof value !== "string") return false;
  for (const route of [workspaceSectionRoutes.cloud, workspaceSectionRoutes.submissions]) {
    const prefix = route + "?localDocumentId=";
    if (value.startsWith(prefix))
      return /^(?:[A-Za-z0-9_.!~*'()-]|%[0-9A-Fa-f]{2})+$/.test(value.slice(prefix.length));
  }
  return value === "/settings#settings-mcp" || value === "/settings#settings-mcp-guide" ||
    isReviewRoute(value) || guideDestinations.some(route => route === value);
}
