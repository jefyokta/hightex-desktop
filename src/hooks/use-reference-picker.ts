import { editorReferences } from "@/workspaces/editor/references";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { t, type LocaleKey } from "@/utils/lang";
import { useAppLanguage } from "./use-app-language";
import { useReferenceCatalog } from "./use-reference-catalog";
import { useZoteroSearch } from "./use-zotero-search";

export interface ReferenceSearchResult {
  source: "local" | "zotero";
  key: string;
  title: string;
  description: string;
  added: boolean;
}

interface ReferencePickerOptions {
  query: string;
  zotero?: ConfigShape["zotero"];
  selectedKeys?: readonly string[];
  onChoose(key: string): void;
}

/** The caret popup, dialog and popover share citation selection rules. */
export function useReferencePicker({
  query,
  zotero,
  selectedKeys,
  onChoose,
}: ReferencePickerOptions) {
  const language = useAppLanguage();
  const { repository, search, status, retry } = useReferenceCatalog();
  const remote = useZoteroSearch(query, zotero);
  const [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const request = useRef<object>();

  useEffect(() => {
    const token = {};
    request.current = token;
    return () => {
      if (request.current === token) request.current = undefined;
    };
  }, [query, selectedKeys, zotero?.enabled, zotero?.host, zotero?.port]);

  const results = useMemo<ReferenceSearchResult[]>(
    () => [
      ...search(query)
        .slice(0, 30)
        .map((citation) => ({
          source: "local" as const,
          key: citation.getId(),
          added: selectedKeys?.includes(citation.getId()) ?? false,
          title: citation.getTitle() ?? "",
          description: `${t("citation.local_source")} · ${citation.toCite()}`,
        })),
      ...remote.items.map((item) => ({
        source: "zotero" as const,
        key: item.key,
        added: false,
        title: item.title || item.key,
        description: `Zotero · ${item.date ?? ""}`,
      })),
    ],
    [search, query, remote.items, language, selectedKeys],
  );

  useEffect(() => setSelected(0), [query, selectedKeys]);
  const available = results.flatMap((result, index) => result.added ? [] : [index]);
  const cursor = Math.min(selected, available.length - 1);
  const active = available[cursor] ?? -1;

  const choose = async (result: ReferenceSearchResult) => {
    if (pending.current || result.added) return;
    if (result.source === "local") {
      onChoose(result.key);
      return;
    }
    if (!zotero) return;

    pending.current = true;
    setBusy(true);
    const token = request.current;
    try {
      const bib = await editorReferences.zotero().exportBibtex(
        zotero.host,
        zotero.port,
        result.key,
      );
      if (request.current !== token) return;

      const imported = await repository.importBibtex(bib);
      if (request.current !== token) return;
      if (imported.errors.length) {
        toast.error(imported.errors.join(" "));
        return;
      }
      const record = imported.records[0];
      if (!record) return;
      // Import can match an existing citation under a different local key.
      if (selectedKeys?.includes(record.key)) {
        toast.info(t("editor.inline.citation_already_added"));
        return;
      }
      onChoose(record.key);
    } catch (error) {
      if (request.current !== token) return;
      toast.error(t("citation.zotero.connection_failed"), {
        description: error instanceof Error ? error.message : String(error),
      });
    } finally {
      pending.current = false;
      if (request.current) setBusy(false);
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.isComposing) return false;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!available.length) return false;
      const direction = event.key === "ArrowDown" ? 1 : available.length - 1;
      setSelected((cursor + direction) % available.length);
      return true;
    }
    if (event.key === "Enter" && results.length) {
      if (active !== -1) void choose(results[active]);
      return true;
    }
    return false;
  };

  const loading = status === "loading" || remote.loading;
  let statusMessage: LocaleKey | undefined;
  if (status === "error") statusMessage = "citation.load_failed";
  else if (remote.unavailable)
    statusMessage = "citation.zotero.search_unavailable";
  else if (loading) statusMessage = "citation.zotero.loading";

  return {
    results,
    active,
    busy,
    loading,
    statusMessage,
    canRetry: status === "error",
    retry,
    choose,
    onKeyDown,
  };
}
