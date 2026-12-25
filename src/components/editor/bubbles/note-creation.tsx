import { useAppLanguage } from "@/hooks/use-app-language";
import { useState } from "react";
import { Input } from "../../ui/input";
import { Button } from "../../ui/button";
import { t } from "@/utils/lang";
import { uniqId } from "@/utils/uniq-id";

export const NoteCreation: React.FC<BubbleMenuProps> = ({
  editor,
  onDone,
}) => {
  useAppLanguage();
  const [value, setValue] = useState("");

  const createNote = () => {
    editor
      .chain()
      .focus()
      .toggleMark("note", {
        id: uniqId(),
        note: value,
      })
      .run();
    setValue("");
    onDone?.();
  };
  return (
    <div className="flex w-full min-w-0 items-center gap-1.5">
      <Input
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            void createNote();
          }
        }}
        placeholder={t("editor.inline.note_placeholder")}
        className="h-7 min-w-0 flex-1 border-0 bg-muted/50 px-2 placeholder:text text-xs shadow-none focus-visible:ring-1"
        autoFocus
      />

      <Button
        type="button"
        onClick={createNote}
        disabled={!value.trim()}
        className="h-7 shrink-0 px-2 text-xs"
      >
        {t("editor.inline.create")}
      </Button>
    </div>
  );
};
