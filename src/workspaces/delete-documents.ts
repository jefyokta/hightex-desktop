import { t } from "@/utils/lang";
import { Storage } from "@/editor/storage";
import { editorNotifications } from "@/editor/notifications";
import { confirm } from "@/utils/confirm";
import { progressiveToast } from "@/utils/progressive-toast";
import { ShouldNotified } from "@/exception/interfaces/should-notified";

export async function deleteDocuments(...documentIds: string[]) {
  const documents = Storage.instance.documents;
  const targets = await documents.deletionTargets(documentIds);
  const total = targets.length;
  if (!total) return [];
  const version = total === 1 && targets[0].doc.parentId ? targets[0].doc : undefined;
  const versions = targets.reduce((count, target) => count + target.ids.length - 1, 0);
  const titles = targets.map(({ doc, ids }) => {
    const title = doc.title || t("common.untitled_document");
    return ids.length > 1
      ? t("dashboard.delete_with_versions", { title, count: ids.length - 1 })
      : "“" + title + "”";
  });
  const confirmed = await confirm({
    title: version
      ? t("dashboard.delete_version_title", { name: version.branchName || version.title })
      : total === 1
        ? t("dashboard.delete_title")
        : t("dashboard.delete_many_title", { count: total }),
    desc: version
      ? t("dashboard.delete_version_description")
      : [t("dashboard.delete_many_description"), ...titles].join("\n"),
    destructive: true,
    confirmText: t(version ? "dashboard.delete_version" : "dashboard.delete"),
  });
  if (!confirmed) return [];
  const pt = progressiveToast({
    initialStatus: t("dashboard.deleting"),
    initialProgress: 0,
  });
  const deleted: string[] = [];

  try {
    for (let i = 0; i < total; i++) {
      const { doc, ids } = targets[i];
      await documents.remove(doc.id, ids);

      pt.update(
        t("dashboard.deleting_progress", { current: i + 1, total }),
        Math.round(((i + 1) / total) * 100),
      );
      deleted.push(...ids);
    }

    pt.success({
      title: version
        ? t("dashboard.version_deleted")
        : versions
          ? t("dashboard.deleted_with_versions", { count: total, versions })
          : t("dashboard.delete_done", { count: total }),
    });
  } catch (e) {
    pt.error({
      title: t("dashboard.delete_failed"),
      error: e instanceof ShouldNotified ? e.description : e,
    });
  } finally {
    if (deleted.length) editorNotifications.dispatch("documents:deleted", { documentIds: deleted });
  }
  return deleted;
}
