import { useState } from "react";
import { Paperclip, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/utils/lang";
import { textOf } from "@/utils/text-of";
import type { Attachments } from "./attachments";

export function AttachmentView({ attachments }: { attachments: Attachments }) {
  const [expanded, setExpanded] = useState(false);
  const item = attachments.current;
  if (!item) return null;
  return <div className="mx-2 mt-2 rounded-md bg-muted px-2 text-xs">
    <div className="flex items-center gap-2">
      <button type="button" className="flex min-w-0 flex-1 items-center gap-2 py-2 text-left"
        aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        <Paperclip size={14}/>{t(item.count === 1 ? "mcp.singleBlock" : "mcp.passage", { chapter: item.chapter, count: item.count })}
      </button>
      <Button type="button" variant="ghost" size="icon-xs" aria-label={t("mcp.remove")}
        onClick={() => attachments.remove()}><X/></Button>
    </div>
    {expanded && !item.markdown && <p className="mb-1 text-muted-foreground">{t("mcp.localOnly")}</p>}
    {expanded && <pre className="max-h-32 overflow-auto pb-2 font-sans whitespace-pre-wrap">
      {item.markdown || item.content.map(node => textOf(node) || node.type).join("\n")}
    </pre>}
  </div>;
}
