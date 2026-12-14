import { useIPC } from "@/hooks/use-ipc";
import type { MouseEvent } from "react";
import { Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { t } from "@/utils/lang";

const repository = "https://github.com/jefyokta/hightex-desktop";

export function GitHubSupport() {
  const openRepository = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    void useIPC("file")
      .file.openExternal(repository)
      .catch(() => {
        toast.error(t("splash.github.open_failed"));
      });
  };

  return (
    <Button asChild variant="ghost" size="sm" className="gap-2 text-muted-foreground">
      <a
        href={repository}
        target="_blank"
        rel="noopener noreferrer"
        title={t("splash.github.description")}
        onClick={openRepository}
      >
        <Star className="size-3.5" aria-hidden="true" />
        {t("splash.github.star")}
      </a>
    </Button>
  );
}
