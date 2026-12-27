import { useIPC } from "@/hooks/use-ipc";
import { useSyncExternalStore } from "react";

type State = LecturerDirectoryState & { loading: boolean };
let state: State = { data: [], loading: true };
let bootstrap: Promise<void> | undefined;
let cloudJob: Promise<LecturerCloudResult> | undefined;
const subscribers = new Set<() => void>();
const publish = (next: LecturerDirectoryState) => {
  state = { ...next, loading: false };
  subscribers.forEach((fn) => fn());
};

export async function loadLecturerDirectory(): Promise<void> {
  try {
    const api = useIPC("hightex").hightex.lecturers;
    publish(api ? await api.list() : { data: [], error: "storage" });
  } catch (e) {
    console.error(e);
    publish({
      data: state.data,
      error: "storage",
    });
  }
}

export async function saveLecturer(input: LecturerDirectoryInput) {
  // A late initial read would overwrite the newly saved entry in the UI.
  if (bootstrap) await bootstrap;
  const result = await useIPC("hightex").hightex.lecturers.save(input);
  publish({ data: result.data });
  return result.entry;
}

export async function removeLecturer(id: string) {
  if (bootstrap) await bootstrap;
  publish(await useIPC("hightex").hightex.lecturers.remove(id));
}

export async function importLecturers(data: unknown, filename?: string) {
  if (bootstrap) await bootstrap;
  const result = await useIPC("hightex").hightex.lecturers.import(
    data,
    filename,
  );
  publish({ data: result.data });
  return result;
}

export function fetchCloudLecturers(): Promise<LecturerCloudResult> {
  if (cloudJob) return cloudJob;
  cloudJob = (async (): Promise<LecturerCloudResult> => {
    if (bootstrap) await bootstrap;
    try {
      const result = await useIPC("hightex").hightex.lecturers.fetchCloud();
      if (result.ok) publish({ data: result.result.data });
      return result;
    } catch {
      return { ok: false, error: "network" };
    }
  })().finally(() => {
    cloudJob = undefined;
  });
  return cloudJob;
}

function subscribe(fn: () => void) {
  subscribers.add(fn);
  bootstrap ??= loadLecturerDirectory();
  return () => {
    subscribers.delete(fn);
  };
}
const snapshot = () => state;
export function useLecturerDirectory() {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
