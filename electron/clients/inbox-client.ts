const kinds = new Set<InboxKind>([
  "submission.created", "submission.assigned", "submission.on_review",
  "submission.reviewed", "submission.comment", "revision.created",
  "revision.open", "revision.ready", "revision.resolved", "revision.reply",
  "announcement", "academic",
]);

export class InboxContract {
  static id(value: unknown): value is string {
    return typeof value === "string" && /^[1-9]\d{0,19}$/.test(value);
  }

  static cursor(value: unknown): value is string {
    return typeof value === "string" && /^\d{1,20}\.[a-f0-9]{64}$/.test(value);
  }

  static query(input: InboxQuery) {
    if (!input || !["all", "guidance", "academic", "hightex"].includes(input.filter) ||
      (input.before !== undefined && !this.cursor(input.before)))
      throw new Error("Invalid inbox query");
    const params = new URLSearchParams({ filter: input.filter });
    if (input.before) params.set("before", input.before);
    return "notifications?" + params;
  }

  static page(data: unknown, accountId: string): InboxPage {
    const page = data as InboxPage;
    if (!page || page.accountId !== accountId || !Array.isArray(page.items) ||
      page.items.length > 25 || !Number.isSafeInteger(page.unreadCount) ||
      page.unreadCount < 0 || typeof page.realtime !== "boolean" ||
      !this.cursor(page.through) || !(page.nextBefore === null || this.cursor(page.nextBefore)))
      throw new Error("Invalid inbox page");

    const items = page.items.map(({ id, kind, title, target, createdAt, read }) => {
      if (!this.id(id) || !kinds.has(kind) || typeof read !== "boolean" ||
        typeof createdAt !== "string" || !Number.isFinite(Date.parse(createdAt)))
        throw new Error("Invalid notification");
      if (kind === "announcement" || kind === "academic") {
        if (typeof title !== "string" || title.length > 480 || target !== null)
          throw new Error("Invalid notice");
      } else if (title !== null || !target || !this.id(target.submissionId) ||
        typeof target.documentId !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(target.documentId))
        throw new Error("Invalid notification target");
      return { id, kind, title, createdAt, read,
        target: target && {
          documentId: target.documentId, submissionId: target.submissionId,
        },
      };
    });
    return { accountId, items, unreadCount: page.unreadCount, nextBefore: page.nextBefore,
      through: page.through, realtime: page.realtime };
  }
}
