import type { LocaleKey } from "@/utils/lang";
import { academicTimeZone } from "@/utils/academic-schedule";
import { readCalendarDay } from "@/utils/thesis-dates";

const steps = new Map<string, LocaleKey>([
  ["approval", "cloud_academic.progressApproval"],
  ["verification", "cloud_academic.progressVerification"],
  ["ready", "cloud_academic.progressReady"],
  ["scheduled", "cloud_academic.progressScheduled"],
  ["awaiting_result", "cloud_academic.progressResult"],
  ["revision", "cloud_academic.progressRevision"],
  ["repeat", "cloud_academic.progressRepeat"],
]);

function appointment(slot: AcademicAppointment | null, language: string) {
  if (!slot || typeof slot.starts_at !== "string") return;
  const date = readCalendarDay(slot.starts_at.slice(0, 10));
  if (!date || !/T([01]\d|2[0-3]):[0-5]\d/.test(slot.starts_at) ||
      !Number.isFinite(Date.parse(slot.starts_at))) return;
  const day = date.toLocaleDateString(language, { day: "numeric", month: "long", year: "numeric" });
  const zone = academicTimeZone(slot.timezone) ?? (typeof slot.timezone === "string" ? slot.timezone : "");
  return [day, [slot.starts_at.slice(11, 16), zone].filter(Boolean).join(" "),
    typeof slot.location === "string" && slot.location.trim()].filter(Boolean).join(" · ");
}

export function academicProgress(data: AcademicProgress | null | undefined, language: string) {
  if (!data || !Array.isArray(data.active_phases)) return;
  if (data.status === "completed") return { completed: true, phases: [] };
  if (data.status !== "in_progress") return;
  const phases = data.active_phases.flatMap(phase => {
    if (typeof phase?.name !== "string" || !phase.name.trim()) return [];
    const attempt = phase.attempt;
    const number = attempt?.number;
    const status = attempt?.status ?? "";
    return [{
      name: phase.name,
      attempt: number && Number.isInteger(number) && number > 1 ? number : undefined,
      appointment: status === "scheduled" ? appointment(attempt?.schedule ?? null, language) : undefined,
      next: steps.get(status) ?? ("cloud_academic.progressActive" as const),
    }];
  });
  return phases.length ? { completed: false, phases } : undefined;
}
