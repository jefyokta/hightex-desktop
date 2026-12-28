import { officialDateSource } from "@/utils/academic-schedule";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { FieldPopover } from "../field-popover";
import { Input } from "@/components/ui/input";
import { Calendar } from "@/components/ui/calendar";
import { KeywordEditor } from "../keyword-editor";
import { useDocumentSettings } from "@/hooks/use-document-settings";
import { authorProfile } from "@/workspaces/editor/identity";
import { useWorkspaces } from "@/hooks/use-workspaces";
import { t } from "@/utils/lang";
import { useAppLanguage } from "@/hooks/use-app-language";
import { keywordLanguage } from "@/document-engine/category/fields";
import { fieldLabel, type EditableDocumentField } from "./hxc-field-trigger";

function valueAt(root: unknown, path: string) {
  return path.split(".").slice(1).reduce<unknown>((value, part) =>
    value && typeof value === "object" ? (value as Record<string, unknown>)[part] : undefined, root);
}

function assignPath(root: Record<string, unknown>, path: string, value: unknown) {
  const parts = path.split(".").slice(1);
  let target = root;
  for (const part of parts.slice(0, -1)) {
    const child = target[part];
    target[part] = child && typeof child === "object" ? { ...(child as object) } : {};
    target = target[part] as Record<string, unknown>;
  }
  target[parts[parts.length - 1]] = value;
}

type FieldEditorProps = {
  field: EditableDocumentField;
  onClose(): void;
  onRefresh(): void;
};

export function DocumentFieldEditor({ documentId, ...props }: FieldEditorProps & { documentId: string }) {
  const { anchor, source } = props.field;
  const language = keywordLanguage(source);
  return language
    ? <KeywordEditor documentId={documentId} language={language} anchor={anchor} onClose={props.onClose} />
    : <ValueEditor {...props} />;
}

function ValueEditor({ field, onClose, onRefresh }: FieldEditorProps) {
  useAppLanguage();
  const settings = useDocumentSettings();
  const { state } = useWorkspaces();
  const profileSource = field.source.startsWith("profile.");
  const workspace = state?.profiles.find((item) => item.id === state.activeId);
  const writableProfile = workspace?.type === "local";
  const [draft, setDraft] = useState<unknown>();
  const [profileValue, setProfileValue] = useState<unknown>();
  const stored = profileSource ? profileValue : valueAt(settings.document, field.source);
  const value = draft === undefined ? stored : draft ?? undefined;
  const [loadingProfile, setLoading] = useState(profileSource);
  const loading = profileSource ? loadingProfile : !settings.document;
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const date = value instanceof Date ? value : typeof value === "string" && value ? new Date(value) : undefined;
  const [month, setMonth] = useState(date ?? new Date());
  const dateTimestamp = date?.getTime();

  useEffect(() => {
    if (date && !Number.isNaN(dateTimestamp)) setMonth(date);
  }, [dateTimestamp]);

  useEffect(() => {
    if (profileSource) {
      let active = true;
      void authorProfile.read().then((profile) => {
        if (active) setProfileValue(valueAt(profile, field.source));
      }).catch((cause) => {
        if (!active) return;
        setLoadFailed(true);
        setError(cause instanceof Error ? cause.message : String(cause));
      }).finally(() => { if (active) setLoading(false); });
      return () => { active = false; };
    }
  }, [field.source, profileSource]);

  const managed = officialDateSource(settings.document, field.source);
  const save = async () => {
    if (managed || saving || loading || loadFailed || (profileSource && !writableProfile)) return;
    setSaving(true);
    setError("");
    try {
      if (profileSource) {
        const current = await authorProfile.read();
        const next = structuredClone(current) as unknown as Record<string, unknown>;
        assignPath(next, field.source, value);
        await authorProfile.update(next as Partial<Profile>);
      } else {
        const next = field.type === "text-list" && typeof value === "string"
          ? value.split(",").map(item => item.trim()).filter(Boolean)
          : value;
        await settings.saveSource(field.source, next);
      }
      onClose();
      if (field.type === "date") {
        toast.info(t("editor.hxc_field.date_saved"), {
          duration: 10000,
          action: {
            label: t("editor.hxc_field.refresh"),
            onClick: onRefresh,
          },
        });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  const title = fieldLabel(field.source);
  const readOnly = managed || (profileSource && !writableProfile);
  return (
    <FieldPopover
      anchor={field.anchor}
      title={title}
      saving={saving}
      disabled={loading || readOnly || loadFailed}
      error={error}
      onSave={save}
      onClose={onClose}
      saveLabel={t(profileSource ? "editor.hxc_field.save_profile" : "editor.hxc_field.save")}
    >
      <header className="space-y-1">
        <h2 className="text-sm font-semibold">{title}</h2>
        {managed && <p className="text-xs">{t("cloud_academic.schedule")}</p>}
        {profileSource && <p className="text-xs text-muted-foreground">{t(readOnly ? "editor.hxc_field.profile_readonly" : "editor.hxc_field.profile_scope")}</p>}
      </header>
      {loading ? <p role="status" className="text-sm text-muted-foreground">{t("common.loading")}</p> : !loadFailed && (
        <fieldset disabled={saving || readOnly} className="min-w-0">
          {field.type === "boolean" ? (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={Boolean(value)} onChange={event => setDraft(event.target.checked)} />
              {t("editor.hxc_field.enabled")}
            </label>
          ) : field.type === "date" ? (
            <Calendar mode="single" selected={date} month={month} onMonthChange={setMonth} onSelect={selected => setDraft(selected ?? null)} />
          ) : (
            <Input
              aria-label={title}
              value={Array.isArray(value) ? value.join(", ") : typeof value === "string" ? value : ""}
              onChange={event => setDraft(event.target.value)}
            />
          )}
        </fieldset>
      )}
    </FieldPopover>
  );
}
