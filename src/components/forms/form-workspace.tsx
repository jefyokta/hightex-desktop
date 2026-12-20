import { GuidanceHistory, useGuidanceHistory } from "./guidance-history";
import { useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { Download, Eye, Loader2 } from "lucide-react";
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
  autoGuidance,
  formDraftSelection,
  type WorkspaceFormDraft,
} from "@/forms/draft";
import type { FormInputContext } from "@/components/forms/form-inputs";
import { FormPreview } from "@/components/forms/form-preview";
import { scrollToFormSection } from "@/components/forms/form-navigation";

export function FormWorkspace({
  document,
  cloud,
  proposalDate,
  context,
  draft,
  setDraft,
  busy,
  setBusy,
}: {
  document: HighTexDocument;
  cloud: boolean;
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
  const included = new Set(selection.map(item => item.code));
  const hasCard = included.has("B2");
  const showCard = hasCard || current === "B2";
  const history = useGuidanceHistory(document.id, draft.stage, proposalDate,
    cloud && showCard && autoGuidance(draft));
  const blocked = history.enabled && !history.cards;
  const previewForm = (code: FormCode) => {
    setActiveCode(code);
    if (jumpRef.current?.offsetWidth) {
      scrollToFormSection(jumpRef.current.closest(".forms-reader"));
      jumpRef.current.focus({ preventScroll: true });
    }
  };
  const input = useMemo<FormPrintInput>(
    () => ({
      documentId: document.id,
      guidance: hasCard ? history.cards : undefined,
      stage: draft.stage,
      data,
      selection,
    }),
    [document.id, draft.stage, data, selection, hasCard, history.cards],
  );
  const preview = useMemo<FormPrintInput>(
    () => ({ ...input, guidance: current === "B2" ? history.cards : undefined, selection: [{ code: current }] }),
    [input, current, history.cards],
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
      !invalid.length && !(blocked && hasCard),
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
          <div>
            <h2 className="text-sm font-semibold">{t("forms.package")}</h2>
            <p aria-live="polite" className="mt-0.5 text-xs text-muted-foreground">
              {t("forms.chosen", { count: selection.length, total: forms.length })} · {t("forms.zip_count", { count: sheets.length })}
            </p>
          </div>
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
            ) : blocked && hasCard ? (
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
          aria-label={t("forms.choose_forms")}
          className="min-w-0 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-1 border-t pt-2">
            <h3 className="text-xs font-semibold">{t("forms.choose_forms")}</h3>
            <Button
              type="button"
              variant="link"
              size="xs"
              data-select-all
              onClick={() => choose(selection.length === forms.length ? [] : defaultSelection(draft.stage))}
            >
              {t(selection.length === forms.length ? "forms.clear_selection" : "forms.select_all")}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">{t("forms.zip_hint")}</p>
          {(["B", "TA"] as const).map(prefix => {
            const group = forms.filter(form => form.code.startsWith(prefix));
            const count = group.filter(form => included.has(form.code)).length;
            const title = t(prefix === "B" ? "forms.administration_group" : "forms.examination");
            return (
              <div key={prefix} className="forms-group overflow-hidden rounded-xl border">
                <label className="flex cursor-pointer items-center gap-3 bg-muted px-3 py-2.5 text-xs font-semibold">
                  <Checkbox
                    data-form-group={prefix}
                    aria-label={title}
                    checked={count === 0 ? false : count === group.length ? true : "indeterminate"}
                    onCheckedChange={checked => choose(forms
                      .filter(form => form.code.startsWith(prefix) ? checked === true : included.has(form.code))
                      .map(({ code }) => ({ code })))}
                  />
                  <span className="flex-1">{title}</span>
                  <span className="font-normal text-muted-foreground tabular-nums">{count} / {group.length}</span>
                </label>
                {group.map(({ code, title }) => {
                  const active = current === code;
                  const label = formLabel(code);
                  return (
                    <div key={code} data-previewing={active} className="forms-choice border-t">
                      <div className="flex items-center gap-3 px-3">
                        <Checkbox
                          checked={included.has(code)}
                          data-include-form={code}
                          aria-label={t("forms.include", { name: label + " " + title })}
                          onCheckedChange={checked => choose(checked
                            ? [...selection, { code }]
                            : selection.filter(item => item.code !== code))}
                        />
                        <button
                          type="button"
                          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 py-2 text-left text-xs leading-snug focus-visible:outline-ring"
                          aria-pressed={active}
                          aria-label={t("forms.view", { name: label + " " + title })}
                          data-view-form={code}
                          onClick={() => previewForm(code)}
                        >
                          <span className="forms-code">{label}</span>
                          <span className="min-w-0 flex-1">{title}</span>
                          <Eye className="size-3.5 shrink-0" aria-hidden />
                        </button>
                      </div>
                      {code === "B2" && showCard && cloud && (
                        <GuidanceHistory history={history} toggle={value => {
                          setActiveCode("B2");
                          setDraft(state => ({
                            ...state,
                            values: { ...state.values, [`${state.stage}.autoGuidance`]: value ? "yes" : "no" },
                          }));
                        }} />
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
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
