import { validCards, type CardHistory } from "./guidance";
import { resolveAuthorProfile } from "../utils/author-profile";

export type FormStage = "proposal" | "defense";
export type FormCode =
  | "B0"
  | "B1"
  | "B2"
  | "B3"
  | "TA01"
  | "TA02"
  | "TA03"
  | "TA04"
  | "TA07"
  | "TA08"
  | "TA09"
  | "TA10";
export type PersonKey =
  | "advisor1"
  | "advisor2"
  | "examiner1"
  | "examiner2"
  | "chair"
  | "head"
  | "internAdvisor";
export type FormPerson = AcademicPerson;
export const EVENT_TIME_ZONES = ["WIB", "WITA", "WIT", ""] as const;
type EventTimeZone = (typeof EVENT_TIME_ZONES)[number];

export function isEventTimeZone(value: unknown): value is EventTimeZone {
  return EVENT_TIME_ZONES.some(zone => zone === value);
}

// Faculty supply assessments, comments, revisions and signatures outside the student form.
export interface FormAdditionalData {
  program: string;
  eventDate: string;
  eventTime: string;
  eventTimeZone: EventTimeZone;
  eventPlace: string;
  signDate: string;
  city: string;
  internTitle: string;
  internDate: string;
  gpa: string;
  credits: string;
  people: Record<PersonKey, FormPerson>;
}
export type FormData = Pick<AuthorProfile, "name" | "nim" | "secondAdvisor"> &
  Pick<HighTexDocument, "title"> &
  FormAdditionalData;
export interface FormSelection {
  code: FormCode;
}
export interface FormPrintInput {
  guidance?: CardHistory[];
  documentId: string;
  stage: FormStage;
  data: FormData;
  selection: FormSelection[];
}
export interface FormSheet {
  card?: CardHistory;
  code: FormCode;
  recipient?: PersonKey;
}
export interface FormFile extends FormSheet {
  filename: string;
  label: string;
  pages: number;
}
export function buildFormFiles(input: FormPrintInput): FormFile[] {
  return buildFormSheets(input).map((sheet) => ({
    ...sheet,
    filename: `${formLabel(sheet.code)}${sheet.recipient ? `-${PERSON_LABELS[sheet.recipient].replace(/[ /]+/g, "-")}` : ""}${sheet.card ? "-" + sheet.card.recipientId : ""}.pdf`,
    label: `${formLabel(sheet.code)}${sheet.recipient ? ` · ${PERSON_LABELS[sheet.recipient]}` : ""}${sheet.card ? " · " + (sheet.card.name || "Pembimbing tidak tercatat") : ""}`,
    pages: Math.max(1, Math.ceil((sheet.card?.rows.length ?? 0) / 6)),
  }));
}
export const PERSON_LABELS: Record<PersonKey, string> = {
  advisor1: "Pembimbing I",
  advisor2: "Pembimbing II",
  examiner1: "Penguji I",
  examiner2: "Penguji II",
  chair: "Ketua Seminar/Sidang",
  head: "Ketua Program Studi",
  internAdvisor: "Pembimbing KP",
};
export const ADVISORS: PersonKey[] = ["advisor1", "advisor2"];
export const ASSESSORS: PersonKey[] = [...ADVISORS, "examiner1", "examiner2"];
export const COMMITTEE: PersonKey[] = ["chair", ...ASSESSORS];
export const FORM_CATALOG: {
  code: FormCode;
  title: string;
  stages: FormStage[];
  recipients?: PersonKey[];
}[] = [
  {
    code: "B0",
    title: "Bukti Menghadiri Seminar Proposal",
    stages: ["proposal"],
  },
  {
    code: "B1",
    title: "Bukti Selesai Laporan Kerja Praktek",
    stages: ["proposal"],
  },
  {
    code: "B2",
    title: "Kartu Bimbingan Tugas Akhir",
    stages: ["proposal", "defense"],
    recipients: ADVISORS,
  },
  {
    code: "B3",
    title: "Bukti Perbaikan Laporan",
    stages: ["proposal", "defense"],
    recipients: ASSESSORS,
  },
  {
    code: "TA01",
    title: "Daftar Hadir/Presensi",
    stages: ["proposal", "defense"],
  },
  {
    code: "TA02",
    title: "Penilaian Pembimbing",
    stages: ["proposal", "defense"],
    recipients: ADVISORS,
  },
  {
    code: "TA03",
    title: "Daftar Penilaian Ujian",
    stages: ["proposal", "defense"],
    recipients: ASSESSORS,
  },
  { code: "TA04", title: "Penilaian Ketua Sidang", stages: ["defense"] },
  {
    code: "TA07",
    title: "Berita Acara Seminar/Sidang",
    stages: ["proposal", "defense"],
  },
  {
    code: "TA08",
    title: "Rekapitulasi Nilai Proposal/Sidang",
    stages: ["proposal", "defense"],
  },
  {
    code: "TA09",
    title: "Nilai Tugas Akhir 1 (Proposal)",
    stages: ["proposal"],
  },
  { code: "TA10", title: "Nilai Tugas Akhir 2 (Sidang)", stages: ["defense"] },
];
export const formLabel = (code: FormCode) =>
  code.startsWith("TA") ? `TA-${code.slice(2)}` : code;
