import { createStore } from "zustand/vanilla";
import type { Chapter } from "./chapter";
import type { Document } from "./document";

export interface ActiveDocument {
  readonly document?: Document;
  readonly chapter: Chapter | null;
}

const store = createStore<ActiveDocument>(() => ({ chapter: null }));

/** One selection per renderer. Two loads of the same file have distinct owners. */
export const activeDocument = {
  getState: store.getState,
  getInitialState: store.getInitialState,
  subscribe: store.subscribe,

  select(document: Document | undefined, chapter: Chapter | null = null) {
    if (chapter && chapter.document !== document)
      throw new Error("Chapter belongs to another document");
    store.setState({ document, chapter }, true);
  },

  release(document: Document) {
    if (store.getState().document === document)
      store.setState({ chapter: null }, true);
  },
};
