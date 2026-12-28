import "fake-indexeddb/auto";
import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import Dexie from "dexie";
import { indexedDB, IDBKeyRange } from "fake-indexeddb";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import {
  CloudAcademicClient,
  parseCloudAcademic,
} from "../electron/clients/cloud-academic-client";
import { HighTexDB } from "../src/editor/storage/hightex-db";
import { Exporter } from "../src/utils/htx/exporter";
import {
  refreshCloudAcademic,
  exportCloudArtifact,
} from "../src/cloud/academic-data";
import { readSnapshot } from "../src/review/snapshot-reader";
import { prepareCloudDraft } from "../src/cloud/draft-transfer";

const context: CloudSession = {
  sessionId: "session-a",
  serverUrl: "http://demo/api/",
  accountId: "12",
};
const me = () => ({
  message: {
    id: 12,
    name: "Student Server, S.Kom.",
    identity_number: "STUDENT12",
    roles: [{ name: "advisor" }, { name: "student" }],
    advisors: [
      {
        name: "Advisor Two, M.Kom.",
        identity_number: "NIP2",
        advisor_role: "secondary",
      },
      {
        name: "Advisor One, M.Kom.",
        identity_number: "NIP1",
        advisor_role: "primary",
      },
    ],
    thesis_data: {
      student_id: 12,
      session_chair: { name: "Chair" },
      first_examiner: { name: "Examiner One" },
      second_examiner: { name: "Examiner Two" },
    },
  },
});
const university = {
  data: {
    lead_program_study: { name: "Program Head", nip: "HEAD" },
    dean: { name: "Dean", nip: "DEAN" },
  },
};
const academic = (): CloudAcademicData => {
  const data = parseCloudAcademic(me(), university);
  return {
    session: context,
    serverDocumentId: "server-doc",
    author: data.author,
    committee: data.committee,
  };
};
const document = (id = "local-doc"): HighTexDocument => ({
  id,
  title: "Local title",
  altTitle: "Local English title",
  category: "1",
  keywords: { indonesian: ["local"], english: [] },
  profile: {
    name: "Manual author",
    nim: "MANUAL",
    advisorName: "Manual advisor",
    advisorNip: "MANUAL",
    secondAdvisor: { name: "Stale advisor", nip: "STALE" },
    cv: "<p>Local CV</p>",
    committee: {
      chair: { name: "Manual chair", nip: "" },
      examiner1: { name: "Manual examiner", nip: "" },
      examiner2: { name: "Manual examiner two", nip: "" },
    },
    picture: new Blob([new Uint8Array([1, 2])], { type: "image/webp" }),
  },
  config: {
    kaprodi: { name: "Manual head", nip: "OLD" },
    dekan: { name: "Manual dean", nip: "OLD" },
    validityDate: new Date("2026-10-21T00:00:00Z"),
  },
});
Dexie.dependencies.indexedDB = indexedDB;
Dexie.dependencies.IDBKeyRange = IDBKeyRange;
const db = new HighTexDB(`CloudAcademic-${crypto.randomUUID()}`);
const getInstance = HighTexDB.getInstance;
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
let loads = 0;
const fakeWindow = () =>
  Object.assign(new EventTarget(), {
    config: { get: () => ({ language: "en" }) },
    profile: {
      get: async () => ({
        ...academic().author,
        cv: "<p>Local CV</p>",
        isCloud: true,
      }),
      picture: async () => new Uint8Array([1, 2]),
    },
    hightex: {
      categories: async () => [{ id: 1, variant: "thesis", chapters: [] }],
      cloud: {
        context: async () => context,
        binding: async (_session: string, id: string) =>
          id === "local-doc" ? { serverDocumentId: "server-doc" } : null,
        academic: {
          locked: async (id: string) => id === "local-doc",
          load: async () => {
            loads++;
            return academic();
          },
        },
      },
    },
  });
