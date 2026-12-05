import { expect, test } from "bun:test";
import { previewDocumentDraft } from "../src/editor/document-drafts";
const current: HighTexDocument = {
  id: "doc",
  category: "1",
  title: "Saved title",
  altTitle: "",
  keywords: { indonesian: [], english: [] },
  config: {},
  profile: {
    name: "Writer",
    nim: "123",
    advisorName: "Advisor",
    advisorNip: "00001",
    cv: "Current CV",
    picture: new Blob(["current picture"]),
  },
};
test("previewing a settings draft includes metadata without accepting per-document profile overrides", () => {
  const draft: HighTexDocument = {
    ...current,
    title: "Draft title",
    profile: {
      ...current.profile!,
      cv: "Stale CV",
      picture: new Blob(["stale"]),
      committee: { chair: { name: "Chair", nip: "00002" } },
    },
  };
  const preview = previewDocumentDraft(current, draft);
  expect(preview.title).toBe("Draft title");
  expect(preview.profile).toBe(current.profile);
  expect(preview.profile?.cv).toBe("Current CV");
  expect(preview.profile?.picture).toBe(current.profile?.picture);
  expect(current.title).toBe("Saved title");
  expect(current.profile?.committee).toBeUndefined();
});
test("a draft for another document cannot enter the archive preview", () => {
  expect(
    previewDocumentDraft(current, {
      ...current,
      id: "other",
      title: "Wrong document",
    }),
  ).toBe(current);
  expect(previewDocumentDraft(current)).toBe(current);
});

test("settings drafts cannot overwrite keywords saved directly on the abstract", () => {
  const stored = {
    ...current,
    keywords: { indonesian: ["Terbaru"], english: ["Latest"] },
  };
  const preview = previewDocumentDraft(stored, {
    ...current,
    title: "Pending title",
  });
  expect(preview.title).toBe("Pending title");
  expect(preview.keywords).toEqual(stored.keywords);
});

test("settings rebase keeps external category/details and only reapplies locally edited fields", () => {
  const original = {
    ...current,
    config: {
      kaprodi: { name: "Old head", nip: "OLD" },
      intern: { onsite_at: "Saved company" },
    },
  };
  const local = {
    ...original,
    title: "Local title",
    config: {
      ...original.config,
      kaprodi: { ...original.config.kaprodi, name: "Local head" },
    },
  };
  const remote = {
    ...original,
    category: "2",
    altTitle: "External title",
    file: "/moved.hightex",
    config: {
      ...original.config,
      kaprodi: { name: "External head", nip: "NEW" },
    },
    keywords: { indonesian: ["Latest keyword"], english: [] },
  };
  const before = JSON.stringify([original, local, remote]);
  expect(previewDocumentDraft(remote, local, original)).toMatchObject({
    title: "Local title",
    altTitle: "External title",
    category: "2",
    file: "/moved.hightex",
    config: {
      kaprodi: { name: "Local head", nip: "NEW" },
      intern: { onsite_at: "Saved company" },
    },
    keywords: remote.keywords,
  });
  expect(JSON.stringify([original, local, remote])).toBe(before);
});

test("settings rebase preserves an explicit local category choice and independent date changes", () => {
  const original = {
    ...current,
    config: {
      statementDate: new Date("2026-01-01"),
      validityDate: new Date("2026-02-01"),
    },
  };
  const local = {
    ...original,
    category: "3",
    config: { ...original.config, statementDate: new Date("2026-03-01") },
  };
  const remote = {
    ...original,
    category: "2",
    config: { ...original.config, validityDate: new Date("2026-04-01") },
  };
  const merged = previewDocumentDraft(remote, local, original);
  expect(merged.category).toBe("3");
  expect(merged.config.statementDate).toEqual(local.config.statementDate);
  expect(merged.config.validityDate).toEqual(remote.config.validityDate);
});

test("main details drafts retain a category changed elsewhere and merge edited keyword languages", () => {
  const original = {
    ...current,
    keywords: { indonesian: ["Original"], english: ["Original English"] },
  };
  const local = {
    ...original,
    title: "Main window title",
    keywords: { ...original.keywords, indonesian: ["Edited keyword"] },
  };
  const remote = {
    ...original,
    category: "2",
    keywords: { ...original.keywords, english: ["External English"] },
  };
  expect(
    previewDocumentDraft(remote, local, original, { keywords: true }),
  ).toMatchObject({
    title: "Main window title",
    category: "2",
    keywords: { indonesian: ["Edited keyword"], english: ["External English"] },
  });
});
