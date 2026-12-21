import { Sidebar } from "./components/layout/Sidebar";
import { TopBar } from "./components/layout/TopBar";
import { DashboardPage } from "./pages/DashboardPage";
import { AgentPage } from "./pages/AgentPage";
import { BacktestPage } from "./pages/BacktestPage";
import { BrokerPage } from "./pages/BrokerPage";
import { ExpiryDayPage } from "./pages/ExpiryDayPage";
import { FnoPage } from "./pages/FnoPage";
import { NewsPage } from "./pages/NewsPage";
import { PaperTradingPage } from "./pages/PaperTradingPage";
import { ValidationPage } from "./pages/ValidationPage";
import { OIRadarPage } from "./pages/OIRadarPage";
import { PlaceholderPage } from "./pages/PlaceholderPage";
import { useMarketStore } from "./store/useMarketStore";

export default function App() {
  const activePage = useMarketStore((state) => state.activePage);
  const sidebarOpen = useMarketStore((state) => state.sidebarOpen);
  const setPage = useMarketStore((state) => state.setPage);
  const setSidebarOpen = useMarketStore((state) => state.setSidebarOpen);

  return (
    <div className="app-shell">
      <Sidebar
        activePage={activePage}
        open={sidebarOpen}
        onNavigate={setPage}
        onClose={() => setSidebarOpen(false)}
      />

      {sidebarOpen ? (
        <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} aria-hidden="true" />
      ) : null}

      <div className="app-main">
        <TopBar />

        <main className="page-content">
          {activePage === "expiry" ? (
            <ExpiryDayPage />
          ) : activePage === "dashboard" ? (
            <DashboardPage />
          ) : activePage === "radar" ? (
            <OIRadarPage />
          ) : activePage === "fno" ? (
            <FnoPage />
          ) : activePage === "news" ? (
            <NewsPage />
          ) : activePage === "broker" ? (
            <BrokerPage />
          ) : activePage === "agent" ? (
            <AgentPage />
          ) : activePage === "trading" ? (
            <PaperTradingPage />
          ) : activePage === "testing" ? (
            <BacktestPage />
          ) : activePage === "validation" ? (
            <ValidationPage />
          ) : (
            <PlaceholderPage page={activePage} onOpenExpiry={() => setPage("expiry")} />
          )}
        </main>
      </div>
    </div>
  );
}
