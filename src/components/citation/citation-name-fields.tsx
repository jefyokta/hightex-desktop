import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { CitationAuthor } from "@/utils/citation-authors";
import { t } from "@/utils/lang";

export function CitationNameFields({
  names,
  disabled,
  onChange,
  role = "author",
}: {
  names: CitationAuthor[];
  disabled: boolean;
  onChange(names: CitationAuthor[]): void;
  role?: "author" | "editor";
}) {
  const update = (index: number, author: CitationAuthor) =>
    onChange(
      names.map((value, position) => (position === index ? author : value)),
    );
  return (
    <div className="space-y-2">
      {names.map((author, index) => (
        <div
          key={index}
          className="flex items-start gap-2 rounded-lg border p-2"
        >
          <div className="min-w-0 flex-1">
            {typeof author === "string" ? (
              <Input
                aria-label={`${t("editor.expandable.citation.full_name")} ${index + 1}`}
                placeholder={t("editor.expandable.citation.full_name")}
                disabled={disabled}
                value={author}
                onChange={(event) => update(index, event.target.value)}
              />
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Input
                  aria-label={`${t("editor.expandable.citation.first_name")} ${index + 1}`}
                  placeholder={t("editor.expandable.citation.first_name")}
                  disabled={disabled}
                  value={author.firstName}
                  onChange={(event) =>
                    update(index, { ...author, firstName: event.target.value })
                  }
                />
                <Input
                  aria-label={`${t("editor.expandable.citation.last_name")} ${index + 1}`}
                  placeholder={t("editor.expandable.citation.last_name")}
                  disabled={disabled}
                  value={author.lastName}
                  onChange={(event) =>
                    update(index, { ...author, lastName: event.target.value })
                  }
                />
              </div>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={disabled}
            aria-label={`${t(role === "editor" ? "citation.viewer.remove_editor" : "editor.expandable.citation.remove_author")} ${index + 1}`}
            onClick={() =>
              onChange(names.filter((_, position) => position !== index))
            }
          >
            <X className="size-4" />
          </Button>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={() => onChange([...names, { firstName: "", lastName: "" }])}
        >
          <Plus className="size-4" />
          {t(
            role === "editor"
              ? "citation.viewer.add_editor"
              : "editor.expandable.citation.add_person",
          )}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={() => onChange([...names, ""])}
        >
          <Plus className="size-4" />
          {t("editor.expandable.citation.add_name")}
        </Button>
      </div>
    </div>
  );
}
