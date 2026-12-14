import type { PropsWithChildren } from "react";
import { MacosEditorHead } from "@/components/navbar";

export function EditorChrome({ children }: PropsWithChildren) {
  return (
    <div
      data-editor-shell
      className="relative flex h-screen min-h-0 flex-col overflow-hidden"
    >
      <MacosEditorHead />
      {/* Keep sidebar and toolbar stacking below portaled dialogs. */}
      <div data-editor-workspace className="relative isolate min-h-0 flex-1 overflow-hidden">
        {children}
      </div>
    </div>
  );
}
