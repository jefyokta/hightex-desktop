import type { ReactNode } from "react";
import { t } from "@/utils/lang";
import { SettingSwitch } from "./setting-switch";

interface Props {
  value?: ConfigShape["editor"];
  onChange(patch: Partial<ConfigShape["editor"]>): void;
  paginationFeedback?: ReactNode;
}

/** Shared controls for app preferences and the editor's settings modal. */
export function EditorSettingsFields({
  value,
  onChange,
  paginationFeedback,
}: Props) {
  return (
    <>
      <SettingSwitch
        label={t("settings.editor.spell_check")}
        value={value?.spellCheck ?? false}
        onChange={(spellCheck) => onChange({ spellCheck })}
      />
      <SettingSwitch
        label={t("settings.editor.scrollbar")}
        value={value?.scrollBar ?? false}
        onChange={(scrollBar) => onChange({ scrollBar })}
      />
      <SettingSwitch
        label={t("settings.editor.table_resize_guides")}
        description={t("settings.editor.table_resize_guides_description")}
        value={value?.tableResizeGuides ?? true}
        onChange={(tableResizeGuides) => onChange({ tableResizeGuides })}
      />
      <SettingSwitch
        label={t("settings.editor.alias_hints")}
        description={t("settings.editor.alias_hints_description")}
        value={value?.aliasHint ?? false}
        onChange={(aliasHint) => onChange({ aliasHint })}
      />
      <SettingSwitch
        label={t("writing.tabs")}
        description={t("writing.tabsDescription")}
        value={value?.chapterTabs ?? false}
        onChange={(chapterTabs) => onChange({ chapterTabs })}
      />
      {paginationFeedback && (
        <div data-tour="editor-pagination-setting" className="border-t pt-2">
          {paginationFeedback}
        </div>
      )}
    </>
  );
}
