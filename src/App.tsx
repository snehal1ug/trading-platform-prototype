import { Sidebar } from "./components/layout/Sidebar";
import { DashboardPage } from "./pages/DashboardPage";
import { AgentPage } from "./pages/AgentPage";
import { BacktestPage } from "./pages/BacktestPage";
import { BrokerPage } from "./pages/BrokerPage";
import { DataVaultPage } from "./pages/DataVaultPage";
import { ExpiryDayPage } from "./pages/ExpiryDayPage";
import { FnoPage } from "./pages/FnoPage";
import { NewsPage } from "./pages/NewsPage";
import { PaperTradingPage } from "./pages/PaperTradingPage";
import { ValidationPage } from "./pages/ValidationPage";
import { OIRadarPage } from "./pages/OIRadarPage";
import { PlaceholderPage } from "./pages/PlaceholderPage";
import { useMarketStore } from "./store/useMarketStore";
import type { PageId } from "./data/navigation";

const MOBILE_NAV: Array<{ id: PageId; label: string; icon: string }> = [
  { id: "expiry", label: "Expiry", icon: "⚡" },
  { id: "dashboard", label: "Dash", icon: "▦" },
  { id: "radar", label: "Radar", icon: "◎" },
  { id: "vault", label: "Vault", icon: "▣" },
  { id: "trading", label: "Paper", icon: "▤" },
  { id: "agent", label: "Agent", icon: "✦" },
];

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
          ) : activePage === "vault" ? (
            <DataVaultPage />
          ) : activePage === "testing" ? (
            <BacktestPage />
          ) : activePage === "validation" ? (
            <ValidationPage />
          ) : (
            <PlaceholderPage page={activePage} onOpenExpiry={() => setPage("expiry")} />
          )}
        </main>

        <nav className="mobile-nav" aria-label="Mobile primary navigation">
          {MOBILE_NAV.map((item) => {
            const active = item.id === activePage;
            return (
              <button
                key={item.id}
                type="button"
                className={`mobile-nav__item${active ? " mobile-nav__item--active" : ""}`}
                aria-current={active ? "page" : undefined}
                onClick={() => setPage(item.id)}
              >
                <span aria-hidden="true">{item.icon}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
          <button type="button" className="mobile-nav__item" onClick={() => setSidebarOpen(true)}>
            <span aria-hidden="true">☰</span>
            <span>More</span>
          </button>
        </nav>

        <footer className="app-footer">
          Prototype · Paper trading only · Live orders locked · Simulated data unless labelled live · Not financial
          advice
        </footer>
      </div>
    </div>
  );
}
