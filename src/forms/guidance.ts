import type { FormStage } from "./model";

export interface CardRow {
  number: number;
  date: string;
  chapters: string;
  summary: string;
}
export interface CardHistory {
  recipient: "advisor1" | "advisor2" | "unknown";
  recipientId: string;
  name: string;
  rows: CardRow[];
}
export interface CardPeriod {
  from: string;
  to: string;
}

const calendar = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Jakarta" });
function reviewTime(value: string | null) {
  if (!value) return NaN;
  // Laravel sends raw reviewed_at values in UTC without a time zone suffix.
  return Date.parse(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(value)
    ? value.replace(" ", "T") + "Z" : value);
}

/** Each card keeps the advisor's ID and role at review time, even after reassignment. */
export function cardHistory(items: SubmissionSummary[], stage: FormStage, proposalDate: string, period?: CardPeriod) {
  const groups = new Map<string, CardHistory>();
  let needsPeriod = false;
  let unavailable = 0;
  const completed = new Map(items.filter(item => item.status === "reviewed").map(item => [item.id, item]));
  for (const item of [...completed.values()].sort((a,b) =>
    reviewTime(a.reviewedAt) - reviewTime(b.reviewedAt) || a.id.localeCompare(b.id, "en", { numeric: true }))) {
    const time = reviewTime(item.reviewedAt);
    const date = Number.isFinite(time) ? calendar.format(time) : "";
    const card = item.guidanceCard;
    if (!date) {
      unavailable++;
      continue;
    }
    if (period) {
      if (date < period.from || date > period.to) continue;
    } else if (stage === "proposal") {
      if (card?.stage === "defense") continue;
      if (!card?.stage) {
        if (!proposalDate) needsPeriod = true;
        else if (date > proposalDate) continue;
      }
    }
    const recipient = !item.recipientId ? "unknown"
      : item.recipientRoles.secondary_advisor ? "advisor2"
      : item.recipientRoles.primary_advisor ? "advisor1" : "unknown";
    const recipientId = item.recipientId ?? "legacy";
    const key = recipient + "/" + recipientId;
    const group: CardHistory = groups.get(key) ?? {
      recipient, recipientId, name: item.recipientId ? item.recipientName ?? "" : "", rows: [],
    };
    group.rows.push({
      number: group.rows.length + 1, date,
      chapters: card?.chapters ?? "", summary: card?.summary ?? "",
    });
    groups.set(key, group);
  }
  return { groups: [...groups.values()], needsPeriod, unavailable };
}

export function validCards(cards: unknown): cards is CardHistory[] {
  return Array.isArray(cards) && cards.every(card =>
    card && ["advisor1","advisor2","unknown"].includes(card.recipient) &&
    typeof card.name === "string" && typeof card.recipientId === "string" &&
    (/^\d+$/.test(card.recipientId) || (card.recipient === "unknown" && card.recipientId === "legacy")) &&
    Array.isArray(card.rows) && card.rows.every((row: CardRow, index: number) =>
      row && row.number === index + 1 && /^\d{4}-\d\d-\d\d$/.test(row.date) &&
      typeof row.chapters === "string" && [...row.chapters].length <= 100 &&
      typeof row.summary === "string" && [...row.summary].length <= 1000));
}
