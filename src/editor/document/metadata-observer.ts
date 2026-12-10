import { liveQuery, type Subscription } from "dexie";
import { useIPC } from "@/hooks/use-ipc";
import {
  getWorkspaceAuthorProfile,
  resolveAuthorProfile,
} from "@/utils/document-profile";
import { Document } from ".";
import { Manager } from "../manager";

/** One mounted document owns its metadata/category subscription across windows. */
export class DocumentMetadataObserver {
  private stopped = false;
  private revision = 0;
  private signature?: string;
  private stored?: HighTexDocument;
  private readonly subscription: Subscription;
  private readonly offCategories?: () => void;

  constructor(
    private readonly document: Document,
    private readonly changed: () => void,
    private readonly failed: (error: unknown) => void,
  ) {
    this.subscription = liveQuery(() =>
      document.table.get(document.id),
    ).subscribe({
      next: (data) => {
        if (!data) return;
        this.stored = data;
        const signature = JSON.stringify({ ...data, updatedAt: undefined });
        if (signature === this.signature) return;
        this.signature = signature;
        this.refresh(data);
      },
      error: (error) => {
        if (!this.stopped) failed(error);
      },
    });
    this.offCategories = useIPC("hightex").hightex.onCategoriesChanged?.(() => {
      if (this.stored) this.refresh(this.stored);
    });
  }

  private refresh(data: HighTexDocument) {
    const revision = ++this.revision;
    const current = () => !this.stopped && revision === this.revision;
    void (async () => {
      const [category, profile] = await Promise.all([
        Document.resolveCategory(data.category, data),
        getWorkspaceAuthorProfile(),
      ]);
      if (!current()) return;
      const resolved = {
        ...data,
        profile: resolveAuthorProfile(data, profile),
        authorProfileMode: "workspace" as const,
      };
      if (!(await this.document.refreshMetadata(resolved, category, current)))
        return;
      this.changed();
      Manager.app.dispatch("document:updated", { document: resolved });
    })().catch((error) => {
      if (current()) {
        this.signature = undefined;
        this.failed(error);
      }
    });
  }

  stop() {
    this.stopped = true;
    this.revision++;
    this.subscription.unsubscribe();
    this.offCategories?.();
  }
}
