import { useCallback, useEffect, useMemo, useState } from "react";
import type { CiteUtils } from "bibtex.js";
import { Storage } from "@/editor/storage";
import {
  citationSearchFields,
  createCitationSearch,
} from "@/utils/citation-search";

/** Keep every reference surface in sync with imports, author edits and deletions. */
export function useReferenceCatalog() {
  const repository = Storage.instance.references;
  const [citations, setCitations] = useState<CiteUtils[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [revision, setRevision] = useState(0);
  const retry = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    setStatus("loading");
    return repository.watchCatalog({
      next(citations) {
        setCitations(citations);
        setStatus("ready");
      },
      error() {
        setStatus("error");
      },
    });
  }, [repository, revision]);

  const search = useMemo(
    () => createCitationSearch(citations, citationSearchFields),
    [citations],
  );
  return { repository, citations, search, status, retry };
}
