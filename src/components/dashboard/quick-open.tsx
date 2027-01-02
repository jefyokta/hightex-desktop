import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CornerDownLeft, FileText, Search } from "lucide-react";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { settingsSections } from "@/components/settings/sections";
import { isMac } from "@/utils/is-mac";
import { t } from "@/utils/lang";
import { ParsedItalic } from "@/utils/parse-italic";
import { filterDocuments, type DocumentListItem } from "@/utils/document-list";
import type { workspaceLinks } from "./navigation";
import { openWorkspaceDocument } from "./sidebar";

type Props = {
  links: ReturnType<typeof workspaceLinks>;
  recent: DocumentListItem[];
  documents: DocumentListItem[];
  guideOpen: boolean;
};

const shortcut = isMac ? "⌘ K" : "Ctrl K";

export function QuickOpen({ links, recent, documents, guideOpen }: Props) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [all, setAll] = useState(false);
  const previous = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open || guideOpen) return;
    const keyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.isComposing || e.altKey || e.shiftKey ||
        !(isMac ? e.metaKey : e.ctrlKey) || e.key.toLowerCase() !== "k") return;
      if (document.querySelector('dialog[open], [role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]')) return;
      e.preventDefault();
      previous.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setOpen(true);
    };
    window.addEventListener("keydown", keyDown);
    return () => window.removeEventListener("keydown", keyDown);
  }, [open, guideOpen]);

  const search = query.trim().toLocaleLowerCase();
  const matches = (value: string) => value.toLocaleLowerCase().includes(search);
  const results = open && search ? filterDocuments(documents, search, "all", "updated") : recent;
  const pages = links.filter(page => matches(t(page.label)));
  const settings = search ? settingsSections.filter(section => matches([
    t("settings.title"), t(section.title),
    section.id === "appearance" ? t("settings.theme") + " " + t("settings.language") : "",
    section.id === "mcp" ? t("mcp.connectAgent") : "",
  ].join(" "))) : [];
  const go = (path: string) => {
    previous.current = null;
    setOpen(false);
    void navigate(path);
  };
  const enter = <CommandShortcut aria-hidden><CornerDownLeft className="size-3.5" /></CommandShortcut>;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" className="workspace-quick-trigger" aria-label={t("workspace.quick_open")}
          title={t("workspace.quick_open") + " (" + shortcut + ")"} aria-keyshortcuts={isMac ? "Meta+K" : "Control+K"}>
          <Search className="size-4" aria-hidden />
          <span className="max-sm:hidden">{t("workspace.quick_open")}</span>
          <kbd className="max-sm:hidden">{shortcut}</kbd>
        </button>
      </DialogTrigger>
      <DialogContent className="workspace-dialog workspace-quick flex flex-col gap-0 overflow-hidden p-2 sm:max-w-xl"
        onCloseAutoFocus={e => {
          if (previous.current?.isConnected && previous.current !== document.body) {
            e.preventDefault();
            previous.current.focus({ preventScroll: true });
          }
          previous.current = null;
          setQuery("");
          setAll(false);
        }}>
        <DialogTitle className="sr-only">{t("workspace.quick_open")}</DialogTitle>
        <DialogDescription className="sr-only">{t("workspace.quick_hint")}</DialogDescription>
        <Command label={t("workspace.quick_open")} shouldFilter={false} loop className="min-h-0 bg-transparent p-0">
          <CommandInput placeholder={t("workspace.quick_hint")} value={query} onValueChange={value => {
            setQuery(value);
            setAll(false);
          }} />
          <CommandList className="max-h-[min(24rem,60dvh)]">
            <CommandEmpty>{t("workspace.no_matches")}</CommandEmpty>
            {!!results.length && <CommandGroup heading={t(search ? "workspace.documents" : "workspace.recent")}>
              {(all ? results : results.slice(0, 6)).map(doc => (
                <CommandItem value={"doc-" + doc.id} key={doc.id} onSelect={() => {
                  setOpen(false);
                  void openWorkspaceDocument(doc);
                }}>
                  <FileText aria-hidden/>
                  <span className="line-clamp-2 wrap-anywhere"><ParsedItalic text={doc.title || t("common.untitled_document")} /></span>
                  {enter}
                </CommandItem>
              ))}
              {!all && results.length > 6 && <CommandItem value="more" onSelect={() => setAll(true)}>
                {t("workspace.more_results", { count: results.length })}
              </CommandItem>}
            </CommandGroup>}
            {!!pages.length && <CommandGroup heading={t("workspace.pages")}>
              {pages.map(({ path, Icon, label }) => (
                <CommandItem key={path} value={path} onSelect={() => go(path)}>
                  <Icon aria-hidden/>{t(label)}{enter}
                </CommandItem>
              ))}
            </CommandGroup>}
            {!!settings.length && <CommandGroup heading={t("settings.title")}>
              {settings.map(({ id, title, Icon }) => (
                <CommandItem key={id} value={"settings-" + id} onSelect={() => go("/settings#settings-" + id)}>
                  <Icon aria-hidden/>{t(title)}{enter}
                </CommandItem>
              ))}
            </CommandGroup>}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
