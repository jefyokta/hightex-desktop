import { useState } from "react";
import { KeywordInput } from "@/components/keyword-input";
import { useDocumentKeywords, type KeywordLanguage } from "@/hooks/use-document-keywords";
import { useAppLanguage } from "@/hooks/use-app-language";
import { withKeyword } from "@/utils/keywords";
import { t } from "@/utils/lang";
import { FieldPopover } from "./field-popover";
import "@/css/abstract-keywords.css";

export function KeywordEditor({
  documentId, language, anchor, onClose,
}: {
  documentId: string;
  language: KeywordLanguage;
  anchor: HTMLElement;
  onClose(): void;
}) {
  useAppLanguage();
  const source = useDocumentKeywords(documentId, language);
  const [draft, setDraft] = useState<string[]>();
  const [input, setInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const title = t(language === "english" ? "dashboard.keywords_en" : "dashboard.keywords_id");
  const values = draft ?? source.keywords;
  const save = async () => {
    if (saving || !values) return;
    setSaving(true);
    setError("");
    try {
      await source.save(withKeyword(values, input));
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };
  return (
    <FieldPopover
      keywords
      title={title}
      anchor={anchor}
      saving={saving}
      disabled={!values}
      error={error || source.error}
      onSave={save}
      onClose={onClose}
    >
      {values ? (
        <KeywordInput
          autoFocus
          label={title}
          language={language}
          values={values}
          input={input}
          setInput={setInput}
          onChange={setDraft}
          disabled={saving}
        />
      ) : (
        <p role="status" className="text-xs text-muted-foreground">{t("common.loading")}</p>
      )}
    </FieldPopover>
  );
}
