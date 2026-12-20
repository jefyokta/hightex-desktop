export type RevisionStatus = "open" | "in_progress" | "ready" | "resolved";
export type RevisionAction = RevisionStatus | "reply";
export interface RevisionPoint {
  path: number[];
  offset: number;
}
export interface RevisionAnchor {
  range?: { start: RevisionPoint; end: RevisionPoint };
  snapshotSha256: string;
  chapterId: string;
  path: number[];
  nodeId?: string;
  quote: string;
}
export interface RevisionEvent {
  id: string;
  requestId: string;
  authorId: string;
  author: string | null;
  action: RevisionAction | "created";
  message: string | null;
  createdAt: string | null;
}
export interface GuidanceRevision {
  id: string;
  submissionId: string;
  reviewerId: string;
  instruction: string;
  anchor: RevisionAnchor;
  status: RevisionStatus;
  version: number;
  createdAt: string | null;
  events: RevisionEvent[];
}
export interface GuidanceTarget {
  sessionId: string;
  documentId: string;
  submissionId: string;
}
export interface GuidanceList {
  session: ReviewSession;
  documentId: string;
  submissionId: string;
  recipientId: string | null;
  canManage: boolean;
  canCreate?: boolean;
  supportsRange?: boolean;
  canProgress: boolean;
  items: GuidanceRevision[];
}
export interface CreateRevision extends GuidanceTarget {
  id: string;
  instruction: string;
  anchor: RevisionAnchor;
}
export interface UpdateRevision extends GuidanceTarget {
  revisionId: string;
  requestId: string;
  version: number;
  action: RevisionAction;
  message?: string;
}
export interface GuidanceAPI {
  list(input: GuidanceTarget): Promise<SubmissionResult<GuidanceList>>;
  create(input: CreateRevision): Promise<SubmissionResult<GuidanceList>>;
  update(input: UpdateRevision): Promise<SubmissionResult<GuidanceList>>;
}

export function validRevisionRange(value: unknown): value is NonNullable<RevisionAnchor["range"]> {
  const point = (p: Partial<RevisionPoint> | undefined) =>
    Array.isArray(p?.path) && p.path.length >= 2 && p.path.length <= 64 &&
    p.path.every(n => Number.isSafeInteger(n) && n >= 0) &&
    Number.isSafeInteger(p.offset) && Number(p.offset) >= 0;
  const range = value as RevisionAnchor["range"];
  return point(range?.start) && point(range?.end);
}

export function sameRevisionRange(a: RevisionAnchor["range"], b: RevisionAnchor["range"]) {
  return (["start","end"] as const).every(k => a?.[k].offset === b?.[k].offset &&
    JSON.stringify(a?.[k].path) === JSON.stringify(b?.[k].path));
}
