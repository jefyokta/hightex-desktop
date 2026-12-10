import { ShouldNotified } from "./interfaces/should-notified";
import { t } from "@/utils/lang";

/** A capture cannot continue for this editor revision; the user can retry. */
export class EditorPDFStateError extends ShouldNotified {
  constructor(message: string) {
    super({ message, description: message });
  }
}

export class EditorPDFPresentationChanged extends EditorPDFStateError {
  constructor() {
    super(t("editor.pagination.pdf_presentation_changed"));
  }
}
