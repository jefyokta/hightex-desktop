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
  details: ReadonlyMap<string, string>;
  selected?: HighTexDocument;
  placeholder: string;
  disabled: boolean;
  onChange(id: string): void;
}

export function CloudDocumentPicker({
  id,
  documents,
  details,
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
        className="w-full min-h-10 min-w-0 bg-card py-2 text-left whitespace-normal wrap-anywhere data-[size=default]:h-auto"
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent position="popper" className="w-(--radix-select-trigger-width)">
        {documents.map((doc) => (
          <SelectItem key={doc.id} value={doc.id} className="wrap-anywhere" textValue={doc.title || t("common.untitled_document")}>
            <span className="block min-w-0 text-left whitespace-normal">
              <ParsedItalic text={doc.title || t("common.untitled_document")} />
              <span className="mt-0.5 block text-xs text-muted-foreground">
                {details.get(doc.id)}
              </span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
