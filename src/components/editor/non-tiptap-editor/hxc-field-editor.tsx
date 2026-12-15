import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { useDocumentSettings } from "@/hooks/use-document-settings";
import { useIPC } from "@/hooks/use-ipc";
import { useWorkspaces } from "@/hooks/use-workspaces";
import { t } from "@/utils/lang";
import { useAppLanguage } from "@/hooks/use-app-language";
import { editableCategorySources } from "@/document-engine/category/fields";

export type EditableDocumentField = {
  anchor: HTMLElement;
  key: string;
  source: string;
  type: CategoryField["type"];
};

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

export function isEditableHxcSource(source: string) {
  return editableCategorySources.has(source);
}

export function DocumentFieldEditor({ field, onClose, onRefresh }: { field: EditableDocumentField; onClose(): void; onRefresh(): void }) {
  useAppLanguage();
  const settings = useDocumentSettings();
  const { state } = useWorkspaces();
  const virtualRef = useRef(field.anchor);
  virtualRef.current = field.anchor;
  const profileSource = field.source.startsWith("profile.");
  const workspace = state?.profiles.find((item) => item.id === state.activeId);
  const writableProfile = workspace?.type === "local";
  const [value, setValue] = useState<unknown>();
  const [loading, setLoading] = useState(profileSource);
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
      void useIPC("profile").profile.get().then((profile) => {
        if (active) setValue(valueAt(profile, field.source));
      }).catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : String(cause));
      }).finally(() => { if (active) setLoading(false); });
      return () => { active = false; };
    }
    setValue(valueAt(settings.document, field.source));
    setLoading(false);
  }, [field.source, profileSource, settings.document]);

  const save = async () => {
    if (saving || loading || (profileSource && !writableProfile)) return;
    setSaving(true);
    setError("");
    try {
      if (profileSource) {
        const current = await useIPC("profile").profile.get();
        const next = structuredClone(current) as unknown as Record<string, unknown>;
        assignPath(next, field.source, value);
        await useIPC("profile").profile.set(next as Partial<Profile>);
      } else {
        await settings.saveSource(field.source, value);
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

  const sourceParts = field.source.split(".");
  const title = (sourceParts[sourceParts.length - 1] || field.key)
    .replace(/([A-Z])/g, " $1")
    .replace(/_/g, " ")
    .replace(/^\w/, (character: string) => character.toLocaleUpperCase());

  return (
    <Popover open onOpenChange={(open) => { if (!open) onClose(); }}>
      <PopoverAnchor virtualRef={virtualRef} />
      <PopoverContent
        data-editor-ui
        align="start"
        sideOffset={8}
        className="w-80 max-w-[calc(100vw-2rem)] space-y-4 p-4"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (field.anchor.isConnected) field.anchor.focus({ preventScroll: true });
        }}
      >
        <header className="space-y-1">
          <h2 className="text-sm font-semibold">{title}</h2>
          {profileSource && <p className="text-xs text-muted-foreground">{t("editor.hxc_field.profile_scope")}</p>}
        </header>
        {loading ? <p role="status" className="text-sm text-muted-foreground">{t("common.loading")}</p> : (
          <>
            {field.type === "boolean" ? (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={Boolean(value)} onChange={(event) => setValue(event.target.checked)} />
                {t("editor.hxc_field.enabled")}
              </label>
            ) : field.type === "date" ? (
              <Calendar mode="single" selected={date} month={month} onMonthChange={setMonth} onSelect={(selected) => setValue(selected)} />
            ) : field.type === "text-list" ? (
              <Input value={Array.isArray(value) ? value.join(", ") : ""} onChange={(event) => setValue(event.target.value.split(",").map((item) => item.trim()).filter(Boolean))} />
            ) : (
              <Input value={typeof value === "string" ? value : ""} onChange={(event) => setValue(event.target.value)} />
            )}
          </>
        )}
        {profileSource && !writableProfile && !loading && <p role="status" className="text-xs text-muted-foreground">{t("editor.hxc_field.profile_readonly")}</p>}
        {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
        <footer className="flex justify-end gap-2 border-t pt-3">
          <Button size="sm" variant="ghost" disabled={saving} onClick={onClose}>{t("common.cancel")}</Button>
          <Button size="sm" disabled={saving || loading || (profileSource && !writableProfile)} onClick={() => void save()}>
            {saving ? t("editor.expandable.setting.saving") : profileSource ? t("editor.hxc_field.save_profile") : t("editor.hxc_field.save")}
          </Button>
        </footer>
      </PopoverContent>
    </Popover>
  );
}
