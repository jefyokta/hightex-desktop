import type { Editor } from "@tiptap/core";
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { LockKeyhole, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDocumentPDFRequest } from "@/context/document-pdf-context";
import type { ReviewState } from "@/editor/review-state";
import { ShouldNotified } from "@/exception/interfaces/should-notified";
import { t } from "@/utils/lang";

type Reason = "draft" | "saving" | "pdf" | "busy" | "comparison";

function notice(reason: Reason, action?: ReactNode) {
  return new ShouldNotified({
    message: t("editor.protected.title"),
    description: t(`editor.protected.${reason}`),
    action,
    // The draft controls occupy the bottom of the editor.
    position: reason === "draft" || reason === "saving" ? "top-right" : undefined,
    log: false,
  });
}

// Non-editable surfaces often receive only keydown, without beforeinput or paste.
function editingKey(event: KeyboardEvent) {
  const { key, ctrlKey, metaKey, altKey, shiftKey } = event;
  if (key === "Backspace" || key === "Delete" || key === "Enter") return true;
  if (key === "Insert") return shiftKey;
  if (event.isComposing || key === "Dead") return true;
  if ((!ctrlKey && !metaKey) || event.getModifierState("AltGraph")) return key.length === 1;
  if (altKey) return false;
  return ["b", "i", "u", "v", "x", "y", "z"].includes(key.toLowerCase()) ||
    (shiftKey && ["Digit7", "Digit8"].includes(event.code));
}

function intercept(event: Event, notify: () => void) {
  if (event.defaultPrevented) return;
  if (event instanceof KeyboardEvent && !editingKey(event)) return;
  event.preventDefault();
  event.stopPropagation();
  if (!(event instanceof KeyboardEvent && event.repeat)) notify();
}

type DraftReview = { state: ReviewState; saving: boolean; focus(): void };

// Sonner keeps dismissed JSX in its history. Clear the action's reference
// to the chapter and its draft when the lock ends.
function reviewButton(action: { run?: () => void }) {
  return <Button size="sm" variant="outline" onClick={() => action.run?.()}>
    {t("editor.protected.review")}
  </Button>;
}

export function useProtectedEditing(editor: Editor | null, review?: DraftReview) {
  const exporting = !!useDocumentPDFRequest()?.busy;
  const notify = useRef<() => void>();
  useLayoutEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const dom = editor.view.dom;
    const host = dom.parentElement;
    if (!host) return;
    let current: ShouldNotified | undefined;
    const action: { run?: () => void } = {};
    const dismiss = () => {
      action.run = undefined;
      if (current) toast.dismiss(current.id);
      current = undefined;
    };
    const focusDraft = () => {
      if (!review?.state.current || !dom.isConnected || !editor.options.editable) return;
      dismiss();
      review.focus();
    };
    const show = () => {
      if (editor.isDestroyed || editor.isEditable || !dom.isConnected) return;
      if (current && toast.getToasts().some(item => item.id === current?.id)) return;
      const reason = exporting ? "pdf" : review?.saving ? "saving" :
        review?.state.current ? "draft" : "busy";
      if (reason === "draft") action.run = focusDraft;
      current ??= notice(reason, reason === "draft" ? reviewButton(action) : undefined);
      window.dispatchEvent(new ErrorEvent("error", { error: current }));
    };
    notify.current = show;

    // ReviewLock makes the ProseMirror root inert. Keep its immediate wrapper
    // focusable during the lock, without taking input from chat or other fields.
    const original = host.getAttribute("tabindex");
    const restore = () => {
      if (original === null) host.removeAttribute("tabindex");
      else host.setAttribute("tabindex", original);
    };
    const sync = () => {
      if (editor.isDestroyed || editor.isEditable) {
        restore();
        dismiss();
      } else {
        host.tabIndex = -1;
      }
    };
    sync();
    if (!exporting && review?.state.hadFocus && review.state.current && document.activeElement === document.body)
      host.focus({ preventScroll: true });
    const observer = new MutationObserver(sync);
    observer.observe(dom, { attributes: true, attributeFilter: ["contenteditable"] });
    const attempt = (event: Event) => {
      if (editor.isDestroyed || editor.isEditable) return;
      if (event.target !== host && event.target !== dom) return;
      intercept(event, show);
    };
    const events = ["keydown", "beforeinput", "paste", "cut", "compositionstart"];
    for (const name of events) host.addEventListener(name, attempt, true);
    return () => {
      notify.current = undefined;
      observer.disconnect();
      for (const name of events) host.removeEventListener(name, attempt, true);
      restore();
      dismiss();
    };
  }, [editor, review?.state, review?.saving, exporting]);

  return useCallback(() => {
    if (!editor || editor.isDestroyed) return true;
    if (editor.isEditable) return false;
    notify.current?.();
    return true;
  }, [editor]);
}

// Radix traps focus in the dialog and the global toaster sits behind it.
export function useProtectedDialog(reason: "comparison" | "pdf" | undefined, edit?: () => void) {
  const [warning, setWarning] = useState<ShouldNotified>();
  useLayoutEffect(() => { setWarning(undefined); }, [reason]);
  const handle = (event: React.SyntheticEvent) => {
    if (!reason || !(event.target instanceof HTMLElement)) return;
    if (reason === "comparison" && event.target !== event.currentTarget &&
        !event.target.closest("[data-comparison-scroll]")) return;
    if (event.target.closest("input, textarea, select, a, [contenteditable=true]")) return;
    if (event.target.closest("button") && event.nativeEvent instanceof KeyboardEvent &&
        ["Enter", " "].includes(event.nativeEvent.key)) return;
    intercept(event.nativeEvent, () => {
      if (!warning) setWarning(notice(reason));
    });
  };
  return {
    events: { onKeyDownCapture: handle, onPasteCapture: handle, onCutCapture: handle },
    message: reason && warning && (
      <div role="alert" className="flex flex-wrap items-center gap-2 border-b bg-muted px-4 py-2 text-xs">
        <LockKeyhole className="size-4" />
        <div className="min-w-32 flex-1">
          <strong>{warning.message}</strong>
          <p>{warning.description}</p>
        </div>
        {edit && <Button size="sm" onClick={edit}>{t("editor.protected.edit")}</Button>}
        <Button variant="ghost" size="icon-sm" aria-label={t("common.close")}
          onClick={() => setWarning(undefined)}><X /></Button>
      </div>
    ),
  };
}
