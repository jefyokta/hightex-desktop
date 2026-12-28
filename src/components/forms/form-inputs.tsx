import { useIPC } from "@/hooks/use-ipc";
import { Disclosure } from "@/components/ui/disclosure";
import { useState } from "react";
import { ArrowUpRight, RotateCcw } from "lucide-react";
import { Link } from "react-router-dom";
import { Input } from "@/components/ui/input";
import { ListFilter } from "@/components/dashboard/list-filter";
import { Button } from "@/components/ui/button";
import { FormDocumentPicker } from "./form-document-picker";
import { ParsedItalic } from "@/utils/parse-italic";
import { t } from "@/utils/lang";
import { displayDate, EVENT_TIME_ZONES, type FormData, type FormStage } from "@/forms/model";
import {
  GENERAL_FORM_FIELDS,
  IDENTITY_FORM_FIELDS,
  INTERNSHIP_FORM_FIELDS,
  SCHEDULE_FORM_FIELDS,
  facultyFormFields,
  formFieldValue,
  formFieldProblem,
  changeFormField,
  type FormField,
} from "@/forms/fields";

export type FormInputContext = { source: FormData; data: FormData };
type Row = {
  field: FormField;
  id: string;
  data: FormData;
  stage: FormStage;
  locked: boolean;
  stageLabel?: string;
};
const inputId = (id: string) => `forms-field-${id.replace(/\./g, "-")}`;
/** One data panel for the entire workspace package, independent of the previewed PDF. */
export function FormInputs({
  contexts,
  stage,
  documents,
  selectedDocument,
  internId,
  onInternChange,
  onChange,
  onReset,
}: {
  contexts: Record<FormStage, FormInputContext>;
  stage: FormStage;
  documents: HighTexDocument[];
  selectedDocument?: HighTexDocument;
  internId: string;
  onInternChange(id: string): void;
  onChange(stage: FormStage, data: FormData): void;
  onReset(): void;
}) {
  const active = contexts[stage];
  const rows = (
    fields: FormField[],
    kind: "identity" | "general" | "intern" | "faculty" | FormStage,
  ): Row[] =>
    fields.map((field) => {
      const fieldStage =
        kind === "proposal" || kind === "defense" ? kind : stage;
      const { data, source } = contexts[fieldStage];
      const external = kind === "identity" || kind === "faculty";
      const fromSource =
        Boolean(formFieldValue(source, field.key).trim()) &&
        !["program", "city"].includes(field.key);
      return {
        field,
        id: `${kind === "proposal" || kind === "defense" ? kind + "." : ""}${field.key}`,
        data,
        stage: fieldStage,
        locked: external || fromSource || (selectedDocument?.cloudAcademic?.schedule?.[fieldStage] !== undefined &&
          ["eventDate", "eventTime", "eventPlace"].includes(field.key)),
        stageLabel:
          kind === "proposal" || kind === "defense"
            ? t(`forms.${kind}`)
            : undefined,
      };
    });
  const identity = rows(IDENTITY_FORM_FIELDS, "identity");
  const general = rows(GENERAL_FORM_FIELDS, "general");
  const intern =
    stage === "proposal" ? rows(INTERNSHIP_FORM_FIELDS, "intern") : [];
  const schedule = rows(SCHEDULE_FORM_FIELDS, stage);
  const faculty = rows(facultyFormFields(active.data), "faculty");
  const all = [...identity, ...general, ...intern, ...schedule, ...faculty];
  const issues = all.flatMap((row) => {
    const problem = formFieldProblem(row.field, row.data);
    return problem ? [{ row, problem }] : [];
  });
  const invalid = issues.filter(issue => issue.problem !== "missing");
  const optional = issues.filter(issue => issue.problem === "missing" && !issue.row.field.required);
  const [reviewOpen, setReviewOpen] = useState(false);
  const jumpTo = (row: Row) => {
    setReviewOpen(false);
    requestAnimationFrame(() => {
      const field = document.getElementById(inputId(row.id));
      field?.scrollIntoView({ block: "nearest" });
      field?.focus({ preventScroll: true });
    });
  };
  const render = (row: Row) => {
    const { field, data, locked, stage: fieldStage } = row;
    const value = formFieldValue(data, field.key);
    const problem = formFieldProblem(field, data);
    const invalid = problem && problem !== "missing";
    const id = inputId(row.id);
    const label = field.label + (row.stageLabel ? ` · ${row.stageLabel}` : "");
    const isTitle = field.key === "title" || field.key === "internTitle";
    if (locked)
      return (
        <div
          key={row.id}
          data-form-field={row.id}
          className={`min-w-0 space-y-1.5 ${isTitle ? "sm:col-span-2" : ""}`}
        >
          <p className="text-xs text-muted-foreground">{field.label}</p>
          <p
            id={id}
            tabIndex={-1}
            aria-label={label}
            className="[overflow-wrap:anywhere] rounded-sm text-sm leading-snug outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            {value ? (
              isTitle ? (
                <ParsedItalic text={value} />
              ) : field.type === "date" && !invalid ? (
                displayDate(value)
              ) : (
                value
              )
            ) : (
              <span className="text-muted-foreground">
                {t("forms.data_not_set")}
              </span>
            )}
          </p>
          {invalid && (
            <p className="text-xs text-destructive">
              {t(`forms.data_error_${problem}`)}
            </p>
          )}
        </div>
      );
    const input = (
      <Input
        id={id}
        className={field.key === "eventTime" ? "flex-1 basis-28" : undefined}
        value={value}
        aria-label={label}
        aria-invalid={Boolean(invalid)}
        aria-describedby={invalid ? `${id}-hint` : undefined}
        placeholder={t(
          field.required ? "forms.data_required_empty" : "forms.optional",
        )}
        type={field.type ?? "text"}
        inputMode={
          field.key === "gpa"
            ? "decimal"
            : field.key === "credits"
              ? "numeric"
              : undefined
        }
        maxLength={isTitle ? 1000 : 300}
        onChange={(event) =>
          onChange(
            fieldStage,
            changeFormField(data, field.key, event.target.value),
          )
        }
      />
    );
    return (
      <div
        key={row.id}
        data-form-field={row.id}
        className={isTitle ? "min-w-0 space-y-1.5 col-span-full" : "min-w-0 space-y-1.5"}
      >
        <label htmlFor={id} className="block text-[13px] font-medium">
          {field.label}
          {field.required && (
            <span className="ml-1 text-muted-foreground" aria-hidden="true">
              *
            </span>
          )}
        </label>
        {field.key === "eventTime" ? (
          <div className="flex flex-wrap items-center gap-2">
            {input}
            <ListFilter<FormData["eventTimeZone"]>
              id={inputId(`${fieldStage}.eventTimeZone`)}
              className="w-auto data-[size=default]:h-8"
              label={`${t("forms.event_time_zone")} · ${row.stageLabel}`}
              value={data.eventTimeZone}
              options={EVENT_TIME_ZONES.map(zone => ({
                value: zone,
                label: zone || t("forms.no_time_zone"),
              }))}
              onChange={eventTimeZone => onChange(fieldStage, { ...data, eventTimeZone })}
            />
          </div>
        ) : (
          input
        )}
        {isTitle && value.includes("_") && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            <ParsedItalic text={value} />
          </p>
        )}
        {invalid && (
          <p id={`${id}-hint`} className="text-xs text-destructive">
            {t(`forms.data_error_${problem}`)}
            {field.type && ` (${value})`}
          </p>
        )}
      </div>
    );
  };
  return (
    <section data-form-data-panel className="forms-data-layout grid min-w-0 items-start gap-5">
      <div className="forms-groups min-w-0 space-y-4">
        <section className="space-y-3">
          <header data-tour="forms-inputs" className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold">{t("forms.administration")}</h2>
            <Button type="button" variant="secondary" size="sm" onClick={onReset}>
              <RotateCcw className="size-3.5" />
              {t("forms.data_reset")}
            </Button>
          </header>
          <div className="forms-fields">{general.map(render)}</div>
        </section>
        <section className="space-y-3">
          <h2 className="text-base font-semibold">{t("forms.schedule")}</h2>
          {selectedDocument?.cloudAcademic?.schedule?.[stage] !== undefined && (
            <p className="text-xs text-muted-foreground">
              {t(selectedDocument.cloudAcademic.schedule[stage] ? "cloud_academic.schedule" : "cloud_academic.unscheduled")}
            </p>
          )}
          <div className="forms-fields">{schedule.map(render)}</div>
        </section>
        {stage === "proposal" && (
          <section className="space-y-3">
            <h2 className="text-base font-semibold">{t("forms.data_internship")}</h2>
            <FormDocumentPicker
              id="forms-intern-document"
              documents={documents}
              value={internId}
              onChange={onInternChange}
              internship
            />
            <div className="forms-fields">{intern.map(render)}</div>
          </section>
        )}
        <section className="space-y-3">
          <h2 className="text-base font-semibold">{t("forms.people")}</h2>
          <div className="forms-fields">{faculty.map(render)}</div>
        </section>
      </div>
      <aside data-form-data-review className="min-w-0 space-y-3">
        <section className="forms-identity space-y-4 rounded-xl p-4">
          <h2 className="workspace-highlight text-sm font-semibold">{t("forms.identity")}</h2>
          <div className="grid min-w-0 gap-3">{identity.map(render)}</div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="secondary" size="sm">
              <Link to="/profile">{t("profile.title")}<ArrowUpRight /></Link>
            </Button>
            {selectedDocument && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => useIPC("editor").editor.open(selectedDocument.id, selectedDocument.file)}
              >
                {t("forms.data_open_document")}<ArrowUpRight />
              </Button>
            )}
          </div>
        </section>
        {invalid.length > 0 && (
          <div role="status" className="space-y-1 px-2 text-xs text-destructive">
            <p>{t("forms.data_fix_before_export")}</p>
            {invalid.map(({ row }) => (
              <button key={row.id} type="button" className="block py-1 font-medium underline" onClick={() => jumpTo(row)}>
                {row.field.label}
              </button>
            ))}
          </div>
        )}
        {optional.length > 0 && (
          <Disclosure
            open={reviewOpen}
            onOpenChange={setReviewOpen}
            contentClassName="mt-1 p-1"
            triggerClassName="bg-muted px-4 py-3 text-xs font-medium hover:bg-accent hover:text-foreground"
            label={t("forms.optional_empty", { count: optional.length })}
          >
            <div className="grid gap-1">
              {optional.map(({ row }) => (
                <button
                  key={row.id}
                  type="button"
                  className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-muted"
                  onClick={() => jumpTo(row)}
                >
                  {row.field.label}
                  <ArrowUpRight className="size-3.5 shrink-0" />
                </button>
              ))}
            </div>
          </Disclosure>
        )}
      </aside>
    </section>
  );
}
