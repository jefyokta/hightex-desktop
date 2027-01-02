import { useEffect, useRef, useState } from "react";
import { BookOpen, CornerDownLeft, FileText, ListTree } from "lucide-react";
import type { Chapter } from "@/editor/chapter";
import {
  chapterLabel,
  headingNumber,
  outlineText,
  type ChapterOutlineNode,
} from "@/editor/chapter/outline";
import { useChapterOutline } from "@/hooks/use-chapter-outline";
import { useChapterNavigation } from "@/hooks/use-editor-navigation";
import { useCurrentEditor } from "@/hooks/use-editor";
import { useAppLanguage } from "@/hooks/use-app-language";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Command,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
} from "@/components/ui/command";
import { PaletteActions, type PaletteAction } from "./palette-actions";
import { TextRenderer } from "./text-renderer";
import { t } from "@/utils/lang";
import { isMac } from "@/utils/is-mac";
import "@/css/chapter-picker.css";

type PickChapter = (chapter: Chapter, heading?: HeadingGraph) => void;

type HeadingItemsProps = {
  nodes: ChapterOutlineNode[];
  chapter: Chapter;
  onPick: PickChapter;
  depth?: number;
};

function HeadingItems({
  nodes,
  chapter,
  onPick,
  depth = 1,
}: HeadingItemsProps) {
  return nodes.map((node) => (
    <HeadingItem
      key={node.id}
      node={node}
      chapter={chapter}
      onPick={onPick}
      depth={depth}
    />
  ));
}

function HeadingItem({
  node,
  chapter,
  onPick,
  depth,
}: {
  node: ChapterOutlineNode;
  chapter: Chapter;
  onPick: PickChapter;
  depth: number;
}) {
  return (
    <>
      <CommandItem
        value={`${chapter.getId()}:${node.id}`}
        keywords={[
          outlineText(node.text),
          headingNumber(node),
          chapterLabel(chapter),
        ]}
        onSelect={() => onPick(chapter, node)}
        style={{ paddingInlineStart: 14 + depth * 18 }}
        className="chapter-picker-heading"
      >
        <span className="chapter-picker-number">{headingNumber(node)}</span>
        <span className="min-w-0 truncate">
          <TextRenderer texts={node.text} />
        </span>
      </CommandItem>
      <HeadingItems
        nodes={node.children}
        chapter={chapter}
        onPick={onPick}
        depth={depth + 1}
      />
    </>
  );
}

function ChapterItems({
  chapter,
  active,
  onPick,
}: {
  chapter: Chapter;
  active: boolean;
  onPick: PickChapter;
}) {
  const nodes = useChapterOutline(chapter);
  return (
    <CommandGroup>
      <CommandItem
        value={chapter.getId()}
        keywords={[chapterLabel(chapter)]}
        data-checked={active}
        onSelect={() => onPick(chapter)}
        className="chapter-picker-chapter"
      >
        <FileText className="size-4 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate font-medium">
          {chapterLabel(chapter)}
        </span>
        {active && (
          <span className="chapter-picker-current">
            {t("editor.chapter_navigation.current")}
          </span>
        )}
      </CommandItem>
      <HeadingItems nodes={nodes} chapter={chapter} onPick={onPick} />
    </CommandGroup>
  );
}

export function ChapterPicker({ actions = [] }: { actions?: PaletteAction[] }) {
  useAppLanguage();
  const [open, setOpen] = useState(false);
  const { editor } = useCurrentEditor();
  const [query, setQuery] = useState("");
  const selected = useRef<() => void>();
  const previous = useRef<HTMLElement | null>(null);
  const show = () => {
    previous.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setQuery("");
    setOpen(true);
  };
  const { chapter, chapters, goTo, goToHeading } = useChapterNavigation();

  useEffect(() => {
    if (!chapter) return;
    const handleKey = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing || editor?.view.composing ||
        event.repeat ||
        event.altKey ||
        event.shiftKey ||
        !(event.metaKey || event.ctrlKey) ||
        event.key.toLowerCase() !== "k"
      )
        return;
      // An existing form dialog keeps ownership of its keyboard shortcuts.
      if (
        !open && (
          (event.target instanceof Element && event.target.closest('input, textarea, select, [role="menu"]')) ||
          document.querySelector('dialog[open], [role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [data-tour-panel]')
        )
      )
        return;
      event.preventDefault();
      if (open) setOpen(false);
      else show();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [chapter, editor, open]);

  const select = (run: () => void) => {
    selected.current = run;
    setOpen(false);
  };
  const pick: PickChapter = (target, heading) =>
    select(() => heading ? goToHeading(target, heading) : goTo(target));

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        disabled={!chapter}
        onClick={show}
        data-chapter-picker-trigger
        aria-label={t("editor.chapter_navigation.open")}
        aria-keyshortcuts="Meta+K Control+K"
        className="gap-2 text-muted-foreground"
        title={t("editor.chapter_navigation.open")}
      >
        <ListTree className="size-4" />
        <span className="hidden max-w-36 truncate lg:inline">
          {chapter
            ? chapterLabel(chapter)
            : t("editor.chapter_navigation.label")}
        </span>
        <kbd className="chapter-picker-shortcut">
          {isMac ? "⌘ K" : "Ctrl K"}
        </kbd>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="chapter-picker-dialog"
          showCloseButton={false}
          data-chapter-picker
          onCloseAutoFocus={event => {
            event.preventDefault();
            // Release Radix's focus trap before opening another dialog or moving the caret.
            const run = selected.current;
            selected.current = undefined;
            if (run) run();
            else if (previous.current?.isConnected && previous.current !== document.body)
              previous.current.focus({ preventScroll: true });
            else if (editor && !editor.isDestroyed) editor.commands.focus();
          }}
        >
          <div className="chapter-picker-header">
            <span className="chapter-picker-icon">
              <BookOpen className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <DialogTitle>{t("editor.chapter_navigation.open")}</DialogTitle>
              <DialogDescription>
                {t("editor.chapter_navigation.description")}
              </DialogDescription>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setOpen(false)}
              aria-label={t("common.close")}
            >
              <kbd className="chapter-picker-shortcut">Esc</kbd>
            </Button>
          </div>
          {open && (
            <Command
              className="chapter-picker-command"
              loop
              label={t("editor.chapter_navigation.open")}
            >
              <CommandInput
                value={query}
                onValueChange={setQuery}
                placeholder={t("editor.chapter_navigation.search")}
                autoFocus
              />
              <CommandList className="chapter-picker-list">
                <CommandEmpty>
                  {t("editor.chapter_navigation.empty")}
                </CommandEmpty>
                <PaletteActions actions={actions} searching={!!query.trim()} select={select} />
                {chapters.map((item) => (
                  <ChapterItems
                    key={item.getId()}
                    chapter={item}
                    active={item.getId() === chapter?.getId()}
                    onPick={pick}
                  />
                ))}
              </CommandList>
            </Command>
          )}
          <div className="chapter-picker-footer">
            <span>
              ↑ ↓ <span>{t("editor.chapter_navigation.browse")}</span>
            </span>
            <span>
              <CornerDownLeft className="size-3" />{" "}
              {t("editor.chapter_navigation.select")}
            </span>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
