import { ParsedItalic } from "@/utils/parse-italic";
import { t } from "@/utils/lang";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface Props {
  id: string;
  documents: HighTexDocument[];
  selected?: HighTexDocument;
  placeholder: string;
  disabled: boolean;
  onChange(id: string): void;
}

export function CloudDocumentPicker({
  id,
  documents,
  selected,
  placeholder,
  disabled,
  onChange,
}: Props) {
  return (
    <Select
      value={selected?.id ?? ""}
      onValueChange={onChange}
      disabled={disabled || !documents.length}
    >
      <SelectTrigger
        id={id}
        className="w-full min-w-0 bg-card text-left whitespace-normal wrap-anywhere data-[size=default]:h-auto"
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent position="popper" className="w-(--radix-select-trigger-width)">
        {documents.map((doc) => (
          <SelectItem key={doc.id} value={doc.id} className="wrap-anywhere">
            <ParsedItalic text={doc.title || t("common.untitled_document")} />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
