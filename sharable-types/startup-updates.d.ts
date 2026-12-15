export {};

declare global {
  interface StartupUpdatesStatus {
    pending: boolean;
    app?: { from: string | null; to: string };
    categories?: boolean;
  }
}
