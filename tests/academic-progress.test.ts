import { expect, test } from "bun:test";
import { academicProgress } from "../src/cloud/academic-progress";

const phase = {
  phase_id: 45, name: "Seminar Proposal", status: "in_progress",
  attempt: { number: 2, status: "scheduled", schedule: {
    starts_at: "2027-01-13T09:00:00+07:00", location: "Ruang 2", timezone: "Asia/Jakarta",
  } },
};
const data: AcademicProgress = { status: "in_progress", active_phases: [phase] };

test("reports all current phases without exposing IDs or requiring a document", () => {
  const summary = academicProgress({ ...data, active_phases: [phase,
    { ...phase, phase_id: 49, name: "Uji Kelayakan", attempt: null },
  ] }, "id");
  expect(summary?.phases).toEqual([
    { name: "Seminar Proposal", attempt: 2, appointment: "13 Januari 2027 · 09:00 WIB · Ruang 2", next: "cloud_academic.progressScheduled" },
    { name: "Uji Kelayakan", attempt: undefined, appointment: undefined, next: "cloud_academic.progressActive" },
  ]);
});

test("cancelled and past appointments cannot override an official decision", () => {
  for (const status of ["awaiting_result", "revision", "repeat", "approval", "verification", "ready"]) {
    const updated = { ...phase, attempt: { ...phase.attempt, status } };
    const current = academicProgress({ ...data, active_phases: [updated] }, "id")?.phases[0];
    expect(current?.appointment).toBeUndefined();
    expect(current?.next).not.toBe("cloud_academic.progressScheduled");
  }
  expect(academicProgress({ ...data, status: "completed" }, "id")).toEqual({ completed: true, phases: [] });
});

test("missing enrollment and older servers do not produce speculative progress", () => {
  expect(academicProgress(null, "en")).toBeUndefined();
  expect(academicProgress(undefined, "en")).toBeUndefined();
  expect(academicProgress({ ...data, active_phases: [] }, "en")).toBeUndefined();
});
