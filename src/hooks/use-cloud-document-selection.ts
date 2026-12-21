import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { cloudDocumentLabels } from "@/cloud/document-labels";
import { useAppLanguage } from "./use-app-language";

export function useCloudDocumentLabels(documents: HighTexDocument[], categories: Category[]) {
  const language = useAppLanguage();
  return useMemo(
    () => cloudDocumentLabels(documents, categories, language),
    [documents, categories, language],
  );
}

/** Keep the user's choice across cloud and review, even before it is linked. */
export function useCloudDocumentSelection() {
  const { key, search, state } = useLocation();
  const stateId: unknown = state?.localDocumentId;
  const requested = new URLSearchParams(search).get("localDocumentId") ||
    (typeof stateId === "string" ? stateId : "");
  const [selectedId, setSelectedId] = useState(requested);
  // An editor can navigate to the already-mounted page, including the same URL.
  useEffect(() => {
    if (requested) setSelectedId(requested);
  }, [key, requested]);

  const selectDefault = useCallback((
    documents: HighTexDocument[],
    bindings: Record<string, CloudBinding | null>,
    serverId?: string,
  ) => {
    setSelectedId((previous) => {
      if (previous) return previous;
      const linked = documents.find(
        (doc) => serverId && bindings[doc.id]?.serverDocumentId === serverId,
      );
      return linked?.id ?? documents[0]?.id ?? "";
    });
  }, []);
  return { selectedId, setSelectedId, selectDefault };
}
