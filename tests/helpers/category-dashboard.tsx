import { MemoryRouter } from "react-router-dom";
import { ConfigContextProvider } from "@/context/config-context";
import { TooltipProvider } from "@/components/ui/tooltip";
import { MultiSelectProvider } from "@/context/multi-select-context";
import { Dashboard } from "@/pages/local";
import { createRoot } from "react-dom/client";
import "@/App.css";

export function mountCategoryDashboard() {
  const root = document.createElement("div");
  document.body.append(root);
  createRoot(root).render(
    <ConfigContextProvider>
      <TooltipProvider>
        <MemoryRouter>
          <MultiSelectProvider>
            <Dashboard />
          </MultiSelectProvider>
        </MemoryRouter>
      </TooltipProvider>
    </ConfigContextProvider>,
  );
}
