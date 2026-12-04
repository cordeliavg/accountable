import { useEffect } from "react";
import { Route, Routes } from "react-router";
import { useSettings } from "./api/hooks";
import { applyColorMode } from "./lib/colorMode";
import { TopBar } from "./components/TopBar";
import { ServerStatus } from "./components/ServerStatus";
import { Placeholder } from "./pages/Placeholder";
import { DashboardPage } from "./pages/DashboardPage";
import { OrganizationsPage } from "./pages/OrganizationsPage";
import { OrganizationPage } from "./pages/OrganizationPage";
import { ContactsPage } from "./pages/ContactsPage";
import { ContactPage } from "./pages/ContactPage";
import { DealsPage } from "./pages/DealsPage";
import { DealPage } from "./pages/DealPage";
import { PipelinePage } from "./pages/PipelinePage";

/** The saved color mode wins over the browser's copy once the settings load (R45). */
function useColorMode() {
  const mode = useSettings().data?.color_mode;
  useEffect(() => {
    if (mode) applyColorMode(mode);
  }, [mode]);
}

export function App() {
  useColorMode();
  return (
    <>
      <TopBar />
      <main className="page">
        <ServerStatus />
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/organizations" element={<OrganizationsPage />} />
          <Route path="/organizations/:id" element={<OrganizationPage />} />
          <Route path="/contacts" element={<ContactsPage />} />
          <Route path="/contacts/:id" element={<ContactPage />} />
          <Route path="/deals" element={<DealsPage />} />
          <Route path="/deals/:id" element={<DealPage />} />
          <Route path="/pipeline" element={<PipelinePage />} />
          <Route path="*" element={<Placeholder title="Page not found" />} />
        </Routes>
      </main>
    </>
  );
}