beforeAll(async () => {
  HighTexDB.getInstance = () => db;
  await db.open();
});
beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()));
  loads = 0;
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: fakeWindow(),
  });
  await db.documents.put(document());
  await db.chapters.put({
    id: "local-doc.1",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text: "Local saved chapter" }],
      },
    ],
  });
});
afterAll(async () => {
  HighTexDB.getInstance = getInstance;
  await db.delete();
  if (originalWindow)
    Object.defineProperty(globalThis, "window", originalWindow);
  else Reflect.deleteProperty(globalThis, "window");
});

test("active mentorship roles and thesis assignments map by role, with server-formatted names", () => {
  expect(academic()).toMatchObject({
    author: {
      name: "Student Server, S.Kom.",
      nim: "STUDENT12",
      advisorName: "Advisor One, M.Kom.",
      advisorNip: "NIP1",
      secondAdvisor: { name: "Advisor Two, M.Kom.", nip: "NIP2" },
      committee: {
        chair: { name: "Chair", nip: "" },
        examiner1: { name: "Examiner One", nip: "" },
        examiner2: { name: "Examiner Two", nip: "" },
      },
    },
    committee: {
      kaprodi: { name: "Program Head", nip: "HEAD" },
      dekan: { name: "Dean", nip: "DEAN" },
    },
  });
});

test("cloud committee retains directory IDs and NIPs in profiles and validates them on push", async () => {
  const server = me();
  Object.assign(server.message.thesis_data.session_chair, {
    id: 17,
    identity_number: "000017",
  });
  Object.assign(server.message.thesis_data.first_examiner, {
    id: "23",
    nip: "000023",
  });
  const parsed = parseCloudAcademic(server, university);
  for (const key of ["leader", "member_1", "member_2"])
    expect(parsed.committee).not.toHaveProperty(key);
  expect(parsed.author.committee).toMatchObject({
    chair: { id: "17", name: "Chair", nip: "000017" },
    examiner1: { id: "23", name: "Examiner One", nip: "000023" },
  });
  const data = {
    ...academic(),
    author: parsed.author,
    committee: parsed.committee,
  };
  const client = new CloudAcademicClient({
    context: () => context,
    request: async (path) => ({
      ok: true,
      status: 200,
      data:
        path === "/me"
          ? server
          : path === "/university-data"
            ? university
            : { document: { id: "server-doc", author: 12 } },
    }),
  });
  const valid = await new Exporter("local-doc").exportForPush(data);
  const input = { ...valid, sessionId: context.sessionId };
  await client.verify(input, "server-doc");
  const entries = unzipSync(valid.file);
  const profile = JSON.parse(strFromU8(entries["files/profile.json"]));
  profile.committee.chair.nip = "TAMPERED";
  entries["files/profile.json"] = strToU8(JSON.stringify(profile));
  await expect(
    client.verify({ ...input, file: zipSync(entries) }, "server-doc"),
  ).rejects.toMatchObject({ code: "academic_changed" });
  delete profile.committee;
  entries["files/profile.json"] = strToU8(JSON.stringify(profile));
  // Simulate an old archive; newly exported archives have no committee config.
  const config = JSON.parse(strFromU8(entries["files/config.json"]));
  entries["files/config.json"] = strToU8(
    JSON.stringify({
      ...config,
      leader: "Chair",
      member_1: "Examiner One",
      member_2: "Examiner Two",
    }),
  );
  await client.verify({ ...input, file: zipSync(entries) }, "server-doc");
});

test("legacy cloud cache is normalized into profile and cannot reintroduce committee config on save or export", async () => {
  const old = academic();
  delete old.author.committee;
  Object.assign(old.committee, {
    leader: "Legacy Chair",
    member_1: "Legacy Examiner",
    member_2: "",
  });
  await db.cacheCloudAcademic("local-doc", old);
  const saved = await db.updateDocument((await db.documents.get("local-doc"))!);
  expect(saved.profile?.committee).toEqual({
    chair: { name: "Legacy Chair", nip: "" },
    examiner1: { name: "Legacy Examiner", nip: "" },
  });
  expect(saved.cloudAcademic?.author.committee).toEqual(
    saved.profile?.committee,
  );
  const entries = unzipSync(
    (await new Exporter("local-doc").exportForPush()).file,
  );
  const config = JSON.parse(strFromU8(entries["files/config.json"]));
  const profile = JSON.parse(strFromU8(entries["files/profile.json"]));
  // The current workspace projection supersedes this older document cache.
  expect(profile.committee).toEqual(academic().author.committee);
  for (const key of ["leader", "member_1", "member_2"]) {
    expect(saved.config).not.toHaveProperty(key);
    expect(saved.cloudAcademic?.committee).not.toHaveProperty(key);
    expect(config).not.toHaveProperty(key);
  }
});

