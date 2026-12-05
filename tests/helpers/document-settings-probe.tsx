import { useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { useDocumentSettings } from "@/hooks/use-document-settings";

/** Expose the real settings owner without replacing the mounted editing surface. */
export function mountDocumentSettingsProbe(
  id: string,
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
  root.render(<Probe />);
  return () => {
    root.unmount();
    host.remove();
  };
}
