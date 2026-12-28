import { Storage } from "../storage";
import { SectionLayoutCache } from "@/document-engine/layout/layout-cache";

let current: { database: Storage; cache: SectionLayoutCache } | undefined;

/** Workspace-local application owner; the layout engine receives only the cache port. */
export function documentLayoutCache() {
  const database = Storage.instance;
  if (current?.database !== database) {
    current?.cache.clear();
    current = { database, cache: new SectionLayoutCache() };
  }
  return current.cache;
}
