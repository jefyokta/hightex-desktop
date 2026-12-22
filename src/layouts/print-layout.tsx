import { useLocation, useParams } from "react-router-dom";
import { HxcLivePreview } from "@/document-export/hxc-live-preview";
import { DocumentDraftPreview } from "@/document-export/document-draft-preview";

export const PrintLayout = () => {
  const { id, waterMark } = useParams();
  const query = new URLSearchParams(useLocation().search);
  const request = query.get("printRequest");
  if (!id || !request) return null;
  if (query.has("hxcLive"))
    return <HxcLivePreview id={id} token={request} watermark={Boolean(waterMark)} />;
  return (
    <DocumentDraftPreview
      id={id}
      request={request}
      watermarked={Boolean(waterMark)}
      categoryFormat={query.has("hxcPreview")}
    />
  );
};
