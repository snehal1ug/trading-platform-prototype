import { Sidebar } from "./components/layout/Sidebar";
import { ExpiryDayPage } from "./pages/ExpiryDayPage";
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
        <header className="mobile-bar">
          <button
            type="button"
            className="icon-button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open navigation"
            aria-expanded={sidebarOpen}
          >
            ☰
          </button>
          <span className="mobile-bar__title">Trading Platform</span>
          <span className="mobile-bar__pill">Prototype</span>
        </header>

        <main className="page-content">
          {activePage === "expiry" ? (
            <ExpiryDayPage />
          ) : (
            <PlaceholderPage page={activePage} onOpenExpiry={() => setPage("expiry")} />
          )}
        </main>
      </div>
    </div>
  );
}
