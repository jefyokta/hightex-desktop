import { Minus, Plus } from "lucide-react";
import { useAppLanguage } from "@/hooks/use-app-language";
import { isMac } from "@/utils/is-mac";
import { t } from "@/utils/lang";
import { ToolbarButton } from "./toolbar-button";

export const ZoomUI = ({
  zoom,
  visible,
  onZoomIn,
  onZoomOut,
  onReset,
}: {
  zoom: number;
  visible: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
}) => {
  useAppLanguage();
  return (
    <div
      className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-10 transition-[opacity,translate] duration-150 motion-reduce:transition-none ${
        visible
          ? "opacity-100 translate-y-0"
          : "opacity-0 translate-y-3 pointer-events-none"
      }`}
    >
      <div data-zoom-controls aria-hidden={!visible} className="flex items-center gap-1 writing-context rounded-lg p-1">
        <ToolbarButton tabIndex={visible ? 0 : -1} icon={Minus} title={t("editor.inline.zoom_out")} onClick={onZoomOut} />
        <button
          type="button"
          tabIndex={visible ? 0 : -1}
          aria-label={t("editor.inline.zoom_reset")}
          aria-keyshortcuts="Control+0 Meta+0"
          title={`${t("editor.inline.zoom_reset")} (${isMac ? "⌘" : "Ctrl+"}0)`}
          className="h-8 w-12 rounded-md text-center text-xs tabular-nums hover:bg-(--tool-hover) focus-visible:outline-2 focus-visible:outline-ring"
          onMouseDown={(event) => event.preventDefault()}
          onClick={onReset}
        >
          {Math.round(zoom * 100)}%
        </button>
        <ToolbarButton tabIndex={visible ? 0 : -1} icon={Plus} title={t("editor.inline.zoom_in")} onClick={onZoomIn} />
      </div>
    </div>
  );
};