test("missing assignments clear old manual values instead of guessing advisors/examiners", async () => {
  const raw = me();
  raw.message.advisors = [];
  raw.message.thesis_data = null as unknown as typeof raw.message.thesis_data;
  const parsed = parseCloudAcademic(raw, university);
  await db.cacheCloudAcademic("local-doc", {
    ...academic(),
    author: parsed.author,
    committee: parsed.committee,
  });
  const doc = await db.documents.get("local-doc");
  expect(doc?.profile).toMatchObject({
    name: "Student Server, S.Kom.",
    advisorName: "",
    advisorNip: "",
  });
  expect(doc?.profile?.secondAdvisor).toBeUndefined();
  expect(doc?.profile?.committee).toEqual({
    chair: { name: "", nip: "" },
    examiner1: { name: "", nip: "" },
    examiner2: { name: "", nip: "" },
  });
  expect(doc?.config).not.toHaveProperty("leader");
});

test("ambiguous roles, mismatched thesis student and malformed university data fail", () => {
  const raw = me();
  raw.message.advisors[0].advisor_role = "primary";
  expect(() => parseCloudAcademic(raw, university)).toThrow("academic_invalid");
  const foreign = me();
  foreign.message.thesis_data.student_id = 99;
  expect(() => parseCloudAcademic(foreign, university)).toThrow(
    "academic_invalid",
  );
  expect(() => parseCloudAcademic(me(), { data: {} })).toThrow(
    "academic_invalid",
  );
});

test("loader binds /me and owned server document to the current session", async () => {
  const paths: string[] = [];
  const accepted: unknown[] = [];
  const client = new CloudAcademicClient({
    context: () => context,
    accept: (user) => {
      accepted.push(user);
    },
    request: async (path) => {
      paths.push(path);
      return {
        ok: true,
        status: 200,
        data:
          path === "/me"
            ? me()
            : path === "/university-data"
              ? university
              : { document: { id: "server-doc", author: 12 } },
      };
    },
  });
  expect(
    await client.load({
      sessionId: context.sessionId,
      serverDocumentId: "server-doc",
    }),
  ).toEqual(academic());
  expect(paths.sort()).toEqual(["/document", "/me", "/university-data"]);
  expect(accepted).toEqual([me().message]);
  await expect(
    client.load({ sessionId: "old-session", serverDocumentId: "server-doc" }),
  ).rejects.toMatchObject({ code: "session_changed" });
  await expect(
    client.load({
      sessionId: context.sessionId,
      serverDocumentId: "another-doc",
    }),
  ).rejects.toMatchObject({ code: "cloud_changed" });
  expect(accepted).toHaveLength(1); // Scope failures cannot update the workspace cache.
  // A web document can exist before its first desktop cloud commit.
  expect(
    (
      await client.load({
        sessionId: context.sessionId,
        serverDocumentId: null,
      })
    ).serverDocumentId,
  ).toBe("server-doc");
});

test("late account switch or foreign document cannot supply another author's data", async () => {
  let session = context;
  const accepted: unknown[] = [];
  const client = new CloudAcademicClient({
    context: () => session,
    accept: (user) => {
      accepted.push(user);
    },
    request: async (path) => {
      if (path === "/me")
        session = { ...context, sessionId: "new-session", accountId: "99" };
      return {
        ok: true,
        status: 200,
        data:
          path === "/me"
            ? me()
            : path === "/university-data"
              ? university
              : { document: { id: "server-doc", author: 12 } },
      };
    },
  });
  await expect(
    client.load({
      sessionId: context.sessionId,
      serverDocumentId: "server-doc",
    }),
  ).rejects.toMatchObject({ code: "session_changed" });
  expect(accepted).toEqual([]);
  const foreign = new CloudAcademicClient({
    context: () => context,
    request: async (path) => ({
      ok: true,
      status: 200,
      data:
        path === "/me"
          ? me()
          : path === "/university-data"
            ? university
            : { document: { id: "server-doc", author: 99 } },
    }),
  });
  await expect(
    foreign.load({
      sessionId: context.sessionId,
      serverDocumentId: "server-doc",
    }),
  ).rejects.toMatchObject({ code: "cloud_changed" });
});

