import { Page } from "@/components/dashboard/page";
import { WorkspaceProfiles } from "@/components/workspace-profiles";
import { t } from "@/utils/lang";

export const Workspaces = () => (
  <Page
    tone="ink"
    title={t("workspace_profiles.title")}
    description={t("workspace_profiles.description")}
  >
    <WorkspaceProfiles />
  </Page>
);
