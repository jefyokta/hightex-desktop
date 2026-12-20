import { useId, useRef, useState } from "react";
import type { CiteUtils } from "bibtex.js";
import { LoaderCircle, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import {
  referenceEditValues,
  type ReferenceEditValues,
  type SaveReference,
} from "@/utils/reference-edit";
import { t, type LocaleKey } from "@/utils/lang";
import { CitationNameFields } from "./citation-name-fields";
import { referenceTypeLabel } from "./reference-type";

const fields: [
  keyof Omit<ReferenceEditValues, "authors" | "editors" | "type">,
  LocaleKey,
][] = [
  ["title", "citation.viewer.field_title"],
  ["year", "citation.viewer.year"],
  ["publication", "citation.viewer.publication"],
  ["publisher", "citation.viewer.publisher"],
  ["publisherPlace", "citation.viewer.publisher_place"],
  ["volume", "citation.viewer.volume"],
  ["issue", "citation.viewer.issue"],
  ["pages", "citation.viewer.pages"],
  ["edition", "citation.viewer.edition"],
  ["isbn", "citation.viewer.isbn"],
  ["issn", "citation.viewer.issn"],
  ["language", "citation.viewer.language"],
  ["doi", "citation.viewer.doi"],
  ["url", "citation.viewer.url"],
];
const types = [
  "article-journal",
  "book",
  "chapter",
  "paper-conference",
  "thesis",
  "report",
  "webpage",
  "dataset",
];

export function ReferenceEditForm({
  citation,
  onSave,
  onCancel,
  onSaved,
  onBusyChange,
  intent = "edit",
}: {
  citation: CiteUtils;
  onSave: SaveReference;
  onCancel(): void;
  onSaved(): void;
  onBusyChange(busy: boolean): void;
  intent?: "edit" | "create";
}) {
  const id = useId();
  const [original] = useState(citation);
  const [values, setValues] = useState(() => referenceEditValues(citation));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const update = <K extends keyof ReferenceEditValues>(
    field: K,
    value: ReferenceEditValues[K],
  ) => {
    setValues((current) => ({ ...current, [field]: value }));
    setError("");
  };
  return (
    <form
      data-reference-edit
      className="flex min-h-0 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        if (pending.current) return;
        pending.current = true;
        setSaving(true);
        onBusyChange(true);
        setError("");
        void (async () => {
          try {
            await onSave(original, values);
            toast.success(
              t(
                intent === "create"
                  ? "citation.external.saved"
                  : "citation.viewer.saved",
              ),
            );
            onSaved();
          } catch (cause) {
            setError(
              cause instanceof Error
                ? cause.message
                : t("citation.viewer.save_failed"),
            );
          } finally {
            pending.current = false;
            setSaving(false);
            onBusyChange(false);
          }
        })();
      }}
    >
      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain p-5 sm:p-7">
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t(
            intent === "create"
              ? "citation.external.hint"
              : "citation.viewer.edit_hint",
          )}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor={`${id}-type`}>
              {t("citation.viewer.field_type")}
            </Label>
            <NativeSelect
              id={`${id}-type`}
              name="type"
              disabled={saving}
              value={values.type}
              onChange={(event) => update("type", event.target.value)}
            >
              {!types.includes(values.type) && (
                <option value={values.type}>
                  {values.type || t("citation.viewer.types.reference")}
                </option>
              )}
              {types.map((type) => (
                <option key={type} value={type}>
                  {referenceTypeLabel(type)}
                </option>
              ))}
            </NativeSelect>
          </div>
          {fields.map(([field, label]) => (
            <div
              key={field}
              className={`space-y-2 ${["title", "publication", "doi", "url"].includes(field) ? "sm:col-span-2" : ""}`}
            >
              <Label htmlFor={`${id}-${field}`}>
                {t(label)}
                {["title", "year"].includes(field) && (
                  <span aria-hidden="true" className="text-muted-foreground">
                    {" "}
                    *
                  </span>
                )}
              </Label>
              <Input
                id={`${id}-${field}`}
                name={field}
                disabled={saving}
                value={values[field]}
                required={field === "title" || field === "year"}
                inputMode={field === "year" ? "numeric" : undefined}
                onChange={(event) => update(field, event.target.value)}
              />
            </div>
          ))}
        </div>
        {(["authors", "editors"] as const).map((role) => (
          <fieldset
            key={role}
            data-reference-names={role}
            className="min-w-0 space-y-3 border-t pt-5"
          >
            <legend className="pr-2 text-sm font-medium">
              {t(
                role === "authors"
                  ? "citation.viewer.authors"
                  : "citation.viewer.editors",
              )}
            </legend>
            <CitationNameFields
              names={values[role]}
              role={role === "editors" ? "editor" : "author"}
              disabled={saving}
              onChange={(names) => update(role, names)}
            />
          </fieldset>
        ))}
      </div>
      <footer className="shrink-0 border-t bg-muted/25 px-5 py-4 sm:px-7">
        {error && (
          <p role="alert" className="mb-3 text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={onCancel}
          >
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={saving} aria-busy={saving}>
            {saving ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            {t("editor.expandable.citation.save")}
          </Button>
        </div>
      </footer>
    </form>
  );
}
