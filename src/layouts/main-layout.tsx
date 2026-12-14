import "@/App.css";
import { Outlet } from "react-router-dom";
import { useAppTheme } from "@/hooks/use-app-theme";
import { ApplicationProviders } from "@/components/application-providers";

export const MainLayout = () => {
  const theme = useAppTheme();

  return (
    <ApplicationProviders theme={theme}>
      <Outlet />
    </ApplicationProviders>
  );
};
