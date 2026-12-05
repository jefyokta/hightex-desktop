import { createElement, type ReactNode } from "react";
import { ShouldNotified } from "./interfaces/should-notified";
import { t } from "@/utils/lang";

/** Expected document problems keep their recovery action in the normal error flow. */
export class DocumentPresentationError extends ShouldNotified {
  constructor(description: string, action: ReactNode, cause?: unknown) {
    super({
      message: t("editor.pagination.pdf_needs_attention"),
      description,
      action: createElement(
        "div",
        { "data-document-error-actions": "" },
        action,
      ),
    });
    this.cause = cause;
  }
}
