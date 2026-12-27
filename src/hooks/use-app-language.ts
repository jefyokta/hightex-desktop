import { useConfig } from "./use-config";

/** All language consumers share the root config's IPC listener. */
export const useAppLanguage = () => useConfig().config?.language ?? "en";
