import { t, type SupportedLanguage } from "@/utils/lang";
import { parseItalic } from "@/utils/parse-italic";

/** Keep the same document identity visible from selection through confirmation. */
export function cloudDocumentLabels(
  documents: readonly HighTexDocument[],
  categories: readonly Pick<Category, "id" | "name">[],
  language: SupportedLanguage,
) {
  const names = new Map(categories.map(category => [String(category.id), category.name]));
  const dates = new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" });
  const details = new Map<string, string>();
  const titles = new Map<string, string[]>();
  const matches = new Map<string, string[]>();
  const titleOf = (doc: HighTexDocument) => doc.title || t("common.untitled_document");
  for (const doc of documents) {
    const title = parseItalic(titleOf(doc)).map(part => part.text).join("").trim().toLocaleLowerCase(language);
    const category = names.get(String(doc.category)) || t("dashboard.unavailable_category");
    const date = doc.updatedAt && new Date(doc.updatedAt);
    const updated = date && Number.isFinite(date.getTime())
      ? t("dashboard.updated", { date: dates.format(date) })
      : t("workspace.no_activity");
    const detail = category + " · " + updated;
    details.set(doc.id, detail);
    const sameTitle = titles.get(title) ?? [];
    sameTitle.push(doc.id);
    titles.set(title, sameTitle);
    const signature = JSON.stringify([title, detail]);
    const sameLabel = matches.get(signature) ?? [];
    sameLabel.push(doc.id);
    matches.set(signature, sameLabel);
  }

  // Copies saved in the same minute need stable numbers when the list is reordered.
  for (const ids of matches.values()) {
    if (ids.length < 2) continue;
    ids.sort().forEach((id, index) => details.set(id, details.get(id) + " · #" + (index + 1)));
  }
  const ambiguous = new Set([...titles.values()].filter(ids => ids.length > 1).flat());
  const label = (doc: HighTexDocument) => ambiguous.has(doc.id)
    ? titleOf(doc) + " · " + details.get(doc.id)
    : titleOf(doc);
  return { details, label };
}
