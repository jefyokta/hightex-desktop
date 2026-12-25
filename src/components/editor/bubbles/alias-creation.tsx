import { useAppLanguage } from "@/hooks/use-app-language";
import { AliasStorage } from "@/editor/storage/aliases";
import { useState } from "react";
import { Input } from "../../ui/input";
import { Button } from "../../ui/button";
import { HighTexDB } from "@/editor/storage/hightex-db";
import { Document } from "@/editor/document";
import { t } from "@/utils/lang";

export const AliasCreation: React.FC<BubbleMenuProps> = ({
  editor,
  isSingleWord,
  text,
  onDone,
}) => {
  useAppLanguage();
  const [value, setValue] = useState("");

  const createAlias = async () => {
    const alias = value.trim();
    if (!isSingleWord) return;

    if (!alias) {
      return;
    }

    await HighTexDB.getInstance().setAlias(text, alias, Document.instance!.id);

    AliasStorage.instance.set(text, alias);
    editor.view.setProps({});
    setValue("");
    onDone?.();
    editor.commands.focus();
  };

  return (
    <div className="flex w-full min-w-0 items-center gap-1.5">
      <span className="max-w-24 truncate rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground">
        {text.trim()}
      </span>

      <span className="text-xs text-muted-foreground">→</span>

      <Input
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            void createAlias();
          }
        }}
        placeholder={t("editor.inline.alias_placeholder")}
        className="h-7 min-w-0 flex-1 border-0 bg-muted/50 px-2 placeholder:text text-xs shadow-none focus-visible:ring-1"
        autoFocus
      />

      <Button
        type="button"
        onClick={createAlias}
        disabled={!value.trim()}
        className="h-7 shrink-0 px-2 text-xs"
      >
        {t("editor.inline.create")}
      </Button>
    </div>
  );
};
