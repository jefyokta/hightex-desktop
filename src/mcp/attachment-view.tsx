import { memo, useState } from "react";
import { ChevronDown, TextQuote, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/utils/lang";
import { textOf } from "@/utils/text-of";
import type { Attachments, Passage } from "./attachments";

function passageText(item: Passage) {
  return textOf(item.content, { preserveBlockBreaks: true }) || item.markdown || item.content.map(n => n.type).join(", ");
}

export const PassagePreview = memo(function PassagePreview({ item, expanded = false }: { item: Passage; expanded?: boolean }) {
  return <span className="block min-w-0 flex-1 text-left text-xs">
    <span className="flex items-center gap-1.5 font-medium text-(--workspace-brand-text)">
      <TextQuote size={14}/>{t(item.count === 1 ? "mcp.singleBlock" : "mcp.passage", { chapter: item.chapter, count: item.count })}
    </span>
    {!expanded && <span className="mt-1 line-clamp-2 leading-relaxed wrap-anywhere">{passageText(item)}</span>}
  </span>;
});

export function AttachmentView({ attachments }: { attachments: Attachments }) {
  const [expandedId, setExpandedId] = useState<string>();
  const item = attachments.current;
  if (!item) return null;
  const expanded = expandedId === item.id;
  return <div className="mx-2 mt-2 rounded-lg bg-muted px-2 text-xs">
    <div className="flex items-start gap-2">
      <button type="button" className="flex min-w-0 flex-1 items-start gap-2 rounded-md py-2"
        aria-expanded={expanded} onClick={() => setExpandedId(expanded ? undefined : item.id)}>
        <PassagePreview item={item} expanded={expanded}/>
        <ChevronDown size={15} className={expanded ? "rotate-180" : ""}/>
      </button>
      <Button type="button" variant="ghost" size="icon-xs" className="mt-1" aria-label={t("mcp.remove")}
        onClick={() => attachments.remove()}><X/></Button>
    </div>
    {expanded && !item.markdown && <p className="mb-1 text-muted-foreground">{t("mcp.localOnly")}</p>}
    {expanded && <pre className="max-h-[min(8rem,20vh)] overflow-auto pb-2 font-sans leading-relaxed whitespace-pre-wrap">
      {item.markdown || passageText(item)}
    </pre>}
  </div>;
}