test("cloud assignments and stored CV/photo survive stale settings and attempted profile overrides", async () => {
  const stale = (await db.documents.get("local-doc"))!;
  await db.cacheCloudAcademic("local-doc", academic());
  const editedDate = new Date("2026-11-01T00:00:00Z");
  const result = await db.updateDocument({
    ...stale,
    title: "Edited title",
    config: { ...stale.config, validityDate: editedDate },
  });
  expect(result.title).toBe("Edited title");
  expect(result.config.validityDate).toEqual(editedDate);
  expect(result.profile?.name).toBe(academic().author.name);
  expect(result.profile?.committee?.chair?.name).toBe("Chair");
  expect(result.config).not.toHaveProperty("leader");
  const picture = new Blob([new Uint8Array([3, 4])], { type: "image/webp" });
  const profile = await db.updateDocument({
    ...result,
    profile: {
      ...result.profile!,
      name: "Attempted edit",
      advisorName: "Wrong advisor",
      cv: "<p>Edited CV</p>",
      picture,
    },
  });
  expect(profile.profile).toMatchObject({
    name: academic().author.name,
    advisorName: academic().author.advisorName,
    cv: result.profile!.cv,
  });
  expect(await profile.profile?.picture?.arrayBuffer()).toEqual(
    await result.profile?.picture?.arrayBuffer(),
  );
});

test("local document metadata remains editable without author overrides and cloud cache rejects a different owner or server", async () => {
  await db.documents.put(document("local-only"));
  const original = (await db.documents.get("local-only"))!;
  const local = await db.updateDocument({
    ...original,
    title: "Edited title",
    profile: { ...original.profile!, name: "Attempted author" },
  });
  expect(local.title).toBe("Edited title");
  expect(local.profile?.name).toBe(original.profile!.name);
  await db.cacheCloudAcademic("local-doc", academic());
  for (const session of [
    { ...context, accountId: "99" },
    { ...context, serverUrl: "http://other/api/" },
  ])
    await expect(
      db.cacheCloudAcademic("local-doc", { ...academic(), session }),
    ).rejects.toMatchObject({ code: "academic_scope" });
  expect((await db.documents.get("local-doc"))?.profile?.name).toBe(
    academic().author.name,
  );
});

test("a Cloud file preserves all four dates and an explicitly cleared defense on download", async () => {
  const dates = {
    consentDate: new Date(2026, 11, 1),
    statementDate: new Date(2026, 11, 20),
    validityDate: new Date(2026, 11, 21),
  };
  for (const defenseDate of [new Date(2026, 11, 17), null]) {
    const config = { ...dates, defenseDate };
    await db.documents.update("local-doc", { config });
    const exported = await new Exporter("local-doc").exportForPush(academic());
    const imported = await prepareCloudDraft(exported.file, "copy", [
      { id: 1, name: "TA", variant: "thesis", chapters: [] },
    ]);
    expect(imported.state.document.config).toMatchObject(config);
  }
});

test("cloud export normalizes frozen bytes without changing an unbound local draft; local policy stays out of archives", async () => {
  const exported = await new Exporter("local-doc").exportForPush(academic());
  expect((await db.documents.get("local-doc"))?.profile?.name).toBe(
    "Manual author",
  );
  const snapshot = await readSnapshot(exported.file, {
    kind: "local",
    filename: "cloud.hightex",
  });
  expect(snapshot.document.profile?.name).toBe(academic().author.name);
  expect(snapshot.document.profile?.cv).toBe("<p>Local CV</p>");
  expect(snapshot.document.profile?.committee?.chair?.name).toBe("Chair");
  await db.cacheCloudAcademic("local-doc", academic());
  const archive = await new Exporter("local-doc").exportForPush();
  const entries = unzipSync(archive.file);
  expect(
    Object.values(entries).some((bytes) =>
      strFromU8(bytes).includes("cloudAcademic"),
    ),
  ).toBe(false);
});

