export {};

declare global {
  type CategorySheetView = {
    pages: readonly HTMLElement[];
    destinations: ReadonlyMap<string, string>;
    hidden?: boolean;
  };
}
