import { AlertCircle, FileCheck2, FileWarning, Loader2, Save, TriangleAlert } from "lucide-react";
import type { DocumentSaveState } from "@/editor/document/files/contracts";
import { useAppLanguage } from "@/hooks/use-app-language";
import { t } from "@/utils/lang";

type SaveStatus =
  | "saving"
  | "error"
  | "external_changed"
  | "local"
  | "modified"
  | "file_saved";

const appearances = {
  saving: { icon: Loader2, tone: "info" },
  error: { icon: AlertCircle, tone: "danger" },
  external_changed: { icon: FileWarning, tone: "warning" },
  local: { icon: Save, tone: "neutral" },
  modified: { icon: Save, tone: "warning" },
  file_saved: { icon: FileCheck2, tone: "success" },
};

function saveStatus(state: DocumentSaveState): SaveStatus {
  if (state.saving) return "saving";
  if (state.error) return "error";
  if (state.externalChanged) return "external_changed";
  if (!state.path || state.missing) return "local";
  return state.modified ? "modified" : "file_saved";
}

export function describeSaveState(state: DocumentSaveState) {
  const status = saveStatus(state);
  const hint = state.externalChanged
    ? t("editor.save.external_hint")
    : state.missing
      ? t("editor.save.missing_hint")
      : !state.path
        ? t("editor.save.local_hint")
        : t(state.modified ? "editor.save.modified_hint" : "editor.save.file_hint");

  return {
    status,
    label: t(`editor.save.${status}`),
    hint,
    ...(status === "local" && state.missing
      ? { icon: TriangleAlert, tone: "warning" }
      : appearances[status]),
  };
}

interface Props {
  state: DocumentSaveState;
  presentation: ReturnType<typeof describeSaveState>;
}

export function DocumentFileStatus({ state, presentation }: Props) {
  const language = useAppLanguage();
  const fileName = state.path?.split(/[\\/]/).pop();
  const date =
    state.savedAt &&
    new Intl.DateTimeFormat(language, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(state.savedAt);

  return (
    <div data-document-file-status className="px-2.5 py-2">
      <div className="flex items-center gap-2.5">
        <span data-ui-tone={presentation.tone} className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted">
          <presentation.icon className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold" title={fileName}>
            {fileName || t("editor.save.no_file")}
          </p>
          <p role="status" className="text-xs text-muted-foreground">
            {presentation.label}
          </p>
        </div>
      </div>
      {state.path && (
        <p
          className="mt-2 line-clamp-2 text-xs leading-4 [overflow-wrap:anywhere] text-muted-foreground"
          title={state.path}
        >
          {state.path}
        </p>
      )}
      <p className="mt-1 text-xs leading-4 text-muted-foreground">
        {presentation.hint}
      </p>
      {date && !state.modified && (
        <p className="mt-1 text-[11px] text-muted-foreground">{date}</p>
      )}
      {state.error && (
        <div
          role="alert"
          data-ui-tone="danger"
          className="mt-3 rounded-md p-2.5"
        >
          <p className="text-xs font-medium">
            {t(`editor.save.errors.${state.error.code}`)}
          </p>
          <p className="mt-1 max-h-24 overflow-y-auto text-xs leading-4 break-words">
            {state.error.detail}
          </p>
        </div>
      )}
    </div>
  );
}
