import { EditorContext } from "@/hooks/use-editor";
import { ConfirmProvider } from "@/context/confrim-context";
import type { Editor } from "@tiptap/core";
import { useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { useDocumentSettings } from "@/hooks/use-document-settings";

/** Expose the real settings owner without replacing the mounted editing surface. */
export function mountDocumentSettingsProbe(
  id: string,
  activeEditor: () => Editor | null,
  changed: (settings: ReturnType<typeof useDocumentSettings>) => void,
) {
  function Probe() {
    const settings = useDocumentSettings(id);
    useLayoutEffect(() => {
      changed(settings);
    });
    return null;
  }
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  root.render(
    <EditorContext.Provider value={{ get editor() { return activeEditor(); }, setEditor: () => {} }}>
      <ConfirmProvider><Probe /></ConfirmProvider>
    </EditorContext.Provider>,
  );
  return () => {
    root.unmount();
    host.remove();
  };
}
