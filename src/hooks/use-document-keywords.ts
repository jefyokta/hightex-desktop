import { useDocumentSettings } from "@/hooks/use-document-settings";

export type KeywordLanguage = keyof Keywords;

/** Keyword edits made in the document are saved directly to its local record. */
export function useDocumentKeywords(documentId: string, language: KeywordLanguage) {
  const settings = useDocumentSettings();
  const document = settings.document?.id === documentId ? settings.document : undefined;
  const keywords = document?.keywords[language];
  const save = async (values: string[]) => {
    if (!document) throw Error("Document is unavailable");
    await settings.saveSource(`document.keywords.${language}`, values);
  };
  return { keywords, error: "", save };
}
