import { useState } from "react";
import Sidebar from "./components/layout/Sidebar";
import Header from "./components/layout/Header";
import IndexDropdown from "./components/layout/IndexDropdown";
import Dashboard from "./pages/Dashboard";
import OIRadar from "./pages/OIRadar";
import ExpiryDay from "./pages/ExpiryDay";

type Route =
  | "dashboard"
  | "oi-radar"
  | "expiry-day"
  | "straddle-strangle"
  | "greeks"
  | "pivot-chart"
  | "risk-reward"
  | "heatmap"
  | "bulls-bears"
  | "indices"
  | "news"
  | "ai-agent"
  | "pine-scripts"
  | "paper-trading"
  | "trade-logs"
  | "backtest"
  | "broker-connect"
  | "settings";

const PAGE_TITLES: Record<Route, string> = {
  "dashboard": "Dashboard",
  "oi-radar": "Options OI Radar",
  "expiry-day": "Expiry Day",
  "straddle-strangle": "Straddle / Strangle",
  "greeks": "Greeks Watcher",
  "pivot-chart": "Pivot Chart",
  "risk-reward": "Risk : Reward",
  "heatmap": "Heatmap",
  "bulls-bears": "Bulls vs Bears",
  "indices": "Indices",
  "news": "News",
  "ai-agent": "AI Agent",
  "pine-scripts": "Pine Scripts",
  "paper-trading": "Paper Trading",
  "trade-logs": "Trade Logs",
  "backtest": "Backtest",
  "broker-connect": "Broker Connect",
  "settings": "Settings",
};

const ROUTE_PAGES: Record<Route, React.ComponentType> = {
  "dashboard": Dashboard,
  "oi-radar": OIRadar,
  "expiry-day": ExpiryDay,
  "straddle-strangle": () => <div className="p-4">Straddle / Strangle — coming soon</div>,
  "greeks": () => <div className="p-4">Greeks Watcher — coming soon</div>,
  "pivot-chart": () => <div className="p-4">Pivot Chart — coming soon</div>,
  "risk-reward": () => <div className="p-4">Risk : Reward — coming soon</div>,
  "heatmap": () => <div className="p-4">Heatmap — coming soon</div>,
  "bulls-bears": () => <div className="p-4">Bulls vs Bears — coming soon</div>,
  "indices": () => <div className="p-4">Indices — coming soon</div>,
  "news": () => <div className="p-4">News — coming soon</div>,
  "ai-agent": () => <div className="p-4">AI Agent — coming soon</div>,
  "pine-scripts": () => <div className="p-4">Pine Scripts — coming soon</div>,
  "paper-trading": () => <div className="p-4">Paper Trading — coming soon</div>,
  "trade-logs": () => <div className="p-4">Trade Logs — coming soon</div>,
  "backtest": () => <div className="p-4">Backtest — coming soon</div>,
  "broker-connect": () => <div className="p-4">Broker Connect — coming soon</div>,
  "settings": () => <div className="p-4">Settings — coming soon</div>,
};

export default function App() {
  const [route, setRoute] = useState<Route>("dashboard");
  const Page = ROUTE_PAGES[route];

  return (
    <div className="trading-app h-screen flex flex-col bg-slate-950 text-slate-100 selection:bg-slate-700">
      <Header title={PAGE_TITLES[route]} />
      <div className="flex-1 flex overflow-hidden">
        <Sidebar activeRoute={route} onSelect={setRoute} />
        <main className="flex-1 overflow-y-auto bg-slate-900 p-6">
          <div className="flex items-center gap-2 mb-4">
            <IndexDropdown />
          </div>
          <Page />
        </main>
      </div>
    </div>
  );
}
