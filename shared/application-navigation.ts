export const workspaceSectionRoutes = {
  categories: "/dashboard/categories",
  cloud: "/dashboard/projects/cloud",
  submissions: "/dashboard/submissions",
} as const;

export type WorkspaceSection = keyof typeof workspaceSectionRoutes;
export type ApplicationRoute =
  | "/profile"
  | (typeof workspaceSectionRoutes)[WorkspaceSection];

export function isWorkspaceSection(value: unknown): value is WorkspaceSection {
  return value === "categories" || value === "cloud" || value === "submissions";
}

export function isApplicationRoute(value: unknown): value is ApplicationRoute {
  return (
    value === "/profile" ||
    Object.values(workspaceSectionRoutes).some((route) => route === value)
  );
}
