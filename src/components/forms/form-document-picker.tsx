import { ListFilter } from "@/components/dashboard/list-filter";
import { parseItalic } from "@/utils/parse-italic";
import { t } from "@/utils/lang";

export function FormDocumentPicker({
  id,
  documents,
  value,
  onChange,
  disabled,
  internship = false,
}: {
  id: string;
  documents: HighTexDocument[];
  value: string;
  onChange(value: string): void;
  disabled?: boolean;
  internship?: boolean;
}) {
  const label = t(internship ? "forms.intern_document" : "forms.document");
  const empty = internship
    ? t("forms.manual_intern")
    : t(documents.length ? "forms.choose_document" : "forms.document_empty");
  return (
    <div className="min-w-0 space-y-2">
      <label htmlFor={id} className="block text-xs font-medium">{label}</label>
      <ListFilter
        id={id}
        label={label}
        value={value}
        disabled={disabled || (!internship && !documents.length)}
        onChange={onChange}
        options={[
          { value: "", label: empty },
          ...documents.map(doc => ({
            value: doc.id,
            label: parseItalic(doc.title).map(part => part.text).join("") || t("common.untitled_document"),
          })),
        ]}
      />
    </div>
  );
}
