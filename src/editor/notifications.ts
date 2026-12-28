import { onDesktopError } from "@/workspaces/editor/diagnostics";
import { ApplicationError } from "@/exception/interfaces/application-error";

type ErrorPayload = {
  error: unknown;
  name: string;
};

class EditorNotifications {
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
    callback: (payload: AppEvents[K]) => void,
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
    const offMainError = onDesktopError(callback);

    window.addEventListener("error", onError);

    window.addEventListener("unhandledrejection", onUnhandledRejection);

    return () => {
      window.removeEventListener("error", onError);
      offMainError?.();

      window.removeEventListener("unhandledrejection", onUnhandledRejection);
    };
  }
}

export const editorNotifications = new EditorNotifications();
