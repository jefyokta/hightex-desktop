import { type Editor, Extension } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

export interface SearchReplaceStorage {
  searchTerm: string;
  caseSensitive: boolean;
  results: { from: number; to: number }[];
  currentIndex: number;
}

export const searchReplacePluginKey = new PluginKey("searchReplace");

declare module "@tiptap/core" {
  interface Storage {
    searchReplace: SearchReplaceStorage;
  }

  interface Commands<ReturnType> {
    searchReplace: {
      searchSelection: () => ReturnType;
      setSearchTerm: (term: string, from?: number) => ReturnType;
      setCaseSensitive: (value: boolean) => ReturnType;
      nextSearchResult: () => ReturnType;
      previousSearchResult: () => ReturnType;
      replaceCurrentResult: (replacement: string) => ReturnType;
      replaceAllResults: (replacement: string) => ReturnType;
      clearSearch: () => ReturnType;
    };
  }
}

function findMatches(
  doc: Node,
  searchTerm: string,
  caseSensitive: boolean,
): { from: number; to: number }[] {
  const results: { from: number; to: number }[] = [];

  if (!searchTerm || !doc) return results;

  const term = caseSensitive ? searchTerm : searchTerm.toLowerCase();

  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;

    const text = caseSensitive ? node.text : node.text.toLowerCase();
    let index = 0;

    while (index < text.length) {
      const found = text.indexOf(term, index);
      if (found === -1) break;

      results.push({
        from: pos + found,
        to: pos + found + term.length,
      });

      index = found + 1;
    }
  });

  return results;
}

function createDecorations(
  doc: Node,
  storage: SearchReplaceStorage,
): DecorationSet {
  const { searchTerm, results, currentIndex } = storage;

  if (!searchTerm || results.length === 0 || !doc) {
    return DecorationSet.empty;
  }

  const decorations: Decoration[] = [];
  const docSize = doc.content.size;

  for (let i = 0; i < results.length; i++) {
    const result = results[i];

    // Validate positions against current document bounds
    if (result.from < 0 || result.to > docSize || result.from >= result.to) {
      continue;
    }

    const className =
      i === currentIndex ? "search-highlight-active" : "search-highlight";

    decorations.push(
      Decoration.inline(result.from, result.to, {
        class: className,
      }),
    );
  }

  return DecorationSet.create(doc, decorations);
}

function revealCurrentResult(editor: Editor, storage: SearchReplaceStorage) {
  const target = storage.results[storage.currentIndex];
  if (!target) return;
  requestAnimationFrame(() => {
    if (!editor.isDestroyed && storage.results[storage.currentIndex] === target) {
      scrollToResult(editor, target);
    }
  });
}

function scrollToResult(
  editor: Editor,
  result: { from: number; to: number },
): void {
  try {
    if (!editor?.view?.coordsAtPos) return;
    const coords = editor.view.coordsAtPos(result.from);
    const mainScroll = document.getElementById("main-scroll");

    if (mainScroll && coords) {
      const scrollRect = mainScroll.getBoundingClientRect();
      const chrome =
        document.querySelector("[data-find-replace]") ??
        document.querySelector(".writing-tools");
      const clearance = chrome
        ? Math.max(
            120,
            chrome.getBoundingClientRect().bottom - scrollRect.top + 24,
          )
        : 120;
      if (coords.top >= scrollRect.top + clearance && coords.bottom <= scrollRect.bottom - 24) {
        return;
      }
      const targetY =
        coords.top - scrollRect.top + mainScroll.scrollTop - clearance;

      mainScroll.scrollTo({
        top: targetY,
        behavior: "smooth",
      });
    }
  } catch {
    // Position might be out of range, ignore safely
  }
}

