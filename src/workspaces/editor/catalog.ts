import { useIPC } from "@/hooks/use-ipc";

// A preview can provide its own catalog. Never capture the opening window's API.
function catalog(): HighTexCategoryAPI {
  return useIPC("hightex").hightex;
}

export const editorCatalog = {
  list: () => catalog().categories(),
  find: (id: string) => catalog().category?.(id),
  formats: () => catalog().categoryFormats(),
  readPackage: (pin: CategoryPackageIdentity) => catalog().categoryPackage(pin.digest, pin),
  get bundled() {
    const api = catalog();
    return api?.baselineCategoryFormat?.bind(api);
  },
  get latest() {
    const api = typeof window === "undefined" ? undefined : catalog();
    return api?.latestCategoryFormat?.bind(api);
  },
  hold: (pin?: CategoryPackageIdentity) => catalog().holdCategoryFormat?.(pin),
  pending: (id: number, previous?: CategoryPackageIdentity) =>
    catalog().pendingCategoryFormat?.(id, previous),
  onChange: (changed: () => void) => catalog()?.onCategoriesChanged?.(changed),
  onFormatChange(changed: () => void) {
    const api = catalog();
    return api.onCategoryFormatChanged?.(changed) ?? api.onCategoriesChanged?.(changed);
  },
  onProgress: (receive: (progress: CategoryPackageProgress) => void) =>
    catalog().onCategoryPackageProgress?.(receive),
};
