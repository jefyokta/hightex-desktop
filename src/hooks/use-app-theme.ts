import { useEffect } from "react";
import { useConfig } from "@/hooks/use-config";

export type AppTheme = "light" | "dark" | "system";

function applyTheme(theme: AppTheme) {
  const root = document.documentElement;
  const isDark =
    theme === "dark" ||
    (theme === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);

  root.classList.toggle("dark", isDark);
}

export function useAppTheme(): AppTheme {
  const { config } = useConfig();
  const theme: AppTheme = config?.theme ?? "system";

  useEffect(() => {
    applyTheme(theme);
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    const changed = () => {
      if (theme === "system") applyTheme(theme);
    };
    system.addEventListener("change", changed);
    return () => system.removeEventListener("change", changed);
  }, [theme]);

  return theme;
}
