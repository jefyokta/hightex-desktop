import { useId } from "react";
import { GraduationCap } from "lucide-react";
import { AdvisorFields } from "@/components/advisor-fields";
import { CommitteeFields } from "@/components/committee-fields";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { t } from "@/utils/lang";

export type EditableProfile = Omit<Profile, "cv">;

export function ProfileFields({
  profile,
  onChange,
  disabled = false,
}: {
  profile: EditableProfile;
  onChange(patch: Partial<Profile>): void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <>
      <div data-tour="default-profile-identity" className="profile-fields">
        {(["name", "nim"] as const).map(field => (
          <div key={field} className="min-w-0 space-y-1.5">
            <Label htmlFor={id + field}>{t(`settings.profile.${field}.label`)}</Label>
            <Input
              id={id + field}
              value={profile[field]}
              disabled={disabled}
              aria-describedby={id + field + "-hint"}
              onChange={event => onChange({ [field]: event.target.value })}
            />
            <p id={id + field + "-hint"} className="text-xs text-muted-foreground">
              {t(`settings.profile.${field}.description`)}
            </p>
          </div>
        ))}
      </div>
      <div className="profile-academics">
        <section>
          <h2><GraduationCap aria-hidden />{t("profile.advisors_title")}</h2>
          <AdvisorFields profile={profile} readOnly={disabled} onChange={onChange} />
        </section>
        <CommitteeFields
          value={profile.committee}
          disabled={disabled}
          onChange={committee => onChange({ committee })}
        />
      </div>
    </>
  );
}
