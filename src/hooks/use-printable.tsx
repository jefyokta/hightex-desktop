import { useIPC } from "@/hooks/use-ipc";
import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { getStrictContext } from "@/lib/get-strict-context";
import { Document } from "@/editor/document";
import {
  getWorkspaceAuthorProfile,
  resolveDocumentProfile,
} from "@/utils/document-profile";
import type { WorkspaceAuthorProfile } from "@/utils/author-profile";
import { refreshCloudAcademic } from "@/cloud/academic-data";
import { createDocumentPrintStore } from "@/compiler/print-store";
import { HighTexDB } from "@/editor/storage/hightex-db";
import { reportPrintError } from "@/utils/print-request";

type PrintablePageMode = "single" | "full" | null;

type PrintableContextType = {
  document: Document | null;
  profile: DocumentProfile | null;
  ready: boolean;
  pageMode: PrintablePageMode;
  inFrame: boolean;
};
const [PrintableContextProvider, usePrintable] =
  getStrictContext<PrintableContextType>("PrintableContext");

const getPrintableApi = () => {
  if (typeof window === "undefined") {
    return undefined;
  }

  return useIPC("hightex").hightex;
};

const waitForPrintableApi = async () => {
  const api = getPrintableApi();
  if (api) {
    return api;
  }

  return new Promise<Window["hightex"]>((resolve, reject) => {
    const interval = window.setInterval(() => {
      const nextApi = getPrintableApi();
      if (nextApi) {
        window.clearInterval(interval);
        window.clearTimeout(timeout);
        resolve(nextApi);
      }
    }, 100);

    const timeout = window.setTimeout(() => {
      window.clearInterval(interval);
      reject(new Error("Printable API is not available"));
    }, 5000);
  });
};

export const PrintableProvider = ({
  children,
  // Working preview opts in; snapshots always keep their recorded profile.
  refreshAcademic = false,
}: {
  children?: React.ReactNode;
  refreshAcademic?: boolean;
}) => {
  const { id, chapterId } = useParams();
  const [document, setDocument] = useState<Document | null>(null);
  const [profile, setProfile] = useState<DocumentProfile | null>(null);
  const [ready, setReady] = useState(false);

  const pageMode: PrintablePageMode = id ? "full" : chapterId ? "single" : null;
  const inFrame = typeof window !== "undefined" && window.parent !== window;
  const search = new URLSearchParams(window.location.search);
  const printRequest = search.get("printRequest");
  const freezeSource =
    refreshAcademic &&
    !inFrame &&
    Boolean(printRequest);

  useEffect(() => {
    let mounted = true;
    let printStore: HighTexDB | undefined;
    setDocument(null);
    setProfile(null);
    setReady(false);

    if (!id) {
      return;
    }

    const loadDocument = async () => {
      try {
        const api = await waitForPrintableApi();
        const academic = refreshAcademic
          ? await refreshCloudAcademic(id, api)
          : undefined;
        if (!mounted) return;

        let frozenProfile: WorkspaceAuthorProfile | undefined;
        if (freezeSource) {
          frozenProfile = await getWorkspaceAuthorProfile();
          const store = await createDocumentPrintStore(id, frozenProfile);
          if (!mounted) {
            await store.delete();
            return;
          }
          printStore = store;
          // This print window must never fall back to the mutable draft store.
          HighTexDB.getInstance = () => store;
        }
        // Cloud-locked academic data is authoritative; a local draft keeps the
        // workspace identity when its bridge is available.
        let workspaceProfile: WorkspaceAuthorProfile | undefined;
        if (refreshAcademic && !freezeSource && !academic?.locked)
          workspaceProfile = await getWorkspaceAuthorProfile().catch(
            () => undefined,
          );

        if (refreshAcademic && !freezeSource && (academic?.locked || !workspaceProfile))
          HighTexDB.getInstance().bindDocumentIdentity();

        const nextDocument = new Document(id);
        await nextDocument.warm({
          activate: false,
          workspaceIdentity: Boolean(workspaceProfile),
        });

        if (!mounted) {
          return;
        }

        nextDocument.activate();
        setDocument(nextDocument);
        setProfile(
          resolveDocumentProfile(
            nextDocument.getDocument(),
            freezeSource ? frozenProfile : workspaceProfile,
          ),
        );
        setReady(true);
      } catch (error) {
        if (!mounted) return;
        console.error("PrintableProvider failed to warm document:", error);
        reportPrintError(id, error);
      }
    };

    loadDocument();

    return () => {
      mounted = false;
      if (printStore) void printStore.delete();
    };
  }, [id, refreshAcademic, freezeSource]);

  const value = useMemo(
    () => ({ document, profile, ready, pageMode, inFrame }),
    [document, profile, ready, pageMode, inFrame],
  );

  return (
    <PrintableContextProvider value={value}>
      {children}
    </PrintableContextProvider>
  );
};

export { usePrintable, PrintableContextProvider };
