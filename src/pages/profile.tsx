import { Link } from "react-router-dom";
import { Pencil } from "lucide-react";
import { DefaultProfileSection } from "@/components/default-profile-section";
import { CloudAccountSummary } from "@/components/cloud-account-summary";
import { Page } from "@/components/dashboard/page";
import { Button } from "@/components/ui/button";
import { t } from "@/utils/lang";
import { useWorkspaces } from "@/hooks/use-workspaces";
import { useProfileDraft } from "@/hooks/use-profile-draft";

export const Profile = () => {
  const { state } = useWorkspaces();
  const active = state?.profiles.find(
    (profile) => profile.id === state.activeId,
  );
  const draft = useProfileDraft();
  return (
    <Page
      tone="ink"
      className="workspace-profile"
      title={t("profile.title")}
      description={t("profile.description")}
      actions={
        <Button asChild className="workspace-primary">
          <Link data-profile-cv-link to="/profile/cv">
            <Pencil className="size-4" />
            {t("profile.edit_cv")}
          </Link>
        </Button>
      }
    >
      {active?.type === "local" ? (
        <DefaultProfileSection
          onDirtyChange={draft.onDirtyChange}
          onBusyChange={draft.onBusyChange}
        />
      ) : active?.type === "cloud" ? (
        <CloudAccountSummary email={active.accountEmail} />
      ) : null}
      {draft.guard}
    </Page>
  );
};
