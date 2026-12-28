import { readCalendarDay } from "./thesis-dates";

export function academicTimeZone(zone: unknown) {
  if (zone === "Asia/Jakarta") return "WIB";
  if (zone === "Asia/Makassar") return "WITA";
  if (zone === "Asia/Jayapura") return "WIT";
}

const configKeys = {
  consent: "consentDate",
  defense: "defenseDate",
  validity: "validityDate",
  statement: "statementDate",
} as const;

export function officialDocumentDates(schedule?: AcademicSchedule) {
  const dates: Partial<HighTexConfig> = {};
  if (!schedule) return dates;
  for (const [target, key] of Object.entries(configKeys)) {
    const event = schedule[target as keyof typeof configKeys];
    if (event === undefined) continue;
    // Explicit null prevents legacy documents falling back to their statement day.
    const day = readCalendarDay(event?.date);
    if (key === "defenseDate") dates.defenseDate = day ?? null;
    else dates[key] = day;
  }
  return dates;
}

export function officialDateSource(document: HighTexDocument | undefined, source: string) {
  if (!source.startsWith("document.config.")) return false;
  return Object.prototype.hasOwnProperty.call(officialDocumentDates(document?.cloudAcademic?.schedule), source.slice("document.config.".length));
}