test("push validation rejects manual changes and assignment changes, but permits local CV and dates", async () => {
  let server = me();
  const client = new CloudAcademicClient({
    context: () => context,
    request: async (path) => ({
      ok: true,
      status: 200,
      data:
        path === "/me"
          ? server
          : path === "/university-data"
            ? university
            : { document: { id: "server-doc", author: 12 } },
    }),
  });
  const valid = await new Exporter("local-doc").exportForPush(academic());
  const input: CloudPushInput = {
    ...valid,
    sessionId: context.sessionId,
    message: "",
    expectedServerDocumentId: "server-doc",
    expectedCloudSha256: null,
    replace: false,
  };
  await client.verify(input, "server-doc");
  const manual = await new Exporter("local-doc").exportForPush();
  await expect(
    client.verify({ ...input, file: manual.file }, "server-doc"),
  ).rejects.toMatchObject({ code: "academic_changed" });
  server = me();
  server.message.thesis_data.session_chair.name = "New chair";
  await expect(client.verify(input, "server-doc")).rejects.toMatchObject({
    code: "academic_changed",
  });
});

test("a scheduled defense is an opt-in suggestion and cannot replace editable dates", async () => {
  const server = me();
  Object.assign(server.message.thesis_data, {
    suggested_defense_date: "2026-12-23",
    dates: { defense_date: "2026-09-02" },
  });
  const parsed = parseCloudAcademic(server, university);
  expect(parsed.suggestedDefenseDate).toBe("2026-12-23");
  const date = new Date(2026, 11, 30);
  await db.documents.update("local-doc", { config: { defenseDate: date } });
  window.hightex.cloud.academic.load = async () => ({ ...academic(), ...parsed });
  expect(await refreshCloudAcademic("local-doc")).toMatchObject({
    suggestedDefenseDate: "2026-12-23",
  });
  expect((await db.documents.get("local-doc"))?.config.defenseDate).toEqual(date);
});

test("automatic refresh affects bound working documents only and retains cached fields on network failure", async () => {
  expect(await refreshCloudAcademic("local-doc")).toEqual({ locked: true });
  expect((await db.documents.get("local-doc"))?.profile?.name).toBe(
    academic().author.name,
  );
  await db.documents.put(document("local-only"));
  expect(await refreshCloudAcademic("local-only")).toEqual({ locked: false });
  expect(loads).toBe(1);
  window.hightex.cloud.academic.load = async () => {
    throw Error("Offline");
  };
  expect(await refreshCloudAcademic("local-doc")).toMatchObject({
    locked: true,
    error: "academic_unavailable",
  });
  expect((await db.documents.get("local-doc"))?.profile?.name).toBe(
    academic().author.name,
  );
});

test("an old-account working document stays locked without adopting the newly logged-in actor", async () => {
  await db.cacheCloudAcademic("local-doc", academic());
  window.hightex.cloud.context = async () => ({
    ...context,
    accountId: "99",
    sessionId: "other-session",
  });
  window.hightex.cloud.binding = async () => null;
  expect(await refreshCloudAcademic("local-doc")).toMatchObject({
    locked: true,
    error: "academic_scope",
  });
  expect(loads).toBe(0);
  await expect(
    exportCloudArtifact(
      "local-doc",
      await window.hightex.cloud.context(),
      "other-doc",
    ),
  ).rejects.toMatchObject({ code: "academic_scope" });
  expect((await db.documents.get("local-doc"))?.profile?.name).toBe(
    academic().author.name,
  );
});

