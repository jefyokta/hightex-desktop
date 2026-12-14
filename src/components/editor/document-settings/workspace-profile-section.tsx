import { ArrowUpRight, ChevronRight, LockKeyhole, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useDialogViewport } from "@/hooks/use-dialog-viewport";
import { t } from "@/utils/lang";

const committeeLabels = {
  chair: "editor.expandable.setting.leaded_by",
  examiner1: "editor.expandable.setting.primary_examiner_name",
  examiner2: "editor.expandable.setting.secondary_examiner_name",
} as const;

export function WorkspaceProfileSection({
  profile,
  officials,
  onEdit,
}: {
  profile?: AuthorProfile;
  officials?: Pick<HighTexConfig, "kaprodi" | "dekan">;
  onEdit(): void;
}) {
  const viewport = useDialogViewport();
  const title = t("document_profile.title");
  return (
    <section data-tour="document-profile" className="mb-3 rounded-xl bg-muted p-1">
      <Dialog>
        <DialogTrigger asChild>
          <button
            type="button"
            data-tour="document-profile-details"
            className="flex w-full items-center gap-2.5 rounded-lg p-2 text-left transition-colors hover:bg-accent"
          >
            <UserRound aria-hidden className="size-4 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-muted-foreground">{title}</span>
              <span className="block truncate text-sm font-semibold">
                {profile?.name?.trim() || "—"}
              </span>
            </span>
            <ChevronRight aria-hidden className="size-4 shrink-0" />
          </button>
        </DialogTrigger>
        <DialogContent style={viewport} className="overflow-y-auto p-6 sm:max-w-lg">
          <DialogHeader className="pr-5">
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              {t(officials ? "cloud_academic.readonly" : "document_profile.workspace_only")}
            </DialogDescription>
          </DialogHeader>
          <dl className="space-y-4">
            <Person
              label={t("settings.profile.name.label")}
              name={profile?.name}
              identifier={profile?.nim}
              prefix="NIM"
            />
            <Person
              label={t("settings.profile.advisor.name.label")}
              name={profile?.advisorName}
              identifier={profile?.advisorNip}
            />
            {profile?.secondAdvisor && (
              <Person
                label={t("settings.profile.second_advisor.name.label")}
                name={profile.secondAdvisor.name}
              />
            )}
            {Object.entries(profile?.committee ?? {}).map(([role, person]) => (
              <Person
                key={role}
                label={t(committeeLabels[role as keyof AcademicCommittee])}
                name={person?.name}
              />
            ))}
            {officials && (
              <>
                <Person
                  label={t("editor.expandable.setting.program_head")}
                  name={officials.kaprodi?.name}
                  identifier={officials.kaprodi?.nip}
                />
                <Person
                  label={t("editor.expandable.setting.dean")}
                  name={officials.dekan?.name}
                  identifier={officials.dekan?.nip}
                />
              </>
            )}
          </dl>
        </DialogContent>
      </Dialog>
      <div className="flex items-center justify-between gap-1 px-1 pb-1">
        {officials && (
          <span className="flex items-center gap-1 pl-1 text-xs text-muted-foreground">
            <LockKeyhole aria-hidden className="size-3" />
            {t("editor.expandable.setting.cloud_source")}
          </span>
        )}
        <Button
          data-tour="document-profile-source"
          title={t("document_profile.edit_in_profile")}
          size="sm"
          variant="ghost"
          className="ml-auto"
          onClick={onEdit}
        >
          {t("editor.expandable.setting.open_profile")}
          <ArrowUpRight aria-hidden />
        </Button>
      </div>
    </section>
  );
}

function Person({
  label,
  name,
  identifier,
  prefix = "NIP",
}: {
  label: string;
  name?: string;
  identifier?: string;
  prefix?: "NIM" | "NIP";
}) {
  return (
    <div className="grid gap-1 [overflow-wrap:anywhere] sm:grid-cols-[2fr_3fr] sm:gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">
        {name?.trim() || "—"}
        {identifier?.trim() && (
          <span className="block text-xs font-normal text-muted-foreground">
            {prefix} {identifier}
          </span>
        )}
      </dd>
    </div>
  );
}
