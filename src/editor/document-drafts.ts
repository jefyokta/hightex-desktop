import { preserveCloudAcademic } from "@/utils/cloud-academic";

interface DocumentDraft {
  document: HighTexDocument;
  original?: HighTexDocument;
  commit(): Promise<void>;
}

const mergeConfig = (
  current: unknown,
  original: unknown,
  draft: unknown,
): unknown => {
  if (JSON.stringify(original) === JSON.stringify(draft)) return current;
  const record = (value: unknown): value is Record<string, unknown> =>
    Boolean(
      value &&
      typeof value === "object" &&
      !(value instanceof Date) &&
      !Array.isArray(value),
    );
  if (!record(original) || !record(draft)) return draft;
  const next = { ...(record(current) ? current : {}) };
  for (const key of new Set([
    ...Object.keys(original),
    ...Object.keys(draft),
  ])) {
    if (JSON.stringify(original[key]) === JSON.stringify(draft[key])) continue;
    if (key in draft)
      next[key] = mergeConfig(next[key], original[key], draft[key]);
    else delete next[key];
  }
  return next;
};

/** Settings remain a draft until the user explicitly saves the panel or archive. */
export const documentDrafts = new Map<string, DocumentDraft>();

export function previewDocumentDraft(
  current: HighTexDocument,
  draft?: HighTexDocument,
  original?: HighTexDocument,
  options: { keywords?: boolean } = {},
): HighTexDocument {
  if (!draft || draft.id !== current.id) return current;
  return preserveCloudAcademic(current, {
    ...current,
    title:
      original && draft.title === original.title ? current.title : draft.title,
    altTitle:
      original && draft.altTitle === original.altTitle
        ? current.altTitle
        : draft.altTitle,
    category:
      original && draft.category === original.category
        ? current.category
        : draft.category,
    config: original
      ? (mergeConfig(
          current.config,
          original.config,
          draft.config,
        ) as HighTexConfig)
      : draft.config,
    // The sidebar does not own keywords. The main details dialog edits each language explicitly.
    keywords: options.keywords
      ? {
          indonesian:
            original &&
            JSON.stringify(draft.keywords.indonesian) ===
              JSON.stringify(original.keywords.indonesian)
              ? current.keywords.indonesian
              : draft.keywords.indonesian,
          english:
            original &&
            JSON.stringify(draft.keywords.english) ===
              JSON.stringify(original.keywords.english)
              ? current.keywords.english
              : draft.keywords.english,
        }
      : current.keywords,
    profile: current.profile,
    authorProfileMode: "workspace",
  });
}
