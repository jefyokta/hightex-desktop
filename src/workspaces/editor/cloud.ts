import { readDocumentVersions } from "@/cloud/document-versions";
import { useIPC } from "@/hooks/use-ipc";
import { readLocalSubmissionHistory } from "@/review/local-submission-history";

export const editorCloud = {
  versions: (id: string) => readDocumentVersions(id, useIPC("hightex").hightex),
  history: (id: string) => readLocalSubmissionHistory(id, useIPC("hightex").hightex),
  submissions(): Pick<Window["hightex"]["submission"], "file" | "context"> {
    return useIPC("hightex").hightex.submission;
  },
};
