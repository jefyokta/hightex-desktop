export const workspaceSectionRoutes = {
  categories: "/dashboard/categories",
  cloud: "/dashboard/projects/cloud",
  submissions: "/dashboard/submissions",
} as const;

export type WorkspaceSection = keyof typeof workspaceSectionRoutes;
export type ReviewRoute = `/dashboard/submissions/${string}/${string}?panel=revisions`;
export function isReviewRoute(value: unknown): value is ReviewRoute {
  return typeof value === "string" && /^\/dashboard\/submissions\/[a-zA-Z0-9_-]{1,128}\/[a-zA-Z0-9_-]{1,128}\?panel=revisions$/.test(value);
}

export type ApplicationRoute =
  | ReviewRoute
  | "/profile"
  | (typeof workspaceSectionRoutes)[WorkspaceSection];

export function isWorkspaceSection(value: unknown): value is WorkspaceSection {
  return value === "categories" || value === "cloud" || value === "submissions";
}

export function isApplicationRoute(value: unknown): value is ApplicationRoute {
  return (
    value === "/profile" || isReviewRoute(value) ||
    Object.values(workspaceSectionRoutes).some((route) => route === value)
  );
}
