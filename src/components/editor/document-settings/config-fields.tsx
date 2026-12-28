import { BriefcaseBusiness, CalendarDays, Landmark } from "lucide-react";
import { DatePickerInput } from "@/components/ui/date-picker";
import { Button } from "@/components/ui/button";
import { calendarDay, readCalendarDay } from "@/utils/thesis-dates";
import { t } from "@/utils/lang";
import { SettingsField, SettingsSection } from "./fields";

interface ConfigFieldsProps {
  value: HighTexConfig;
  onChange(patch: Partial<HighTexConfig>): void;
}

export function FacultyOfficialFields({
  value,
  onChange,
}: ConfigFieldsProps) {
  return (
    <SettingsSection
      icon={Landmark}
      title={t("document_profile.faculty_officials")}
    >
      <OfficialFields
        value={value.kaprodi}
        nameLabel={t("editor.expandable.setting.kaprodi_name")}
        nipLabel={t("editor.expandable.setting.kaprodi_nip")}
        onChange={(kaprodi) => onChange({ kaprodi })}
      />
      <OfficialFields
        value={value.dekan}
        nameLabel={t("editor.expandable.setting.dekan_name")}
        nipLabel={t("editor.expandable.setting.dekan_nip")}
        onChange={(dekan) => onChange({ dekan })}
      />
    </SettingsSection>
  );
}

function OfficialFields({
  value,
  nameLabel,
  nipLabel,
  onChange,
}: {
  value?: HighTexConfig["kaprodi"];
  nameLabel: string;
  nipLabel: string;
  onChange(value: NonNullable<HighTexConfig["kaprodi"]>): void;
}) {
  return (
    <>
      <SettingsField
        label={nameLabel}
        value={value?.name ?? ""}
        onChange={(name) => onChange({ ...value, name })}
      />
      <SettingsField
        label={nipLabel}
        value={value?.nip ?? ""}
        onChange={(nip) => onChange({ ...value, nip })}
      />
    </>
  );
}

export function ThesisDateFields({
  value, onChange, isIntern, suggestedDefenseDate, schedule,
}: ConfigFieldsProps & { isIntern: boolean; suggestedDefenseDate?: string; schedule?: AcademicSchedule }) {
  const suggestion = schedule?.defense === undefined && readCalendarDay(suggestedDefenseDate);
  return (
    <SettingsSection icon={CalendarDays} title={t("editor.expandable.setting.thesis_dates")}>
      {schedule && [schedule.consent, schedule.defense, schedule.validity, schedule.statement].some(event => event !== undefined) && (
        <p className="text-xs text-muted-foreground">{t("cloud_academic.schedule")}</p>
      )}
      <DatePickerInput
        label={t("editor.expandable.setting.consent_date")}
        disabled={schedule?.consent !== undefined}
        date={value.consentDate}
        setDate={(consentDate) => onChange({ consentDate })}
      />
      {!isIntern && (
        <>
          <DatePickerInput
            label={t("editor.expandable.setting.defense_date")}
            disabled={schedule?.defense !== undefined}
            date={value.defenseDate ?? undefined}
            setDate={(date) => onChange({ defenseDate: date ?? null })}
          />
          {schedule?.defense === null && <p className="text-xs text-muted-foreground">{t("cloud_academic.unscheduled")}</p>}
          {suggestion && suggestedDefenseDate !== calendarDay(value.defenseDate) && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-auto whitespace-normal"
              onClick={() => onChange({ defenseDate: suggestion })}
            >
              {t("editor.expandable.setting.use_defense_date")} ({suggestion.toLocaleDateString("id-ID")})
            </Button>
          )}
        </>
      )}
      <DatePickerInput
        label={t("editor.expandable.setting.validity_date")}
        disabled={schedule?.validity !== undefined}
        date={value.validityDate}
        setDate={(validityDate) => onChange({ validityDate })}
      />
      <DatePickerInput
        label={t("editor.expandable.setting.statement_date")}
        disabled={schedule?.statement !== undefined}
        date={value.statementDate}
        setDate={(statementDate) => onChange({ statementDate })}
      />
    </SettingsSection>
  );
}

export function InternshipFields({
  value,
  onChange,
}: {
  value: HighTexConfig["intern"];
  onChange(intern: HighTexConfig["intern"]): void;
}) {
  return (
    <SettingsSection
      icon={BriefcaseBusiness}
      title={t("editor.expandable.setting.intern_document_info")}
    >
      <SettingsField
        label={t("editor.expandable.setting.onsite_location")}
        value={value?.onsite_at ?? ""}
        onChange={(onsite_at) => onChange({ ...value, onsite_at })}
      />
      <OfficialFields
        value={value?.advisor}
        nameLabel={t("editor.expandable.setting.internship_advisor_name")}
        nipLabel={t("editor.expandable.setting.internship_advisor_nip")}
        onChange={(advisor) => onChange({ ...value, advisor })}
      />
      <DatePickerInput
        label={t("editor.expandable.setting.intern_validity_date")}
        date={value?.validity}
        setDate={(validity) => onChange({ ...value, validity })}
      />
    </SettingsSection>
  );
}
