import { GuidanceHistory, useGuidanceHistory } from "./guidance-history";
import { Fragment, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { Download, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { useIPC } from "@/hooks/use-ipc";
import { formPackageProblems } from "@/forms/fields";
import { t } from "@/utils/lang";
import {
  FORM_CATALOG,
  buildFormSheets,
  defaultSelection,
  formLabel,
  formTitle,
  type FormCode,
  type FormPrintInput,
  type FormSelection,
} from "@/forms/model";
import {
  formDraftSelection,
  type WorkspaceFormDraft,
} from "@/forms/draft";
import type { FormInputContext } from "@/components/forms/form-inputs";
import { FormPreview } from "@/components/forms/form-preview";
import { scrollToFormSection } from "@/components/forms/form-navigation";

export function FormWorkspace({
  document,
  proposalDate,
  context,
  draft,
  setDraft,
  busy,
  setBusy,
}: {
  document: HighTexDocument;
  proposalDate: string;
  context: FormInputContext;
  draft: WorkspaceFormDraft;
  setDraft: Dispatch<SetStateAction<WorkspaceFormDraft>>;
  busy: boolean;
  setBusy(busy: boolean): void;
}) {
  const packageRef = useRef<HTMLFormElement>(null);
  const jumpRef = useRef<HTMLButtonElement>(null);
  const [activeCode, setActiveCode] = useState<FormCode>("TA07");
  const exporting = useRef(false);
  const [message, setMessage] = useState("");
  const { source, data } = context;
  const selection = useMemo(() => formDraftSelection(draft), [draft]);
  const forms = FORM_CATALOG.filter((form) =>
    form.stages.includes(draft.stage),
  );
  const current = forms.some((form) => form.code === activeCode)
    ? activeCode
    : forms[0].code;
  const history = useGuidanceHistory(document.id, draft.stage, proposalDate,
    draft.values[`${draft.stage}.autoGuidance`] === "yes");
  const blocked = history.enabled && !history.cards;
  const input = useMemo<FormPrintInput>(
    () => ({
      documentId: document.id,
      guidance: history.cards,
      stage: draft.stage,
      data,
      selection,
    }),
    [document.id, draft.stage, data, selection, history.cards],
  );
  const preview = useMemo<FormPrintInput>(
    () => ({ ...input, selection: [{ code: current }] }),
    [input, current],
  );
  const sheets = buildFormSheets(input);
  const problems = formPackageProblems(
    data,
    draft.stage,
    selection.map((item) => item.code),
  );
  const invalid = problems.filter((item) => item.problem !== "missing");
  const ready = Boolean(
    source.name.trim() &&
      source.nim.trim() &&
      source.title.trim() &&
      sheets.length &&
      !draft.conflicts.length &&
      !invalid.length && !(blocked && selection.some(item => item.code === "B2")),
  );

  const choose = (next: FormSelection[]) =>
    setDraft((state) => ({
      ...state,
      values: {
        ...state.values,
        [`${state.stage}.choices`]: JSON.stringify(next),
      },
      conflicts: state.conflicts.filter(
        (conflict) => conflict.field !== `${state.stage}.choices`,
      ),
    }));

  const exportArchive = async () => {
    if (exporting.current || !ready) return;
    exporting.current = true;
    setBusy(true);
    setMessage("");
    try {
      const result = await useIPC("formPrint").formPrint.export(input);
      if (result) setMessage(t("forms.zip_saved", { path: result.path }));
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : t("forms.export_failed"),
      );
    } finally {
      exporting.current = false;
      setBusy(false);
    }
  };

  return (
    <>
      <form
        ref={packageRef}
        tabIndex={-1}
        id="forms-package"
        data-tour="forms-workspace"
        className="forms-package min-w-0 space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          void exportArchive();
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">{t("forms.package")}</h2>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs text-muted-foreground">
              {t("forms.zip_count", { count: sheets.length })}
            </span>
            <Button
              data-tour="forms-export"
              type="submit"
              className="workspace-primary"
              disabled={!ready || busy}
            >
              {busy ? <Loader2 className="animate-spin" /> : <Download />}
              {t(busy ? "forms.exporting" : "forms.download_zip")}
            </Button>
          </div>
        </div>
        {!ready && (
          <div
            data-form-package-review
            className="rounded-xl bg-foreground/4 p-3 text-xs"
            role="status"
          >
            {invalid.length > 0 ? (
              <p className="text-destructive">
                {t("forms.data_fix_before_export")}:{" "}
                {invalid.map((item) => item.field.label).join(", ")}
              </p>
            ) : draft.conflicts.length ? (
              <button
                className="workspace-link underline"
                type="button"
                onClick={() =>
                  scrollToFormSection(
                    packageRef.current?.ownerDocument.getElementById(
                      "forms-data",
                    ) ?? null,
                  )
                }
              >
                {t("forms.migration_title")}
              </button>
            ) : blocked && selection.some(item => item.code === "B2") ? (
              <p>{t("guidance_card.check")}</p>
            ) : !sheets.length ? (
              <p>{t("forms.choose_forms")}</p>
            ) : !source.name.trim() || !source.nim.trim() ? (
              <Link className="workspace-link underline" to="/profile">
                {t("forms.missing_profile")}
              </Link>
            ) : (
              <p>{t("forms.missing_title")}</p>
            )}
          </div>
        )}
        <fieldset
          data-tour="forms-selection"
          disabled={busy}
          className="min-w-0 rounded-xl bg-muted p-3"
        >
          <div className="flex items-center justify-between gap-1 px-1 pb-2">
            <span className="text-xs font-semibold">
              {t("forms.choose_forms")}
            </span>
            <div className="flex gap-1">
              <Button
                type="button"
                variant="secondary"
                size="xs"
                onClick={() => choose(defaultSelection(draft.stage))}
              >
                {t("forms.all")}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="xs"
                onClick={() => choose([])}
              >
                {t("forms.clear")}
              </Button>
            </div>
          </div>
          <div className="space-y-1">
            {forms.map((form) => {
              const selected = selection.some(
                (item) => item.code === form.code,
              );
              return (
                <Fragment key={form.code}>
                  <div
                    className={`forms-choice relative flex items-center gap-3 rounded-lg px-2.5 ${current === form.code ? "workspace-current" : ""}`}
                  >
                    <Checkbox
                      checked={selected}
                      aria-label={`${formLabel(form.code)} ${form.title}`}
                      onCheckedChange={(checked) =>
                        choose(
                          checked
                            ? [...selection, { code: form.code }]
                            : selection.filter(
                                (item) => item.code !== form.code,
                              ),
                        )
                      }
                    />
                    <button
                      type="button"
                      className="min-w-0 flex-1 py-2 text-left"
                      aria-pressed={current === form.code}
                      data-view-form={form.code}
                      onClick={() => {
                        setActiveCode(form.code);
                        if (jumpRef.current?.offsetWidth) {
                          scrollToFormSection(
                            jumpRef.current.closest(".forms-reader"),
                          );
                          jumpRef.current.focus({ preventScroll: true });
                        }
                      }}
                    >
                      <span className="text-xs font-semibold">
                        {formLabel(form.code)}
                      </span>
                      <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">
                        {form.title}
                      </span>
                    </button>
                  </div>
                  {form.code === "B2" && <GuidanceHistory history={history} toggle={value => {
                    setActiveCode("B2");
                    setDraft(state => ({ ...state, values: {
                      ...state.values, [`${state.stage}.autoGuidance`]: value ? "yes" : "no",
                    } }));
                  }} />}
                </Fragment>
              );
            })}
          </div>
          <p className="px-2 pt-3 text-xs leading-relaxed text-muted-foreground">
            {t("forms.zip_hint")}
          </p>
        </fieldset>
        {message && (
          <p
            role="status"
            className="rounded-xl bg-foreground/4 p-3 text-xs break-words"
          >
            {message}
          </p>
        )}
      </form>
      <section
        tabIndex={-1}
        className="forms-reader min-w-0 space-y-2"
        data-tour="forms-preview"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">
            {formLabel(current)} · {formTitle(current)}
          </h2>
          <Button
            ref={jumpRef}
            className="forms-jump"
            type="button"
            size="sm"
            variant="secondary"
            aria-controls="forms-package"
            onClick={() => scrollToFormSection(packageRef.current)}
          >
            {t("forms.package")}
          </Button>
        </div>
        {current === "B2" && blocked ? <p role="status">{t("guidance_card.check")}</p> : invalid.length ? (
          <p className="rounded-xl bg-muted p-5 text-sm text-muted-foreground">
            {t("forms.data_fix_before_export")} ·{" "}
            {invalid.map((item) => item.field.label).join(", ")}
          </p>
        ) : (
          <FormPreview key={current} input={preview} />
        )}
      </section>
    </>
  );
}
