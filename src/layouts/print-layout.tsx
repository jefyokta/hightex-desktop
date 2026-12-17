import { Outlet, useLocation, useParams } from "react-router-dom";
import { useCallback, useEffect, useMemo } from "react";
import { PrintableProvider, usePrintable } from "@/hooks/use-printable";
import { CliDocumentsSlave } from "@/slaves/cli-documents";
import { PrintStyles } from "@/components/submission/print-styles";
import { reportPrintError } from "@/utils/print-request";
import { CategoryDraftPreview } from "@/document-export/category-draft-preview";
import { categoryLegacyCitationRenderer } from "@/utils/citation";

export const PrintLayout = () => {
  const { id, chapterId, waterMark } = useParams();
  const query = new URLSearchParams(useLocation().search);
  const request = query.get("printRequest");
  const onError = useCallback(
    (error: unknown) => {
      const documentId = id ?? chapterId?.split(".")[0];
      if (documentId) reportPrintError(documentId, error);
    },
    [id, chapterId],
  );

  if (id && request && query.has("hxcPreview"))
    return (
      <CategoryDraftPreview
        id={id}
        request={request}
        watermarked={Boolean(waterMark)}
      />
    );
  return (
    <PrintableProvider refreshAcademic>
      <CliDocumentsSlave />
      <PrintRoute onError={onError} />
    </PrintableProvider>
  );
};

function PrintRoute({ onError }: { onError(error: unknown): void }) {
  const { document: owner, profile, pageMode, inFrame, ready } = usePrintable();
  const portableAssets = new URLSearchParams(useLocation().search).has("portableAssets");
  const category = useMemo(() => {
    if (!ready || !owner?.categoryFormat || !profile || pageMode !== "full") return;
    return owner.categoryFormat.templates(
      { document: owner.getDocument(), profile, print: { inFrame } },
      document,
      categoryLegacyCitationRenderer,
    );
  }, [owner, profile, pageMode, inFrame, ready]);
  useEffect(() => () => category?.dispose(), [category]);
  if (pageMode === "full" && !ready) return null;
  return (
    <PrintStyles category={category} portableAssets={portableAssets} onError={onError}>
      <Outlet context={category} />
    </PrintStyles>
  );
}
