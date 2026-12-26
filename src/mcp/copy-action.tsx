import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { t } from "@/utils/lang";

export async function copy(text: string, onCopied?: () => void) {
  try {
    await navigator.clipboard.writeText(text);
    if (onCopied) return onCopied();
    toast.success(t("writing.copied"), { id: "mcp-copied" });
  } catch (error) {
    toast.error(error instanceof Error ? error.message : String(error));
  }
}

export function Endpoint({ url }: { url: string }) {
  return <button type="button" title={t("writing.url")} aria-label={t("writing.url")}
    onClick={() => void copy(url)}
    className="mt-0.5 flex max-w-full items-center gap-1.5 rounded text-xs text-muted-foreground hover:text-foreground">
    <code className="truncate">{url}</code><Copy className="size-3 shrink-0" />
  </button>;
}

type CopyProps = {
  value: string;
  action: string;
  placement: "guide" | "chat";
};

export function CopyAction({ value, action, placement }: CopyProps) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  return <Button type="button" size="xs" variant="outline" aria-label={action} title={action}
    className="gap-1.5 px-2.5"
    onClick={() => void copy(value, placement === "chat" ? () => setCopied(true) : undefined)}>
    {copied ? <><Check />{t("writing.copied")}</> : <><Copy />{placement === "guide" ? t("writing.copy") : action}</>}
  </Button>;
}
