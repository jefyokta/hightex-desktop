import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { AtSign, BookOpen, BookText, CornerDownLeft, Heading, MessageSquareText, Table2, TextQuote, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { t } from "@/utils/lang";
import type { Attachments } from "./attachments";
import { sameLink, type ContextLink } from "./context";

function ContextIcon({ link }: { link?: ContextLink }) {
  const Icon = !link ? TextQuote : link.tool === "list_references" ? BookOpen :
    link.tool === "list_comments" ? MessageSquareText : link.tool === "read_table" ? Table2 :
      link.args.section !== undefined ? Heading : BookText;
  return <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden/>;
}

type Props = {
  attachments?: Attachments;
  value: string;
  change(value: string): void;
  submit(): void;
  children: ReactNode;
};

export function ContextInput({ attachments, value, change, submit, children }: Props) {
  const field = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const [query, setQuery] = useState<{ start: number; end: number; text: string; picker?: boolean }>();
  const [choices, setChoices] = useState<ContextLink[]>();
  const [index, setIndex] = useState(0);
  const active = !!query;
  useEffect(() => {
    if (!active || !attachments) return;
    let current = true;
    setChoices(undefined);
    void attachments.choices().then(links => { if (current) setChoices(links); }, cause => {
      if (current) { setQuery(undefined); toast.error(cause.message); }
    });
    return () => { current = false; };
  }, [active, attachments]);
  const options = query && choices ? [
    ...(attachments?.current ? [] : [{ label: t("mcp.selectionName"), link: undefined, detail: undefined }]),
    ...choices.filter(link => !attachments?.links.some(item => sameLink(item, link)))
      .map(link => ({ label: link.label, detail: link.detail, link })),
  ].filter(item => [item.label, item.detail].some(part => part?.toLowerCase().includes(query.text.toLowerCase()))) : [];

  const selected = Math.min(index, options.length - 1);
  useEffect(() => {
    if (active && selected >= 0) document.getElementById(id + selected)?.scrollIntoView({ block: "nearest" });
  }, [selected, active, id]);

  const detect = (text: string, end: number) => {
    const match = /(?:^|\s)@([^@\n]{0,80})$/.exec(text.slice(0, end));
    setQuery(match && attachments ? { start: end - match[1].length - 1, end, text: match[1].toLowerCase() } : undefined);
    setIndex(0);
  };
  const choose = async (link?: ContextLink) => {
    if (!attachments || !query) return;
    const previous = value;
    setQuery(undefined);
    try {
      if (link) attachments.toggle(link);
      else await attachments.capture();
      if (field.current?.value !== previous) return;
      change(value.slice(0, query.start) + value.slice(query.end));
      requestAnimationFrame(() => {
        field.current?.focus();
        field.current?.setSelectionRange(query.start, query.start);
      });
    } catch (cause) { toast.error((cause as Error).message); }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (query) {
      if (e.key === "Escape") {
        e.preventDefault();
        setQuery(undefined);
        field.current?.focus();
        return;
      }
      if (options.length && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        e.preventDefault();
        setIndex((selected + (e.key === "ArrowUp" ? -1 : 1) + options.length) % options.length);
        return;
      }
      if (!e.shiftKey && (e.key === "Enter" || e.key === "Tab") && selected >= 0) {
        e.preventDefault();
        void choose(options[selected].link);
        return;
      }
      if (e.key === "Enter") { e.preventDefault(); if (!query.picker) setQuery(undefined); return; }
      if (query.picker) return;
      if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) setQuery(undefined);
    }
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); }
  };

  return <>
    {!!attachments?.links.length && <div className="flex max-h-[16vh] flex-wrap gap-1 overflow-auto px-2 pt-2">
      {attachments.links.map((link, i) => <button key={i} type="button" className="flex min-w-0 max-w-full items-center gap-1 rounded-md bg-muted px-2 py-1.5 text-xs hover:bg-accent"
        aria-label={t("mcp.removeLink", { label: link.label })} title={link.detail} onClick={() => attachments.toggle(link)}>
        <ContextIcon link={link}/><span className="truncate">{link.label}{link.args.section !== undefined && " · " + link.detail}</span><X className="shrink-0" size={13}/>
      </button>)}
    </div>}
    <div className="relative">
      {query && <div className="absolute inset-x-0 bottom-full z-10 mb-1 flex max-h-[min(18rem,42vh)] flex-col rounded-xl border bg-popover p-1 text-[13px] shadow-lg">
        {query.picker && <input autoFocus aria-label={t("mcp.context")} placeholder={t("mcp.context")}
          className="mx-1 mb-1 shrink-0 border-b px-1 py-2 outline-none focus:border-ring"
          maxLength={80} aria-controls={id} aria-autocomplete="list"
          aria-activedescendant={selected >= 0 ? id + selected : undefined}
          onBlur={() => setQuery(undefined)} onKeyDown={onKeyDown}
          onChange={e => { setQuery({ ...query, text: e.target.value }); setIndex(0); }}/>}
        <div role="listbox" aria-label={t("mcp.context")} id={id} className="min-h-0 overflow-auto overscroll-contain">
          {options.map(({ label, detail, link }, i) => <button key={i} type="button" id={id + i} tabIndex={-1}
            role="option" aria-selected={i === selected} onMouseDown={e => e.preventDefault()} onClick={() => void choose(link)}
            title={[label, detail].filter(Boolean).join(" · ")}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-muted aria-selected:bg-accent">
            <ContextIcon link={link}/>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{label}</span>
              {detail && detail !== label && <span className="block truncate text-xs text-muted-foreground">{detail}</span>}
            </span>
            {i === selected && <CornerDownLeft aria-hidden className="size-3.5 text-muted-foreground"/>}
          </button>)}
          {!options.length && <p className="p-2 text-muted-foreground">{t(choices ? "mcp.noMatch" : "mcp.loading")}</p>}
        </div>
      </div>}
      <textarea ref={field} placeholder={t("writing.message")} aria-label={t("writing.message")} rows={2}
        aria-autocomplete="list" aria-controls={query && !query.picker ? id : undefined}
        aria-activedescendant={!query?.picker && selected >= 0 ? id + selected : undefined}
        maxLength={96000} value={value} onBlur={() => { if (!query?.picker) setQuery(undefined); }}
        onClick={() => setQuery(undefined)}
        onChange={e => { change(e.target.value); detect(e.target.value, e.target.selectionStart); }}
        onKeyDown={onKeyDown}/>
    </div>
    <div className="flex flex-wrap items-center gap-1 p-1.5">
      {attachments && <Button variant="ghost" size="icon-sm" className="text-muted-foreground"
        title={t("mcp.context")} aria-label={t("mcp.context")} aria-haspopup="listbox" aria-expanded={active}
        onMouseDown={e => e.preventDefault()} onClick={() => {
          const area = field.current;
          if (!area) return;
          if (query) { setQuery(undefined); area.focus(); return; }
          // Open without inserting placeholder text into an existing draft.
          const start = area.selectionStart;
          area.setSelectionRange(start, start);
          setQuery({ start, end: start, text: "", picker: true });
          setIndex(0);
        }}><AtSign/></Button>}
      {children}
    </div>
  </>;
}
