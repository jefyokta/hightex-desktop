import { liveQuery } from "dexie";

export interface Observer<T> {
  next(value: T): void;
  error(cause: unknown): void;
}

export function observe<T>(read: () => Promise<T>, observer: Observer<T>) {
  const subscription = liveQuery(read).subscribe(observer);
  return () => subscription.unsubscribe();
}
