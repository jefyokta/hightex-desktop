import { useIPC } from "@/hooks/use-ipc";
import { ArrowUpRight, Coffee } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { t } from "@/utils/lang";

export function DonateButton() {
  const openDonation = async () => {
    try {
      const url = await useIPC("hightex").hightex.serverUrl("/support-us");
      await useIPC("file").file.openExternal(url);
    } catch (e){
      console.log(e)
      toast.error(t("splash.donate.open_failed"));
    }
  };

  return (
    <Button
      variant="ghost"
      size="sm"
      className="gap-2 text-muted-foreground"
      onClick={() => void openDonation()}
      title={t("splash.donate.description")}
      aria-label={t("splash.donate.description")}
    >
      <Coffee className="size-3.5" aria-hidden="true" />
      {t("splash.donate.label")}
      <ArrowUpRight className="size-3" aria-hidden="true" />
    </Button>
  );
}
