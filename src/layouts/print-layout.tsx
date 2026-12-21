import { useLocation, useParams } from "react-router-dom";
import { DocumentDraftPreview } from "@/document-export/document-draft-preview";

export const PrintLayout = () => {
  const { id, waterMark } = useParams();
  const query = new URLSearchParams(useLocation().search);
  const request = query.get("printRequest");
  if (!id || !request) return null;
  return (
    <DocumentDraftPreview
      id={id}
      request={request}
      watermarked={Boolean(waterMark)}
      categoryFormat={query.has("hxcPreview")}
    />
  );
};