test("official schedule follows a moved event, preserves signatures and clears the previous attempt", async () => {
  const { documentFormData, resolveFormData } = await import("../src/forms/model");
  const { calendarDay } = await import("../src/utils/thesis-dates");
  const { officialDateSource } = await import("../src/utils/academic-schedule");
  const make = (date: string | null) => {
    const parsed = parseCloudAcademic({message: {
      ...me().message,
      academic_progress: {
        event_dates: {proposal: "2027-01-15", defense: date},
        event_schedules: {
          proposal: {starts_at:"2027-01-15T09:30:00+07:00", location:"Lab 2", timezone:"Asia/Jakarta",
            committee:{session_chair:{name:"Ketua Sempro",identity_number:"123"}}},
          defense: date && {starts_at:date+"T00:15:00+07:00", location:"Lab 1", timezone:"Asia/Jakarta",
            committee:{session_chair:{name:"Ketua Sidang",identity_number:"456"}}},
        },
      },
    }}, university);
    return {...academic(), schedule: parsed.schedule};
  };
  const consentDate = new Date(2027,0,7);
  await db.documents.update("local-doc", {"config.consentDate":consentDate, "config.statementDate":consentDate});
  const refresh = async (date: string | null) => {
    await db.cacheCloudAcademic("local-doc",make(date));
    return (await db.documents.get("local-doc"))!;
  };
  const before = await refresh("2027-04-20");
  expect(officialDateSource(before,"document.config.defenseDate")).toBe(true);
  expect(officialDateSource(before,"document.config.consentDate")).toBe(false);
  const draft = {eventDate:"2001-01-01",eventTime:"15:00",eventPlace:"Lama",signDate:"2027-01-10"};
  const proposal = documentFormData(before,undefined,"proposal");
  expect(proposal.people.chair).toEqual({name:"Ketua Sempro",nip:"123"});
  expect(documentFormData(before,undefined,"defense").people.chair.name).toBe("Ketua Sidang");
  expect(resolveFormData(proposal,draft,true)).toMatchObject({
    eventDate:"2027-01-15",eventTime:"09:30",eventTimeZone:"WIB",eventPlace:"Lab 2",signDate:"2027-01-10",
  });
  const moved = await refresh("2027-04-21");
  expect(calendarDay(moved.config.defenseDate)).toBe("2027-04-21");
  expect(calendarDay(moved.config.consentDate)).toBe("2027-01-07");
  expect(calendarDay(moved.config.statementDate)).toBe("2027-01-07");
  expect(calendarDay(before.config.defenseDate)).toBe("2027-04-20");
  const {document: exported} = await new Exporter("local-doc").exportForPush(make("2027-04-22"));
  expect(calendarDay(exported.config.defenseDate)).toBe("2027-04-22");
  const cancelled = await refresh(null);
  expect(cancelled.config.defenseDate).toBeNull();
  expect(documentFormData(cancelled,undefined,"defense").people.chair.name).toBe("");
  expect(resolveFormData(documentFormData(cancelled,undefined,"defense"),draft,true)).toMatchObject({
    eventDate:"",eventTime:"",eventPlace:"",signDate:"2027-01-10",
  });
});

test("a corrected decision clears its official day until approved again", async () => {
  const { calendarDay } = await import("../src/utils/thesis-dates");
  const { officialDateSource } = await import("../src/utils/academic-schedule");
  await db.documents.update("local-doc", { "config.statementDate": new Date(2027, 0, 3) });
  for (const consent of ["2027-01-11", null, "2027-01-14"]) {
    const { schedule } = parseCloudAcademic({
      message: { ...me().message, academic_progress: { event_dates: { consent } } },
    }, university);
    await db.cacheCloudAcademic("local-doc", { ...academic(), schedule });
    const document = (await db.documents.get("local-doc"))!;
    expect(officialDateSource(document, "document.config.consentDate")).toBe(true);
    expect(officialDateSource(document, "document.config.statementDate")).toBe(false);
    expect(calendarDay(document.config.statementDate)).toBe("2027-01-03");
    if (consent) expect(calendarDay(document.config.consentDate)).toBe(consent);
    else expect(document.config.consentDate).toBeUndefined();
  }
});
