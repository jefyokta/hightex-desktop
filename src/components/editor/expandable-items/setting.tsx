import { TabHeader } from "./components/tab-header";
import { Save, Tags } from "lucide-react";
import { Link } from "react-router-dom";
import { useChapterStore } from "@/hooks/use-chapter";
import { CategoryEditorNavigation } from "@/editor/document/category-navigation";
import { editorChapterPath } from "@/workspaces/editor-navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAppLanguage } from "@/hooks/use-app-language";
import { useDocumentSettings } from "@/hooks/use-document-settings";
import { openProfileInMainWindow } from "@/utils/open-profile-in-main-window";
import { t } from "@/utils/lang";
import { DocumentMetadataFields } from "../document-settings/metadata-fields";
import {
  FacultyOfficialFields,
  InternshipFields,
  ThesisDateFields,
} from "../document-settings/config-fields";
import { WorkspaceProfileSection } from "../document-settings/workspace-profile-section";
import { SettingsSection } from "../document-settings/fields";

export function Setting() {
  useAppLanguage();
  const chapter = useChapterStore(state => state.chapter);
  const settings = useDocumentSettings();
  const { document, dirty, saving, academic } = settings;
  if (!document) return <p role="status" className="p-4 text-xs text-muted-foreground">{t("common.loading")}</p>;

  const keywordRoutes = chapter && !chapter.getVersion() && chapter.getDocumentId() === document.id
    ? CategoryEditorNavigation.keywordRoutes(chapter.document)
    : {};

  return (
    <div
      data-tour="editor-document-settings"
      className="flex h-full flex-col bg-background"
    >
      <TabHeader
        title={t("editor.expandable.setting.details")}
        desc={dirty ? t("editor.expandable.setting.apply_hint") : undefined}
      >
        <div className="flex items-center gap-2">
          {dirty && !saving && (
            <Badge data-ui-tone="warning" className="border-0">
              {t("editor.expandable.setting.unsaved")}
            </Badge>
          )}
          <Button
            data-tour="document-settings-save"
            size="sm"
            variant="outline"
            aria-busy={saving}
            disabled={!dirty || saving}
            onClick={() => void settings.save()}
            className="gap-1"
          >
            <Save className="size-3" />
            {t(
              saving
                ? "editor.expandable.setting.saving"
                : "editor.expandable.setting.apply_details",
            )}
          </Button>
        </div>
      </TabHeader>
      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-4 pt-1 pb-5">
        <DocumentMetadataFields
          value={document}
          categories={settings.categories}
          onChange={settings.update}
          onCategoryChange={settings.selectCategory}
        />
        {academic.locked && academic.error && (
          <p role="status" data-ui-tone="warning" className="rounded-md p-3 text-xs">
            {t("cloud_academic.unavailable")}
          </p>
        )}
        <WorkspaceProfileSection
          profile={document.profile}
          officials={academic.locked ? document.config : undefined}
          onEdit={() => void openProfileInMainWindow()}
        />
        {(keywordRoutes.indonesian || keywordRoutes.english) && (
          <SettingsSection icon={Tags} title={t("editor.expandable.setting.keywords")}>
            <p className="text-xs text-muted-foreground">{t("editor.keywords.on_paper")}</p>
            <div className="flex flex-wrap gap-2" data-keyword-links>
              {(["indonesian", "english"] as const).map(language => {
                const route = keywordRoutes[language];
                return route && (
                  <Button key={language} size="sm" variant="outline" asChild>
                    <Link to={editorChapterPath(document.id, route)}>
                      {t(`editor.expandable.setting.${language}`)}
                    </Link>
                  </Button>
                );
              })}
            </div>
          </SettingsSection>
        )}
        {!academic.locked && (
          <FacultyOfficialFields
            value={document.config}
            onChange={settings.updateConfig}
          />
        )}
        <ThesisDateFields
          isIntern={settings.isIntern}
          schedule={document.cloudAcademic?.schedule}
          suggestedDefenseDate={academic.suggestedDefenseDate}
          value={document.config}
          onChange={settings.updateConfig}
        />
        {settings.isIntern && (
          <InternshipFields
            value={document.config.intern}
            onChange={(intern) => settings.updateConfig({ intern })}
          />
        )}
      </div>
    </div>
  );
}
