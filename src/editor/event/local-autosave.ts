import type { JSONContent } from "@tiptap/core";

type Draft = { content: JSONContent[]; persist(): Promise<void> };
type Status = "saved" | "pending" | "saving" | "failed";

// Storage already serializes chapter writes. Only the newest request for each
// chapter can settle its indicator or become a retry candidate.
export class LocalAutosave {
  private pending = new Map<string, Draft>();
  private failed = new Map<string, Draft>();
  private listeners = new Set<() => void>();
  private timer?: ReturnType<typeof setTimeout>;
  private status: Status = "saved";

  read = () => this.status;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private refresh() {
    const next = this.failed.size ? "failed" : !this.pending.size ? "saved" :
      this.timer ? "pending" : "saving";
    if (this.status === next) return;
    this.status = next;
    this.listeners.forEach(listener => listener());
  }

  unsaved(id: string) {
    return this.failed.get(id)?.content;
  }

  async write(id: string, draft: Draft) {
    if (!this.pending.size) {
      this.timer = setTimeout(() => {
        this.timer = undefined;
        this.refresh();
      }, 500);
    }
    this.pending.set(id, draft);
    this.failed.delete(id);
    this.refresh();
    try {
      await draft.persist();
    } catch (error) {
      if (this.pending.get(id) === draft) this.failed.set(id, draft);
      throw error;
    } finally {
      if (this.pending.get(id) === draft) this.pending.delete(id);
      if (!this.pending.size) {
        clearTimeout(this.timer);
        this.timer = undefined;
      }
      this.refresh();
    }
  }

  async retry() {
    await Promise.all(Array.from(this.failed, ([id, draft]) => this.write(id, draft)));
  }
}

const autosaves = new WeakMap<object, LocalAutosave>();

export function localAutosave(document: object) {
  let autosave = autosaves.get(document);
  if (!autosave) {
    autosave = new LocalAutosave();
    autosaves.set(document, autosave);
  }
  return autosave;
}