export const formTitle = (code: FormCode) =>
  FORM_CATALOG.find((form) => form.code === code)!.title;
export const hasSecondAdvisor = (data: Pick<AuthorProfile, "secondAdvisor">) =>
  Boolean(data.secondAdvisor);
export const committee = (data: FormData) =>
  COMMITTEE.filter((key) => key !== "advisor2" || hasSecondAdvisor(data));
export const formRecipients = (code: FormCode, data: FormData): PersonKey[] =>
  FORM_CATALOG.find((form) => form.code === code)?.recipients?.filter(
    (key) => key !== "advisor2" || hasSecondAdvisor(data),
  ) ?? [];
export const defaultSelection = (stage: FormStage): FormSelection[] =>
  FORM_CATALOG.filter((form) => form.stages.includes(stage)).map((form) => ({
    code: form.code,
  }));
export const buildFormSheets = (input: FormPrintInput): FormSheet[] =>
  FORM_CATALOG.filter(
    (form) =>
      form.stages.includes(input.stage) &&
      input.selection.some((choice) => choice.code === form.code),
  ).flatMap<FormSheet>((form) =>
    form.code === "B2" && input.guidance
      ? ADVISORS.flatMap<FormSheet>((recipient) => {
          const cards = input.guidance!.filter(card => card.recipient === recipient);
          if (cards.length) return cards.map(card => ({ code: form.code, recipient, card }));
          return formRecipients(form.code, input.data).includes(recipient)
            ? [{ code: form.code, recipient }] : [];
        }).concat(input.guidance.filter(card => card.recipient === "unknown").map(card => ({ code: form.code, card })))
      : form.recipients
      ? formRecipients(form.code, input.data).map((recipient) => ({
          code: form.code,
          recipient,
        }))
      : [{ code: form.code }],
  );

export function emptyFormData(): FormData {
  return {
    name: "",
    nim: "",
    title: "",
    program: "Sistem Informasi",
    city: "Pekanbaru",
    eventDate: "",
    eventTime: "",
    eventTimeZone: "WIB",
    eventPlace: "",
    signDate: "",
    internTitle: "",
    internDate: "",
    gpa: "",
    credits: "",
    people: Object.fromEntries(
      Object.keys(PERSON_LABELS).map((key) => [key, { name: "", nip: "" }]),
    ) as FormData["people"],
  };
}

