import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useIPC } from "@/hooks/use-ipc";
import { isApplicationRoute } from "../../shared/application-navigation";

/** The main renderer consumes only the routes supported by the desktop host. */
export function MainWindowNavigation() {
  const navigate = useNavigate();
  useEffect(
    () =>
      useIPC("application").application?.onNavigate((route) => {
        if (isApplicationRoute(route)) navigate(route);
      }),
    [navigate],
  );
  return null;
}
