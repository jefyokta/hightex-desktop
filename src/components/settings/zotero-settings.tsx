import { CircleHelp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useConfig } from "@/hooks/use-config";
import { t } from "@/utils/lang";
import { DEFAULT_ZOTERO_CONFIG } from "@/utils/zotero";
import { SettingSwitch } from "./setting-switch";

export function ZoteroSettings() {
  const { config, saveConfig } = useConfig();
  const zotero = { ...DEFAULT_ZOTERO_CONFIG, ...config?.zotero };
  return (
    <Card>
      <CardHeader className="gap-3 sm:flex sm:items-start sm:justify-between">
        <div className="space-y-1">
          <CardTitle>{t("settings.zotero.zotero")}</CardTitle>
          <CardDescription>{t("settings.zotero.description")}</CardDescription>
        </div>
        <Dialog>
          <DialogTrigger asChild>
            <Button type="button" size="sm" variant="secondary" className="w-fit rounded-full" data-zotero-guide-trigger>
              <CircleHelp />
              {t("settings.zotero.how_to_enable.open")}
            </Button>
          </DialogTrigger>
          <DialogContent className="flex max-h-[85dvh] w-[calc(100%_-_2rem)] flex-col sm:max-w-3xl" data-zotero-guide>
            <DialogHeader className="shrink-0 pr-7">
              <DialogTitle>{t("settings.zotero.how_to_enable.label")}</DialogTitle>
              <DialogDescription>{t("settings.zotero.how_to_enable.description")}</DialogDescription>
            </DialogHeader>
            <div className="min-h-0 overflow-auto rounded-xl bg-foreground/4">
              <img
                src="/enabling-zotero-apis.png"
                alt={t("settings.zotero.how_to_enable.image_alt")}
                width={2062}
                height={1098}
                className="h-auto w-full"
              />
            </div>
            <DialogFooter className="m-0 shrink-0 border-0 bg-transparent p-0" showCloseButton />
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-xl bg-foreground/4 p-3">
          <SettingSwitch
            label={t("settings.zotero.enable.label")}
            description={t("settings.zotero.enable.description")}
            value={zotero.enabled}
            onChange={(enabled) => saveConfig({ zotero: { enabled } })}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="space-y-1.5">
            <Label htmlFor="settings-zotero-host">{t("settings.zotero.host.label")}</Label>
            <Input
              id="settings-zotero-host"
              aria-describedby="settings-zotero-host-help"
              value={zotero.host}
              onChange={(event) => saveConfig({ zotero: { host: event.target.value } })}
            />
            <p id="settings-zotero-host-help" className="text-xs text-muted-foreground">
              {t("settings.zotero.host.description")}
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="settings-zotero-port">{t("settings.zotero.port.label")}</Label>
            <Input
              id="settings-zotero-port"
              type="number"
              min={1}
              max={65535}
              aria-describedby="settings-zotero-port-help"
              value={zotero.port}
              onChange={(event) => saveConfig({
                zotero: { port: Number(event.target.value) || DEFAULT_ZOTERO_CONFIG.port },
              })}
            />
            <p id="settings-zotero-port-help" className="text-xs text-muted-foreground">
              {t("settings.zotero.port.description")}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
