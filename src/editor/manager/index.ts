import { useIPC } from "@/hooks/use-ipc";
import { t } from "@/utils/lang";
import { MainProcessError } from "@/exception/interfaces/main-process-error";
import { ApplicationError } from "../../exception/interfaces/application-error";
import { events } from "../event";
import { HighTexDB } from "../storage/hightex-db";
import { Confirm } from "@/decorators/confirm";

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

  @Confirm(async (docId, _) => ({
    title: t("dashboard.delete_title"),
    desc: t("dashboard.delete_description", {
      title: await HighTexDB.getInstance()
        .documents.get(docId)
        .then((doc) => doc?.title || t("common.untitled_document")),
    }),
    destructive: true,
    confirmText: t("dashboard.delete"),
    cancelText: t("common.cancel"),
  }))
  static async deleteDocument(documentId: string, _version?: string) {
    const db = HighTexDB.getInstance();
    return await db.deleteDocument(documentId);
  }
  @Confirm(async (...docs) => ({
    title: t("dashboard.delete_many_title", { count: docs.length }),
    desc: t("dashboard.delete_many_description"),
    destructive: true,
    confirmText: t("dashboard.delete"),
    cancelText: t("common.cancel"),
  }))
  static async deleteDocuments(...documentIds: string[]) {
    const total = documentIds.length;
    const pt = progressiveToast({
      initialStatus: t("dashboard.deleting"),
      initialProgress: 0,
    });
    const deleted: string[] = [];

    try {
      for (let i = 0; i < total; i++) {
        const id = documentIds[i];

        await HighTexDB.getInstance().deleteDocument(id);

        pt.update(
          t("dashboard.deleting_progress", { current: i + 1, total }),
          Math.round(((i + 1) / total) * 100),
        );
        deleted.push(id);
      }

      pt.success({
        title: t("dashboard.delete_done", { count: total }),
      });
    } catch (e) {
      pt.error({ title: t("dashboard.delete_failed"), error: e });
    } finally {
      this.app.dispatch("documents:deleted", { documentIds: deleted });
    }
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
