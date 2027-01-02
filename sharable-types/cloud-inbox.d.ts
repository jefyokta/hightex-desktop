type InboxFilter = "all" | "guidance" | "academic" | "hightex";
type InboxKind =
  | "submission.created" | "submission.assigned" | "submission.on_review"
  | "submission.reviewed" | "submission.comment" | "revision.created"
  | "revision.open" | "revision.ready" | "revision.resolved" | "revision.reply"
  | "announcement" | "academic";

interface InboxItem {
  id: string;
  kind: InboxKind;
  title: string | null;
  target: { documentId: string; submissionId: string } | null;
  createdAt: string;
  read: boolean;
}

interface InboxPage {
  accountId: string;
  items: InboxItem[];
  unreadCount: number;
  through: string;
  nextBefore: string | null;
  realtime: boolean;
}

interface InboxQuery {
  filter: InboxFilter;
  before?: string;
  cached?: boolean;
}

interface InboxAPI {
  page(query: InboxQuery): Promise<InboxPage | null>;
  read(id: string): Promise<{ title: string | null; body: string | null }>;
  readAll(through: string): Promise<void>;
  onChange(listener: () => void): () => void;
}
