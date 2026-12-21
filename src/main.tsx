import React from "react";
import ReactDOM from "react-dom/client";
import { ConfigContextProvider } from "./context/config-context";

// The print host paints a frozen snapshot; loading editor/dashboard routes here
// adds startup work without contributing to document layout.
const App = React.lazy(() => import("./App.tsx"));
const Print = React.lazy(() =>
  import("./pages/editor-pdf-print").then((module) => ({
    default: module.EditorPDFPrint,
  })),
);
const printing = window.location.pathname === "/experimental/editor-pdf/print";
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ConfigContextProvider>
      <React.Suspense fallback={null}>
        {printing ? <Print /> : <App />}
      </React.Suspense>
    </ConfigContextProvider>
  </React.StrictMode>,
);
