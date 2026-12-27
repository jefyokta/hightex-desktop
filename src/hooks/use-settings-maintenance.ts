import { useRef, useState } from "react";
import { toast } from "sonner";
import { HighTexDB } from "@/editor/storage/hightex-db";
import {
  cleanUnusedProgress,
  type CleanProgressEvent,
} from "@/utils/clean-unused-data";
import { t } from "@/utils/lang";
import { confirm } from "@/utils/confirm";
import { useConfig } from "./use-config";
import { useCitationCleanup } from "./use-citation-cleanup";

type MaintenanceTask = "cache" | "config" | "documents";
type ProgressToast = string | number;

function reportCleanup(event: CleanProgressEvent, id: ProgressToast) {
  switch (event.type) {
    case "start":
      toast.loading(
        t("settings.data.clear_cache.progress.start", {
          chaptersCount: event.totals.chapters,
          imagesCount: event.totals.images,
        }),
        { id },
      );
      return;
    case "chapter":
    case "image":
      toast.loading(
        t("settings.data.clear_cache.progress.deleting", {
          name: event.type === "chapter" ? "chapters" : "images",
          index: event.index,
          total: event.total,
        }),
        { id },
      );
      return;
    case "done":
      toast.success(
        t("settings.data.clear_cache.progress.done", {
          deletedChapters: event.deletedChapters,
          deletedImages: event.deletedImages,
        }),
        { id },
      );
  }
}

/** Reserve the task before confirmation so repeated clicks cannot start overlapping cleanups. */
export function useSettingsMaintenance() {
  const { resetConfig } = useConfig();
  const citations = useCitationCleanup();
  const [task, setTask] = useState<MaintenanceTask | null>(null);
  const pending = useRef(false);

  const run = async (
    task: MaintenanceTask,
    action: (id: ProgressToast) => Promise<void>,
  ) => {
    if (pending.current || citations.cleaning) return;
    pending.current = true;
    setTask(task);
    const id = `settings-maintenance-${task}`;
    try {
      const confirmation = {
        cache: {
          title: t("settings.data.clear_cache.confirm"),
          desc: t("settings.data.clear_cache.warning"),
          confirmText: t("settings.data.clear_cache.label"),
          destructive: true,
        },
        config: {
          title: t("settings.data.config.confirm"),
          desc: t("settings.data.config.warning"),
          confirmText: t("settings.data.reset_action"),
          destructive: true,
        },
        documents: {
          title: t("settings.data.clear_data.confirm"),
          desc: t("settings.data.clear_data.warning"),
          confirmText: t("settings.data.clear_data.action"),
          destructive: true,
        },
      }[task];
      if (!(await confirm(confirmation))) return;
      toast.loading(t("common.loading"), { id });
      await action(id);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("settings.data.clear_cache.progress.failed"),
        { id },
      );
    } finally {
      pending.current = false;
      setTask(null);
    }
  };

  const clearCache = () =>
    run("cache", async (id) => {
      toast.loading(t("settings.data.clear_cache.progress.clean_unused"), {
        id,
      });
      for await (const event of cleanUnusedProgress()) reportCleanup(event, id);
    });

  const resetPreferences = () =>
    run("config", async (id) => {
      await resetConfig();
      toast.success(t("common.done_action"), { id });
    });

  const clearDocuments = () =>
    run("documents", async (id) => {
      toast.loading(t("settings.data.clear_data.deleting.start"), { id });
      const documents = await HighTexDB.getMainDocuments();
      const db = HighTexDB.getInstance();
      for (const [index, document] of documents.entries()) {
        toast.loading(
          t("settings.data.clear_data.deleting.progress", {
            deleted: index + 1,
            total: documents.length,
            identifier: document.title || document.id,
          }),
          { id },
        );
        await db.deleteDocument(document.id);
      }
      toast.success(
        t("settings.data.clear_data.deleting.done", {
          total: documents.length,
        }),
        { id },
      );
    });

  return {
    task,
    busy: task !== null || citations.cleaning,
    cleaningCitations: citations.cleaning,
    clearCache,
    resetPreferences,
    clearDocuments,
    deleteUnusedCitations: citations.deleteUnusedCitations,
  };
}