/** The document supplies author details only when no workspace profile is available. */
export function documentFormData(
  document: HighTexDocument | undefined,
  intern?: HighTexDocument,
  stage: FormStage = "proposal",
  defaultProfile?: DocumentProfile,
): FormData {
  const data = emptyFormData();
  const profile = defaultProfile
    ? resolveAuthorProfile(document ?? {}, defaultProfile)
    : document?.profile;
  const config = document?.config ?? {};
  data.name = profile?.name ?? "";
  data.nim = profile?.nim ?? "";
  data.title = document?.title ?? "";
  data.secondAdvisor = profile?.secondAdvisor;
  data.people.advisor1 = {
    name: profile?.advisorName ?? "",
    nip: profile?.advisorNip ?? "",
  };
  data.people.advisor2 = {
    name: profile?.secondAdvisor?.name ?? "",
    nip: profile?.secondAdvisor?.nip ?? "",
  };
  const event = document?.cloudAcademic?.schedule?.[stage];
  const committee = event === null ? {} : event?.committee ?? profile?.committee ?? {};
  for (const role of ["examiner1", "examiner2", "chair"] as const) {
    data.people[role] = {
      name: committee[role]?.name ?? "",
      nip: committee[role]?.nip ?? "",
    };
  }
  data.people.head = {
    name: config.kaprodi?.name ?? "",
    nip: config.kaprodi?.nip ?? "",
  };
  data.eventDate = dateInput(
    stage === "proposal" ? config.consentDate
      : config.defenseDate === undefined ? config.validityDate : config.defenseDate,
  );
  if (event !== undefined) {
    data.eventDate = event?.date ?? "";
    data.eventTime = event?.time ?? "";
    data.eventTimeZone = event?.zone ?? "";
    data.eventPlace = event?.place ?? "";
  } else {
    data.signDate = data.eventDate;
  }
  if (intern) {
    data.internTitle = intern.title;
    const internProfile = defaultProfile
      ? resolveAuthorProfile(intern, defaultProfile)
      : intern.profile;
    data.people.internAdvisor = {
      name: internProfile?.advisorName ?? "",
      nip: internProfile?.advisorNip ?? "",
    };
    data.internDate = dateInput(
      intern.config?.intern?.validity ?? intern.config?.validityDate,
    );
  }
  return data;
}
export function dateInput(value: unknown): string {
  if (!value) return "";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value))
    return value.slice(0, 10);
  const date = value instanceof Date ? value : new Date(String(value));
  if (!Number.isFinite(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function displayEventTime({ eventTime, eventTimeZone }: FormData): string {
  const time = eventTime.trim();
  return time && eventTimeZone ? `${time} ${eventTimeZone}` : time;
}

export function displayDate(value: string, weekday = false): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    ...(weekday ? { weekday: "long" as const } : {}),
  }).format(new Date(`${value}T12:00:00`));
}
export function resolveFormData(
  source: FormData,
  draft?: Partial<FormData>,
  managedSchedule = false,
): FormData {
  const data = emptyFormData();
  // Restrict legacy drafts to current fields so they cannot restore assessments or revisions.
  for (const key of Object.keys(data) as (keyof FormData)[]) {
    if (key === "people") continue;
    const saved = draft?.[key];
    if (key === "eventTimeZone") {
      if (isEventTimeZone(saved)) data.eventTimeZone = saved;
      continue;
    }
    Object.assign(data, {
      [key]: typeof saved === "string" ? saved : data[key],
    });
    if (
      typeof source[key] === "string" &&
      String(source[key]).trim() &&
      !["program", "city"].includes(key)
    )
      Object.assign(data, { [key]: source[key] });
  }
  for (const key of Object.keys(PERSON_LABELS) as PersonKey[]) {
    // A blank advisor or examiner in the profile must clear any stale draft assignment.
    if (!["head", "internAdvisor"].includes(key)) {
      data.people[key] = { ...source.people[key] };
      continue;
    }
    data.people[key] = {
      name: source.people[key].name.trim()
        ? source.people[key].name
        : (draft?.people?.[key]?.name ?? ""),
      nip: source.people[key].nip.trim()
        ? source.people[key].nip
        : (draft?.people?.[key]?.nip ?? ""),
    };
  }
  if (managedSchedule) {
    data.eventDate = source.eventDate;
    data.eventTime = source.eventTime;
    data.eventTimeZone = source.eventTimeZone;
    data.eventPlace = source.eventPlace;
  }
  data.secondAdvisor = source.secondAdvisor;
  if (!source.secondAdvisor) data.people.advisor2 = { name: "", nip: "" };
  return data;
}
export function validatePrintInput(input: FormPrintInput): boolean {
  try {
    return (
      Boolean(input) &&
      (input.guidance === undefined || validCards(input.guidance)) &&
      typeof input.documentId === "string" &&
      input.documentId.length <= 256 &&
      ["proposal", "defense"].includes(input.stage) &&
      Array.isArray(input.selection) &&
      input.selection.length <= FORM_CATALOG.length &&
      input.selection.every((item) =>
        FORM_CATALOG.some((form) => form.code === item.code),
      ) &&
      JSON.stringify(input).length <= 2_000_000 &&
      isEventTimeZone(input.data.eventTimeZone) &&
      Object.keys(emptyFormData())
        .filter((key) => key !== "people")
        .every(
          (key) => typeof input.data[key as keyof FormData] === "string",
        ) &&
      Object.keys(PERSON_LABELS).every(
        (key) =>
          typeof input.data.people[key as PersonKey]?.name === "string" &&
          typeof input.data.people[key as PersonKey]?.nip === "string",
      )
    );
  } catch {
    return false;
  }
}
