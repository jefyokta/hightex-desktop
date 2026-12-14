import { ListFilter } from "@/components/dashboard/list-filter";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { Loader2, Plus, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { t } from "@/utils/lang";
import { ParsedItalic } from "@/utils/parse-italic";
import { ActionCanceled } from "@/exception/action-canceled";
import { ShouldNotified } from "@/exception/interfaces/should-notified";
import { CategoryPackageUnavailable } from "@/exception/category-package-error";

export type DocumentMetadata = Pick<
  HighTexDocument,
  "title" | "altTitle" | "category" | "keywords"
>;

export const DocumentDialog = ({
  document,
  categories,
  formats,
  onClose,
  onSave,
}: {
  document?: HighTexDocument;
  categories: CategoryFormatSummary[];
  formats?: CategoryFormatListItem[];
  onClose: () => void;
  onSave: (
    metadata: DocumentMetadata,
    original?: HighTexDocument,
  ) => Promise<void>;
}) => {
  const prefix = useId();
  const choices = formats?.map((item) => item.category) ?? categories;
  const [title, setTitle] = useState(document?.title ?? "");
  const [altTitle, setAltTitle] = useState(document?.altTitle ?? "");
  const [category, setCategory] = useState(
    String(document?.category ?? choices[0]?.id ?? ""),
  );
  const [keywordsId, setKeywordsId] = useState(
    document?.keywords?.indonesian ?? [],
  );
  const [keywordsEn, setKeywordsEn] = useState(
    document?.keywords?.english ?? [],
  );
  const [pendingId, setPendingId] = useState("");
  const [pendingEn, setPendingEn] = useState("");
  const categoryOptions = choices.map((item) => ({
    value: String(item.id),
    label: [...new Set([
      item.name,
      t(`common.${item.variant}`),
      item.academicScope?.studyProgram,
      item.academicScope?.institution,
    ])].filter(Boolean).join(" · "),
  }));
  if (!categoryOptions.some((item) => item.value === category)) {
    categoryOptions.unshift({
      value: category,
      label: t(category ? "dashboard.unavailable_category" : "dashboard.choose_category"),
    });
  }
  const previousDocument = useRef(document);
  useLayoutEffect(() => {
    const previous = previousDocument.current;
    previousDocument.current = document;
    if (!previous || !document || previous.id !== document.id) return;
    setTitle((value) => (value === previous.title ? document.title : value));
    setAltTitle((value) =>
      value === previous.altTitle ? document.altTitle : value,
    );
    setCategory((value) =>
      value === previous.category ? document.category : value,
    );
    setKeywordsId((value) =>
      JSON.stringify(value) === JSON.stringify(previous.keywords.indonesian)
        ? document.keywords.indonesian
        : value,
    );
    setKeywordsEn((value) =>
      JSON.stringify(value) === JSON.stringify(previous.keywords.english)
        ? document.keywords.english
        : value,
    );
  }, [document]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef(false);
  const [discardRequested, setDiscardRequested] = useState(false);
  const selectedFormat = formats?.find((item) => String(item.category.id) === category);
  const description = selectedFormat?.category.description;
  const version = category === document?.category && document.categoryFormat
    ? document.categoryFormat.resourceVersion
    : selectedFormat?.update?.resourceVersion ?? selectedFormat?.current?.identity.resourceVersion;
  const changed =
    Boolean(pendingId.trim() || pendingEn.trim()) ||
    JSON.stringify([title, altTitle, category, keywordsId, keywordsEn]) !==
    JSON.stringify([
      document?.title ?? "",
      document?.altTitle ?? "",
      String(document?.category ?? choices[0]?.id ?? ""),
      document?.keywords?.indonesian ?? [],
      document?.keywords?.english ?? [],
    ]);
  const requestClose = () => {
    if (saving.current) return;
    if (discardRequested) {
      setDiscardRequested(false);
      return;
    }
    if (changed) setDiscardRequested(true);
    else onClose();
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) requestClose();
      }}
    >
      <DialogContent
        data-document-dialog
        className="workspace workspace-dialog flex flex-col gap-0 overflow-hidden p-0 sm:max-w-xl"
        showCloseButton={!busy && !discardRequested}
        onPointerDownOutside={(event) => event.preventDefault()}
      >
        <DialogHeader className="shrink-0 gap-1 px-5 pt-5 pr-12 sm:pl-6">
          <DialogTitle className="text-lg leading-tight font-semibold tracking-tight">
            {t(document ? "dashboard.edit_document" : "dashboard.new_document")}
          </DialogTitle>
          <DialogDescription className="text-[13px] leading-relaxed">
            {t(
              document
                ? "dashboard.edit_description"
                : "dashboard.create_description",
            )}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            if (saving.current || discardRequested || !title.trim() || !category) return;
            saving.current = true;
            setBusy(true);
            setError("");
            try {
              await onSave(
                {
                  title: title.trim(),
                  altTitle: altTitle.trim(),
                  category,
                  keywords: {
                    indonesian: withKeyword(keywordsId, pendingId),
                    english: withKeyword(keywordsEn, pendingEn),
                  },
                },
                document,
              );
              onClose();
            } catch (error) {
              if (error instanceof ActionCanceled) return;
              setError(error instanceof CategoryPackageUnavailable || error instanceof ShouldNotified ? error.description : t("dashboard.save_failed"));
            } finally {
              saving.current = false;
              setBusy(false);
            }
          }}
          className="flex min-h-0 flex-col"
          aria-busy={busy}
          onChange={() => setError("")}
        >
          <div className="has-scrollbar min-h-0 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
            <fieldset disabled={busy || discardRequested} className="min-w-0 space-y-5">
              <div className="space-y-2">
                <Label htmlFor={`${prefix}-title`}>
                  {t("dashboard.document_title")}
                </Label>
                <Textarea
                  id={`${prefix}-title`}
                  autoFocus
                  required
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder={t("dashboard.title_placeholder")}
                  className="min-h-16 max-h-40 resize-y text-sm leading-relaxed"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${prefix}-category`}>
                  {t("dashboard.category")}
                </Label>
                <ListFilter
                  id={`${prefix}-category`}
                  label={t("dashboard.category")}
                  disabled={busy || discardRequested || Boolean(document?.file) || !choices.length}
                  value={category}
                  onChange={(value) => {
                    setCategory(value);
                    setError("");
                  }}
                  options={categoryOptions}
                  describedBy={`${prefix}-format-details`}
                />
                <div id={`${prefix}-format-details`} className="space-y-1 text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
                  {version && <p className="font-medium">{t("dashboard.format_version", { version })}</p>}
                  {description && <p>{description}</p>}
                  {document?.file && <p>{t("category_page.change_file")}</p>}
                  {!choices.length && <p role="alert" className="text-destructive">{t("dashboard.no_categories")}</p>}
                </div>
              </div>
              {document && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor={`${prefix}-alt`}>
                      {t("dashboard.alt_title")}
                    </Label>
                    <Textarea
                      id={`${prefix}-alt`}
                      value={altTitle}
                      onChange={(event) => setAltTitle(event.target.value)}
                      className="min-h-14 max-h-40 resize-y text-sm leading-relaxed"
                    />
                  </div>
                  <div className="grid items-start gap-4 sm:grid-cols-2">
                    <KeywordInput
                      label={t("dashboard.keywords_id")}
                      input={pendingId}
                      setInput={setPendingId}
                      values={keywordsId}
                      italic
                      onChange={setKeywordsId}
                    />
                    <KeywordInput
                      label={t("dashboard.keywords_en")}
                      input={pendingEn}
                      setInput={setPendingEn}
                      values={keywordsEn}
                      onChange={setKeywordsEn}
                    />
                  </div>
                </>
              )}
            </fieldset>
          </div>
          <DialogFooter className="workspace-dialog-actions">
            {discardRequested ? (
              <>
                <p role="alert" className="w-full pb-1 text-sm font-medium text-[var(--workspace-warning)]">
                  {t("dashboard.discard_question")}
                </p>
                <Button
                  key="keep"
                  autoFocus
                  type="button"
                  variant="secondary"
                  onClick={() => setDiscardRequested(false)}
                >
                  {t("dashboard.keep_editing")}
                </Button>
                <Button type="button" variant="destructive" onClick={onClose}>
                  {t("dashboard.discard")}
                </Button>
              </>
            ) : (
              <>
                {error && (
                  <p role="alert" className="max-h-[16dvh] w-full overflow-auto text-sm text-destructive [overflow-wrap:anywhere]">
                    {error}
                  </p>
                )}
                <Button key="cancel" type="button" variant="secondary" disabled={busy} onClick={requestClose}>
                  {t("common.cancel")}
                </Button>
                <Button
                  type="submit"
                  className="workspace-primary"
                  disabled={busy || !title.trim() || !category || (!document && !choices.length)}
                >
                  {busy && <Loader2 className="size-4 motion-safe:animate-spin" />}
                  {t(busy ? "dashboard.saving" : document ? "dashboard.save_changes" : "dashboard.create_document")}
                </Button>
              </>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

function withKeyword(values: string[], input: string) {
  const keyword = input.trim();
  if (!keyword || values.includes(keyword) || values.length >= 5) return values;
  return [...values, keyword];
}

function KeywordInput({
  input,
  setInput,
  label,
  values,
  onChange,
  italic = false,
}: {
  input: string;
  setInput: (input: string) => void;
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  italic?: boolean;
}) {
  const id = useId();
  const add = () => {
    const next = withKeyword(values, input);
    if (next === values) return;
    onChange(next);
    setInput("");
  };
  return (
    <div className="min-w-0 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{values.length}/5</span>
      </div>
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {values.map((value) => (
            <span
              key={value}
              className="inline-flex max-w-full items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs"
            >
              <span className="truncate">
                {italic ? <ParsedItalic text={value} /> : value}
              </span>
              <button
                type="button"
                className="rounded p-0.5 hover:bg-background focus-visible:outline-2 focus-visible:outline-ring"
                aria-label={t("dashboard.remove_keyword", { keyword: value })}
                onClick={() =>
                  onChange(values.filter((item) => item !== value))
                }
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <Input
          id={id}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          disabled={values.length >= 5}
          onBlur={add}
          placeholder={t("dashboard.keyword_placeholder")}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              add();
            }
          }}
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          disabled={
            !input.trim() || values.length >= 5 || values.includes(input.trim())
          }
          onMouseDown={(event) => event.preventDefault()}
          onClick={add}
          aria-label={t("dashboard.add_keyword")}
        >
          <Plus />
        </Button>
      </div>
    </div>
  );
}
