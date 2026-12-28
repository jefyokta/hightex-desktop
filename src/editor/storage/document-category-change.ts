import { editorCatalog } from "@/workspaces/editor/catalog";
import { editorWindows } from "@/workspaces/editor/windows";
import { ActionCanceled } from "@/exception/action-canceled";
import { ShouldNotified } from "@/exception/interfaces/should-notified";
import { confirm } from "@/utils/confirm";
import { t } from "@/utils/lang";
import { previewDocumentDraft } from "../document-drafts";
import { editorNotifications } from "@/editor/notifications";
import { CategoryChapterPlan } from "./category-chapter-plan";
import { DocumentCategoryFormat } from "./document-category-format";
import type { HighTexDB } from "./hightex-db";

export class DocumentCategoryChange {
  constructor(private readonly db: HighTexDB, private readonly ask = confirm) {}

  private async structure(document: Pick<HighTexDocument, "category" | "categoryFormat">) {
    const format = await DocumentCategoryFormat.read(document);
    const category = format?.category ?? await editorCatalog.find(document.category);
    if (!category) throw new ShouldNotified(t("dashboard.unavailable_category"));
    const chapters = category.chapters.map(({ chapter }) => String(chapter));
    const sections = format?.navigation.map(({ id }) => id) ?? [
      ...chapters, "foreword", "abstract", "abstract-en", "attachment", "cv", "abbrevation",
      ...(category.variant === "intern" ? [] : ["presentation"]),
    ];
    const titles = new Map(category.chapters.map(({ chapter, title }) => [String(chapter), title]));
    for (const section of format?.navigation ?? []) titles.set(section.id, section.title);
    return { category, chapters, sections, titles };
  }

  async apply(original: HighTexDocument, selection: CategoryFormatListItem, metadata?: HighTexDocument) {
    const { id } = original;
    const category = String(selection.category.id);
    if (original.category === category) return;
    const checkWindow = async () => {
      if (metadata && original.file) throw new ShouldNotified(t("category_page.change_file"));
      if (metadata && await editorWindows.isOpenIfAvailable(id))
        throw new ShouldNotified(t("category_page.change_in_editor"));
    };
    await checkWindow();
    const categoryFormat = await DocumentCategoryFormat.prepare(
      { category, categoryFormat: selection.current?.identity }, () => [],
    );
    const source = await this.structure(original);
    const target = await this.structure({ category, categoryFormat });
    const plan = async () => {
      const keys = await this.db.chapters.where("id").startsWith(id + ".").primaryKeys();
      const rows = await this.db.chapters.bulkGet(keys.filter((key) => !key.slice(id.length + 1).includes(".")));
      return new CategoryChapterPlan(id, rows.filter((row) => row !== undefined),
        source.chapters, target.chapters, target.sections);
    };
    const proposed = await plan();
    const names = (rows: HighTexChapter[], titles: Map<string, string>) =>
      rows.map((row) => {
        const key = row.id.slice(id.length + 1);
        return titles.has(key) ? key + " · " + titles.get(key) : key;
      }).join(", ");
    const details = [t("category_page.change_description", { name: target.category.name })];
    if (proposed.added.length)
      details.push(t("category_page.change_add", { chapters: names(proposed.added, target.titles) }));
    if (proposed.removed.length)
      details.push(t("category_page.change_remove", { chapters: names(proposed.removed, source.titles) }));
    if (!await this.ask({
      title: t("category_page.change_title"),
      desc: details.join("\n\n"),
      destructive: proposed.removed.length > 0,
      confirmText: t(proposed.removed.length ? "category_page.change_delete" : "category_page.change_apply"),
      cancelText: t("common.cancel"),
    })) throw new ActionCanceled();

    await checkWindow();
    const { db } = this;
    const document = await db.transaction("rw", db.documents, db.chapters, db.chapterGraphs, async () => {
      const current = await db.documents.get(id);
      const verified = await plan();
      if (current?.category !== original.category || current.file !== original.file ||
          current.categoryFormat?.digest !== original.categoryFormat?.digest ||
          JSON.stringify(verified) !== JSON.stringify(proposed))
        throw new ShouldNotified(t("category_page.change_retry"));

      await db.chapters.bulkDelete(verified.obsolete);
      await db.chapterGraphs.bulkDelete(verified.obsolete);
      await db.chapters.bulkAdd([...verified.added, ...verified.moved]);
      const merged = previewDocumentDraft(current, metadata, original, { keywords: true });
      const config = { ...merged.config };
      if (target.category.variant === "intern") config.intern ??= {};
      const next = { ...merged, category, categoryFormat, config, updatedAt: new Date() };
      await db.documents.put(next);
      return next;
    });
    editorNotifications.dispatch("document:updated", { document });
    editorNotifications.dispatch("document:category-switched", { document });
  }
}
