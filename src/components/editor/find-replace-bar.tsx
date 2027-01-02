import { useLayoutEffect, useRef, useState } from "react";
import { useEditorState } from "@tiptap/react";
import { CaseSensitive, ChevronDown, ChevronRight, ChevronUp, Replace, Search, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCurrentEditor } from "@/hooks/use-editor";
import { useAppLanguage } from "@/hooks/use-app-language";
import { t } from "@/utils/lang";
import { ToolbarButton } from "./toolbar-button";

type FindReplaceBarProps = {
  blockEdit(): boolean;
  visible: boolean;
  showReplace: boolean;
  onClose: () => void;
  onToggleReplace: () => void;
};

export function FindReplaceBar({
  blockEdit,
  visible,
  showReplace,
  onClose,
  onToggleReplace,
}: FindReplaceBarProps) {
  useAppLanguage();
  const reduceMotion = useReducedMotion();
  const { editor } = useCurrentEditor();
  const [replaceTerm, setReplaceTerm] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  const search = useEditorState({
    editor,
    selector: ({ editor }) => {
      const storage = editor?.storage.searchReplace;
      return {
        term: storage?.searchTerm ?? "",
        caseSensitive: storage?.caseSensitive ?? false,
        current: (storage?.currentIndex ?? -1) + 1,
        total: storage?.results.length ?? 0,
      };
    },
  });

  useLayoutEffect(() => {
    if (!visible || !editor) return;
    searchInput.current?.focus();
    searchInput.current?.select();
    return () => {
      if (!editor.isDestroyed) editor.commands.clearSearch();
    };
  }, [editor, visible]);

  if (!editor || !search) return null;

  const { term, caseSensitive, current, total } = search;
  const count = t("editor.findReplace.matchCount", {
    current: String(current),
    total: String(total),
  });

  function close() {
    onClose();
    requestAnimationFrame(() => {
      if (editor && !editor.isDestroyed) editor.commands.focus();
    });
  }

  function replaceCurrent() {
    if (total && !blockEdit()) editor?.commands.replaceCurrentResult(replaceTerm);
  }

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: reduceMotion ? 0 : 0.15 }}
          data-find-replace
          role="search"
          aria-label={t("editor.findReplace.find")}
          className="writing-context mx-auto mt-2 flex w-[min(100%,21cm)] flex-col gap-1.5 rounded-lg p-2"
          onKeyDown={(event) => {
            if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            event.stopPropagation();
            close();
          }}
        >
          <div className="flex items-center gap-1">
            <ToolbarButton
              icon={showReplace ? ChevronDown : ChevronRight}
              title={t("editor.findReplace.replace")}
              aria-expanded={showReplace}
              onClick={onToggleReplace}
            />
            <div className="find-field">
              <Search aria-hidden className="size-4 shrink-0" />
              <input
                ref={searchInput}
                type="text"
                spellCheck={false}
                value={term}
                onChange={(event) => editor.commands.setSearchTerm(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                  event.preventDefault();
                  if (event.shiftKey) editor.commands.previousSearchResult();
                  else editor.commands.nextSearchResult();
                }}
                placeholder={t("editor.findReplace.find")}
                aria-label={t("editor.findReplace.find")}
              />
              <span role="status" className="shrink-0 whitespace-nowrap text-xs tabular-nums">
                {term && (total ? (
                  <>
                    <span aria-hidden title={count}>{current} / {total}</span>
                    <span className="sr-only">{count}</span>
                  </>
                ) : t("editor.findReplace.noResults"))}
              </span>
              {term && (
                <ToolbarButton
                  icon={X}
                  className="size-6"
                  title={t("editor.palette.clear")}
                  onClick={() => {
                    editor.commands.clearSearch();
                    searchInput.current?.focus();
                  }}
                />
              )}
              <ToolbarButton
                icon={CaseSensitive}
                className="size-7"
                title={t("editor.findReplace.caseSensitive")}
                active={caseSensitive}
                onClick={() => editor.commands.setCaseSensitive(!caseSensitive)}
              />
            </div>
            <ToolbarButton
              icon={ChevronUp}
              title={`${t("editor.inline.previous")} (Shift+Enter)`}
              onClick={() => editor.commands.previousSearchResult()}
              disabled={!total}
            />
            <ToolbarButton
              icon={ChevronDown}
              title={`${t("editor.inline.next")} (Enter)`}
              onClick={() => editor.commands.nextSearchResult()}
              disabled={!total}
            />
            <span className="mx-0.5 h-4 w-px bg-border" />
            <ToolbarButton icon={X} title={`${t("editor.inline.close")} (Esc)`} onClick={close} />
          </div>
          {showReplace && (
            <div className="flex items-center gap-1 pl-9">
              <div className="find-field">
                <Replace aria-hidden className="size-4 shrink-0" />
                <input
                  type="text"
                  value={replaceTerm}
                  onChange={(event) => setReplaceTerm(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                    event.preventDefault();
                    replaceCurrent();
                  }}
                  placeholder={t("editor.findReplace.replacement")}
                  aria-label={t("editor.findReplace.replacement")}
                />
              </div>
              <button type="button" className="find-action" disabled={!total} onClick={replaceCurrent}>
                {t("editor.findReplace.replace")}
              </button>
              <button
                type="button"
                className="find-action"
                disabled={!total}
                title={t("editor.findReplace.replaceAll")}
                onClick={() => {
                  if (!blockEdit()) editor.commands.replaceAllResults(replaceTerm);
                }}
              >
                {t("editor.findReplace.replaceAllShort")}
              </button>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
