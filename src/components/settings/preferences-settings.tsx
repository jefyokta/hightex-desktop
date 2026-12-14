import { useIPC } from "@/hooks/use-ipc";
import { Folder, Monitor, Moon, Sun } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { useConfig } from "@/hooks/use-config";
import { LANGUAGE_OPTIONS, t } from "@/utils/lang";
import { EditorSettingsFields } from "./editor-settings-fields";
import { SettingSwitch } from "./setting-switch";

export function AppearanceSettings() {
  const { config, saveConfig } = useConfig();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("settings.appearance")}</CardTitle>
        <CardDescription>
          {t("settings.appearance.description")}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <Label htmlFor="settings-language">{t("settings.language")}</Label>
            <p className="text-xs text-muted-foreground">
              {t("settings.language.description")}
            </p>
          </div>
          <Select
            value={config?.language ?? "en"}
            onValueChange={(language: SupportedLanguage) =>
              saveConfig({ language })
            }
          >
            <SelectTrigger id="settings-language" className="w-44 border-0 bg-card px-3.5">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LANGUAGE_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <Label htmlFor="settings-theme">{t("settings.theme")}</Label>
            <p className="text-xs text-muted-foreground">
              {t("settings.theme.description")}
            </p>
          </div>
          <Select
            value={config?.theme ?? "system"}
            onValueChange={(theme: ThemeMode) => saveConfig({ theme })}
          >
            <SelectTrigger id="settings-theme" className="w-44 border-0 bg-card px-3.5">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="light">
                <div className="flex items-center gap-2">
                  <Sun size={14} />
                  {t("common.light")}
                </div>
              </SelectItem>
              <SelectItem value="dark">
                <div className="flex items-center gap-2">
                  <Moon size={14} />
                  {t("common.dark")}
                </div>
              </SelectItem>
              <SelectItem value="system">
                <div className="flex items-center gap-2">
                  <Monitor size={14} />
                  {t("common.system")}
                </div>
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardContent>
    </Card>
  );
}

export function EditorPreferences() {
  const { config, saveConfig } = useConfig();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("settings.editor.title")}</CardTitle>
        <CardDescription>{t("settings.editor.description")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <EditorSettingsFields
          value={config?.editor}
          onChange={(editor) => saveConfig({ editor })}
        />
      </CardContent>
    </Card>
  );
}

export function ExportPreferences() {
  const { config, saveConfig } = useConfig();
  const chooseFolder = async () => {
    const saveFolder = await useIPC("dialog").dialog.selectFolder();
    if (saveFolder) await saveConfig({ export: { saveFolder } });
  };

  return (
    <Card data-tour="export-settings">
      <CardHeader>
        <CardTitle>{t("settings.export.export")}</CardTitle>
        <CardDescription>{t("settings.export.description")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <SettingSwitch
          label={t("settings.export.save_dialog.label")}
          description={t("settings.export.save_dialog.description")}
          value={config?.export?.saveDialog ?? false}
          onChange={(saveDialog) => saveConfig({ export: { saveDialog } })}
        />
        <div className="space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-0.5">
              <Label htmlFor="settings-export-folder">{t("settings.export.default_folder.label")}</Label>
              <p className="text-xs text-muted-foreground">
                {t("settings.export.default_folder.description")}
              </p>
            </div>
            <Button type="button" size="sm" variant="secondary" className="rounded-full" onClick={() => void chooseFolder()}>
              <Folder size={14} />
              {t("settings.export.choose_folder")}
            </Button>
          </div>
          <Input
            id="settings-export-folder"
            value={config?.export?.saveFolder ?? ""}
            onChange={(event) =>
              saveConfig({ export: { saveFolder: event.target.value } })
            }
          />
        </div>
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-0.5">
              <Label htmlFor="settings-export-timeout">{t("settings.export.timeout")}</Label>
              <p className="text-xs text-muted-foreground">
                {t("settings.export.timeout_description")}
              </p>
            </div>
          </div>
          <Input
            id="settings-export-timeout"
            type="number"
            value={config?.export?.exportTimeout ?? "120000"}
            onChange={(event) =>
              saveConfig({
                export: { exportTimeout: Number(event.target.value) },
              })
            }
          />
        </div>
      </CardContent>
    </Card>
  );
}