export const SearchReplace = Extension.create<object, SearchReplaceStorage>({
  name: "searchReplace",

  addStorage() {
    return {
      searchTerm: "",
      caseSensitive: false,
      results: [],
      currentIndex: -1,
    };
  },

  addCommands() {
    return {
      searchSelection:
        () =>
        ({ state, commands }) => {
          const selection = state.selection;
          if (!(selection instanceof TextSelection) || selection.empty) return false;

          // Match the same text runs as findMatches, excluding inline objects and breaks.
          const { $from, $to, from, to } = selection;
          if (!$from.sameParent($to)) return false;
          const { node, offset } = $from.parent.childAfter($from.parentOffset);
          if (!node?.isText || $to.parentOffset > offset + node.nodeSize) return false;
          const term = state.doc.textBetween(from, to);
          if (!term.trim() || /[\r\n]/.test(term)) return false;
          return commands.setSearchTerm(term, from);
        },

      setSearchTerm:
        (term, from) =>
        ({ tr, dispatch, editor }) => {
          if (!dispatch) return true;
          const s = this.storage;
          s.searchTerm = term;
          s.results = findMatches(tr.doc, term, s.caseSensitive);
          const selected = from === undefined ? -1 : s.results.findIndex(match => match.from === from);
          s.currentIndex = s.results.length ? Math.max(0, selected) : -1;
          tr.setMeta(searchReplacePluginKey, { type: "setSearchTerm" });
          revealCurrentResult(editor, s);
          return true;
        },

      setCaseSensitive:
        (value) =>
        ({ commands, dispatch }) => {
          if (!dispatch) return true;
          const s = this.storage;
          s.caseSensitive = value;
          return commands.setSearchTerm(s.searchTerm, s.results[s.currentIndex]?.from);
        },

      nextSearchResult:
        () =>
        ({ tr, dispatch, editor }) => {
          const s = this.storage;
          if (s.results.length === 0) return false;

          s.currentIndex = (s.currentIndex + 1) % s.results.length;

          if (dispatch) {
            tr.setMeta(searchReplacePluginKey, { type: "next" });
          }

          revealCurrentResult(editor, s);

          return true;
        },

      previousSearchResult:
        () =>
        ({ tr, dispatch, editor }) => {
          const s = this.storage;
          if (s.results.length === 0) return false;

          s.currentIndex =
            (s.currentIndex - 1 + s.results.length) % s.results.length;

          if (dispatch) {
            tr.setMeta(searchReplacePluginKey, { type: "previous" });
          }

          revealCurrentResult(editor, s);

          return true;
        },

      replaceCurrentResult:
        (replacement: string) =>
        ({ tr, dispatch, editor }) => {
          const s = this.storage;
          if (s.results.length === 0 || s.currentIndex < 0) return false;

          const result = s.results[s.currentIndex];
          if (
            result.from > tr.doc.content.size ||
            result.to > tr.doc.content.size
          ) {
            return false;
          }

          const savedIndex = s.currentIndex;

          if (dispatch) {
            tr.insertText(replacement, result.from, result.to);
            const newResults = findMatches(
              tr.doc,
              s.searchTerm,
              s.caseSensitive,
            );
            s.results = newResults;
            if (newResults.length === 0) {
              s.currentIndex = -1;
            } else {
              s.currentIndex = savedIndex >= newResults.length ? 0 : savedIndex;
            }
            tr.setMeta(searchReplacePluginKey, { type: "replace" });

            revealCurrentResult(editor, s);
          }

          return true;
        },

      replaceAllResults:
        (replacement: string) =>
        ({ tr, dispatch }) => {
          const s = this.storage;
          if (s.results.length === 0) return false;

          if (dispatch) {
            const sorted = [...s.results].sort((a, b) => b.from - a.from);
            for (const result of sorted) {
              if (
                result.from <= tr.doc.content.size &&
                result.to <= tr.doc.content.size
              ) {
                tr.insertText(replacement, result.from, result.to);
              }
            }

            const newResults = findMatches(
              tr.doc,
              s.searchTerm,
              s.caseSensitive,
            );
            s.results = newResults;
            s.currentIndex = newResults.length > 0 ? 0 : -1;
            tr.setMeta(searchReplacePluginKey, { type: "replaceAll" });
          }

          return true;
        },

      clearSearch:
        () =>
        ({ tr, dispatch }) => {
          const s = this.storage;
          if (!s.searchTerm && s.results.length === 0) {
            return true;
          }

          s.searchTerm = "";
          s.results = [];
          s.currentIndex = -1;

          if (dispatch) {
            tr.setMeta(searchReplacePluginKey, { type: "clear" });
          }

          return true;
        },
    };
  },

  addProseMirrorPlugins() {
    const extensionThis = this;

    return [
      new Plugin({
        key: searchReplacePluginKey,
        state: {
          init() {
            return DecorationSet.empty;
          },
          apply(tr, oldSet, _oldState, newState) {
            const meta = tr.getMeta(searchReplacePluginKey);
            const s = extensionThis.storage;

            // Explicit search/replace meta event
            if (meta) {
              return createDecorations(newState.doc, s);
            }

            // External doc change while search is active
            if (tr.docChanged && s.searchTerm) {
              s.results = findMatches(
                newState.doc,
                s.searchTerm,
                s.caseSensitive,
              );
              if (s.results.length === 0) {
                s.currentIndex = -1;
              } else if (s.currentIndex < 0 || s.currentIndex >= s.results.length) {
                s.currentIndex = 0;
              }
              return createDecorations(newState.doc, s);
            }

            if (tr.docChanged) {
              return oldSet.map(tr.mapping, tr.doc);
            }

            return oldSet;
          },
        },
        props: {
          decorations(state) {
            return this.getState(state);
          },
        },
      }),
    ];
  },
});
