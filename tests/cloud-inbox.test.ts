import { expect, test } from "bun:test";
import { InboxAction } from "../src/components/inbox/inbox-action";
import { InboxContract } from "../electron/clients/inbox-client";

const through = "8." + "e".repeat(64);
const item: InboxItem = {
  id: "8", title: null, kind: "revision.ready", read: false,
  target: { documentId: "alpha-doc", submissionId: "25" },
  createdAt: "2026-12-13T12:00:00Z",
};
const response = { accountId: "4", unreadCount: 1, items: [item], through, nextBefore: null, realtime: true };

test("only the active account and supported destinations enter the inbox", () => {
  expect(InboxContract.page(response, "4")).toEqual(response);
  expect(() => InboxContract.page(response, "5")).toThrow();
  for (const change of [
    { target: { ...item.target, documentId: "../settings" } },
    { target: null }, { kind: "link" }, { read: 1 }, { id: "12/3" },
  ]) {
    expect(() => InboxContract.page({ ...response, items: [{ ...item, ...change }] }, "4")).toThrow();
  }
});

test("an inbox cursor and filter cannot supply an arbitrary endpoint", () => {
  expect(InboxContract.query({ filter: "all", before: through })).toBe("notifications?filter=all&before=" + through);
  expect(() => InboxContract.query({ filter: "guidance", before: "?next=bad" })).toThrow();
  expect(() => InboxContract.query({ filter: "admin" as InboxFilter })).toThrow();
});

test("the offline projection drops unrecognized body and comment fields", () => {
  const extra = { ...item, body: "sensitive", comment: "sensitive" };
  expect(InboxContract.page({ ...response, items: [extra] }, "4").items).toEqual([item]);
});

test("notifications open the matching submission, review, revisions or announcement", () => {
  const base = "/dashboard/submissions/alpha-doc/25";
  const paths: Record<InboxKind, string | null> = {
    "submission.created": base,
    "submission.assigned": base,
    "submission.on_review": base + "?panel=review",
    "submission.reviewed": base + "?panel=review",
    "submission.comment": base + "?panel=review",
    "revision.created": base + "?panel=revisions",
    "revision.open": base + "?panel=revisions",
    "revision.reply": base + "?panel=revisions",
    "revision.ready": base + "?panel=revisions",
    "revision.resolved": base + "?panel=revisions",
    announcement: null,
    academic: null,
  };
  for (const kind of Object.keys(paths) as InboxKind[]) {
    const target = paths[kind] === null ? null : item.target;
    expect(InboxAction.path({ ...item, kind, target })).toBe(paths[kind]);
  }
});

test("academic notices have a dedicated filter and cannot target a document", () => {
  const academic = { ...item, kind: "academic", title: "Jadwal ujian", target: null };
  expect(InboxContract.query({ filter: "academic" })).toBe("notifications?filter=academic");
  expect(InboxContract.page({ ...response, items: [academic] }, "4").items).toEqual([academic]);
  for (const invalid of [{ ...academic, title: null }, { ...academic, target: item.target }]) {
    expect(() => InboxContract.page({ ...response, items: [invalid] }, "4")).toThrow();
  }
});
