import { useStore } from "zustand";
import { activeDocument, type ActiveDocument } from "@/editor/active-document";

export function useChapterStore(): ActiveDocument;
export function useChapterStore<T>(selector: (state: ActiveDocument) => T): T;
export function useChapterStore<T>(selector?: (state: ActiveDocument) => T) {
  const select = (state: ActiveDocument) => selector ? selector(state) : state;
  return useStore(activeDocument, select);
}
