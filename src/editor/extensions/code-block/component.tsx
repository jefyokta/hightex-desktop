import type { ChapterControlProps } from "@/editor/chapter/content-node-view";
import "highlight.js/styles/github-dark.css";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { t } from "@/utils/lang";
import { useAppLanguage } from "@/hooks/use-app-language";
import { common } from "lowlight";

const LANGUAGES = Object.keys(common);

export const CodeBlockComponent: React.FC<ChapterControlProps> = ({
  node,
  updateAttributes,
}) => {
  useAppLanguage();
  const language = node.attrs.language || "plaintext";

  return (
    <div
      data-editor-ui
      contentEditable={false}
      style={{ position: "absolute", top: 4, right: 6, maxWidth: "calc(100% - 12px)", zIndex: 10 }}
    >
      <Select
        value={language}
        onValueChange={(val) => updateAttributes({ language: val })}
      >
        <SelectTrigger size="sm" aria-label={t("writing.codeLanguage")}
          className="w-max max-w-full min-w-24 border-none bg-white/10 px-2 py-0 text-xs leading-normal text-white font-sans! [&_[data-slot=select-value]]:min-w-0">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper" align="end" collisionPadding={8}>
          {LANGUAGES.map((lang) => (
            <SelectItem key={lang} value={lang} className="font-sans!">
              {lang}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
};
