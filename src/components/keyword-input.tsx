import { useId, useRef } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { hasKeyword, keywordLimit, withKeyword } from "@/utils/keywords";
import { ParsedItalic } from "@/utils/parse-italic";
import { t } from "@/utils/lang";

export function KeywordInput({
  language, label, values, input, setInput, onChange, disabled, autoFocus,
}: {
  language: keyof Keywords;
  label: string;
  values: string[];
  input: string;
  setInput(input: string): void;
  onChange(values: string[]): void;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  const id = useId();
  const container = useRef<HTMLDivElement>(null);
  const focus = () => container.current?.querySelector("input")?.focus();
  const full = values.length >= keywordLimit;
  const duplicate = Boolean(input.trim()) && hasKeyword(values, input);
  const add = () => {
    const next = withKeyword(values, input);
    if (next === values) return;
    onChange(next);
    setInput("");
    focus();
  };

  return (
    <div ref={container} className="min-w-0 space-y-2" data-keyword-input={language}>
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground" aria-live="polite">
          {values.length}/{keywordLimit}
        </span>
      </div>
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {values.map((value, index) => (
            <span key={`${index}:${value}`} className="inline-flex max-w-full items-center gap-1 rounded-md border bg-muted/50 py-1 pl-2 pr-1 text-xs">
              <span className="truncate" title={value}>
                {language === "english" ? <em>{value}</em> : <ParsedItalic text={value} />}
              </span>
              <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                disabled={disabled}
                aria-label={t("dashboard.remove_keyword", { keyword: value })}
                onClick={() => {
                  onChange(values.filter((_, position) => position !== index));
                  requestAnimationFrame(focus);
                }}
              >
                <X />
              </Button>
            </span>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <Input
          id={id}
          autoFocus={autoFocus}
          value={input}
          disabled={disabled || full}
          aria-invalid={duplicate}
          aria-describedby={id + "-hint"}
          placeholder={t("dashboard.keyword_placeholder")}
          onChange={event => setInput(event.target.value)}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Enter" || event.key === ",") {
              event.preventDefault();
              event.stopPropagation();
              add();
            }
          }}
        />
        <Button
          type="button"
          size="icon"
          variant="outline"
          disabled={disabled || full || !input.trim() || duplicate}
          onMouseDown={event => event.preventDefault()}
          onClick={add}
          aria-label={t("dashboard.add_keyword")}
        >
          <Plus />
        </Button>
      </div>
      <p id={id + "-hint"} role="status" className={duplicate ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
        {t(duplicate ? "editor.keywords.duplicate" : "editor.keywords.hint")}
      </p>
    </div>
  );
}
