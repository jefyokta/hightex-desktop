import { Save, Tags } from "lucide-react";
import { Link, useParams } from "react-router-dom";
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
  const { id } = useParams();
  const settings = useDocumentSettings(id);
  const { document, dirty, saving, academic } = settings;
  if (!document) return null;

  return (
    <div
      data-tour="editor-document-settings"
      className="flex h-full flex-col bg-background"
    >
      <header className="flex shrink-0 items-center justify-between gap-2 px-4 pt-1 pb-3">
        <h2 className="text-base font-semibold">
          {t("editor.expandable.setting.details")}
        </h2>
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
            disabled={!dirty || saving}
            onClick={() => void settings.save()}
            className="gap-1"
          >
            <Save className="size-3" />
            {t(
              saving
                ? "editor.expandable.setting.saving"
                : "editor.expandable.setting.save",
            )}
          </Button>
        </div>
      </header>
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
        <SettingsSection icon={Tags} title={t("editor.expandable.setting.keywords")}>
          <p className="text-xs text-muted-foreground">
            {t("editor.keywords.on_paper")}
          </p>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" asChild>
              <Link to={`/document/${id}/abstract`}>
                {t("editor.inline.abstract_id_link")}
              </Link>
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link to={`/document/${id}/abstract-en`}>
                {t("editor.inline.abstract_en_link")}
              </Link>
            </Button>
          </div>
        </SettingsSection>
        {!academic.locked && (
          <FacultyOfficialFields
            value={document.config}
            onChange={settings.updateConfig}
          />
        )}
        <ThesisDateFields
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
