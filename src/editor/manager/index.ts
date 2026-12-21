import { useIPC } from "@/hooks/use-ipc";
import { t } from "@/utils/lang";
import { MainProcessError } from "@/exception/interfaces/main-process-error";
import { ApplicationError } from "../../exception/interfaces/application-error";
import { events } from "../event";
import { HighTexDB } from "../storage/hightex-db";
import { confirm } from "@/utils/confirm";

import { ExportTimeout } from "@/exception/export-time-out";
import { progressiveToast } from "@/utils/progressive-toast";
import { ShouldNotified } from "@/exception/interfaces/should-notified";

type ErrorPayload = {
  error: unknown;
  name: string;
};

class App {
  dispatch<K extends keyof AppEvents>(eventName: K, payload: AppEvents[K]) {
    window.dispatchEvent(
      new CustomEvent(eventName, {
        detail: payload,
        bubbles: true,
        composed: true,
      }),
    );
  }

  on<K extends keyof AppEvents>(
    eventName: K,
    callback: (payload: AppEvents[K]) => any,
  ) {
    const listener = (e: Event) => {
      const ce = e as CustomEvent<AppEvents[K]>;

      callback(ce.detail);
    };

    window.addEventListener(eventName, listener);

    return () => {
      window.removeEventListener(eventName, listener);
    };
  }

  onError(callback: (payload: ErrorPayload) => void) {
    const normalize = (err: unknown): ErrorPayload => {
      if (err instanceof ApplicationError) {
        return {
          error: err,
          name: err.name,
        };
      }

      return {
        error: err,
        name: typeof err,
      };
    };
    const onMainError = (_: any, e: any) => {
      console.log(e);
      if ("name" in e && e.name === "export-timeout") {
        callback({
          error: new ExportTimeout(e.error.desc, e.error.logFile),
          name: e.name,
        });

        return;
      }
      if ("name" in e && e.name === "ShouldNotified") {
        callback({
          error: new ShouldNotified(e.error),
          name: e.name,
        });

        return;
      }
      callback(normalize(new MainProcessError(e)));
    };
    const onError = (event: ErrorEvent) => {
      if (event.error instanceof ApplicationError) {
        event.preventDefault();
      }

      callback(normalize(event.error));
    };

    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      if (event.reason instanceof ApplicationError) {
        event.preventDefault();
      }

      callback(normalize(event.reason));
    };
    const ipc = useIPC("ipcRenderer").ipcRenderer;
    ipc?.on("error", onMainError);

    window.addEventListener("error", onError);

    window.addEventListener("unhandledrejection", onUnhandledRejection);

    return () => {
      window.removeEventListener("error", onError);
      ipc?.off("error", onMainError);

      window.removeEventListener("unhandledrejection", onUnhandledRejection);
    };
  }
}

export class Manager {
  static readonly app = new App();

  static emit<K extends keyof typeof events>(
    event: K,
    ...args: Parameters<(typeof events)[K]>
  ) {
    const fn = events[event] as (...args: any[]) => any;

    return fn(...args);
  }

  static async deleteDocuments(...documentIds: string[]) {
    const db = HighTexDB.getInstance();
    const documents = await db.documents.bulkGet(documentIds);
    const targets = await Promise.all(
      documents.filter((doc): doc is HighTexDocument => !!doc).map(async (doc) => ({
        doc,
        ids: await db.documentDeletionIds(doc.id),
      })),
    );
    const total = targets.length;
    if (!total) return [];
    const version = total === 1 && targets[0].doc.parentId ? targets[0].doc : undefined;
    const versions = targets.reduce((count, target) => count + target.ids.length - 1, 0);
    const titles = targets.map(({ doc, ids }) => {
      const title = doc.title || t("common.untitled_document");
      return ids.length > 1
        ? t("dashboard.delete_with_versions", { title, count: ids.length - 1 })
        : "“" + title + "”";
    });
    const confirmed = await confirm({
      title: version
        ? t("dashboard.delete_version_title", { name: version.branchName || version.title })
        : total === 1
          ? t("dashboard.delete_title")
          : t("dashboard.delete_many_title", { count: total }),
      desc: version
        ? t("dashboard.delete_version_description")
        : [t("dashboard.delete_many_description"), ...titles].join("\n"),
      destructive: true,
      confirmText: t(version ? "dashboard.delete_version" : "dashboard.delete"),
    });
    if (!confirmed) return [];
    const pt = progressiveToast({
      initialStatus: t("dashboard.deleting"),
      initialProgress: 0,
    });
    const deleted: string[] = [];

    try {
      for (let i = 0; i < total; i++) {
        const { doc, ids } = targets[i];
        await db.deleteDocument(doc.id, ids);

        pt.update(
          t("dashboard.deleting_progress", { current: i + 1, total }),
          Math.round(((i + 1) / total) * 100),
        );
        deleted.push(...ids);
      }

      pt.success({
        title: version
          ? t("dashboard.version_deleted")
          : versions
            ? t("dashboard.deleted_with_versions", { count: total, versions })
            : t("dashboard.delete_done", { count: total }),
      });
    } catch (e) {
      pt.error({
        title: t("dashboard.delete_failed"),
        error: e instanceof ShouldNotified ? e.description : e,
      });
    } finally {
      if (deleted.length) this.app.dispatch("documents:deleted", { documentIds: deleted });
    }
    return deleted;
  }
  static element() {
    const el = document.getElementById("page");
    return el;
  }

  static scrollTo(id: string) {
    const parent = document.getElementById("main-scroll");
    const el = document.getElementById(id);
    if (!el || !parent) {
      return;
    }

    const rect = el.getBoundingClientRect();
    const parentRect = parent.getBoundingClientRect();

    parent.scrollTo({
      top: rect.top - parentRect.top + parent.scrollTop - 70,
      behavior: "smooth",
    });
  }
}
