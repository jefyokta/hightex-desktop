import type { Editor } from "@tiptap/core";
import { useLayoutEffect } from "react";
import {
  DocumentPDFProvider,
  useDocumentPDFRequest,
} from "@/context/document-pdf-context";
import { useChapterStore } from "./use-chapter";
import { PDFRequestStatus } from "@/components/editor/pdf-request-status";
import {
  createContext,
  type Dispatch,
  type PropsWithChildren,
  type SetStateAction,
  useContext,
  useState,
} from "react";

export const EditorContext = createContext<{
  editor: Editor | null;
  setEditor: Dispatch<SetStateAction<Editor | null>>;
}>({ editor: null, setEditor: () => {} });

export const EditorProvider: React.FC<PropsWithChildren> = ({ children }) => {
  const [editor, setEditor] = useState<Editor | null>(null);
  const { chapter } = useChapterStore();
  const pdfSource = chapter?.frozen ? chapter.document : editor;

  return (
    <EditorContext.Provider value={{ editor, setEditor }}>
      <DocumentPDFProvider source={pdfSource}>
        <DocumentPDFSession editor={editor} />
        {children}
      </DocumentPDFProvider>
    </EditorContext.Provider>
  );
};

/** Own the editing lock independently of modal pointer/focus protection. */
function DocumentPDFSession({ editor }: { editor: Editor | null }) {
  const request = useDocumentPDFRequest();
  useLayoutEffect(() => {
    if (!editor || editor.isDestroyed || !request?.busy) return;
    const editable = editor.isEditable;
    editor.setEditable(false, false);
    return () => {
      if (!editor.isDestroyed) editor.setEditable(editable, false);
    };
  }, [editor, request?.busy]);
  return request ? (
    <PDFRequestStatus request={request} editor={editor ?? undefined} />
  ) : null;
}

export const useCurrentEditor = () => useContext(EditorContext);
