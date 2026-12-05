import { Navigate } from "react-router-dom";
import { Dashboard } from "./local";
import { useSubmissionOverview } from "@/context/submission-overview-context";

export function DashboardHome() {
  const overview = useSubmissionOverview();
  return overview?.result?.audience === "advisor" ? (
    <Navigate to="/dashboard/submissions" replace />
  ) : (
    <Dashboard />
  );
}
