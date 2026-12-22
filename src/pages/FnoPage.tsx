import { useMemo, useState } from "react";
import { DataBadge } from "../components/system/DataBadge";
import { DataTable, type DataColumn } from "../components/system/DataTable";
import { FormulaNote } from "../components/system/FormulaNote";
import { StatusDot } from "../components/system/StatusDot";
import { Tabs } from "../components/system/Tabs";
import { FNO_STOCKS, FNO_UNIVERSE_SIZE } from "../data/fnoStocks";
import { INDICES, indexChangePct } from "../data/indices";
import { BUILDUP_META, classifyBuildup } from "../lib/buildup";
import { formatCompact, formatINR, formatSignedPct } from "../lib/format";
import type { FnoStock } from "../types/market";

type SortKey = "symbol" | "ltp" | "changePct" | "volume" | "oiChangePct" | "pcr";
type ViewMode = "table" | "heatmap";

function heatBackground(changePct: number): string {
  const clamped = Math.max(-3, Math.min(3, changePct));
  const alpha = 0.14 + (Math.abs(clamped) / 3) * 0.5;
  return clamped >= 0 ? `rgba(52, 211, 153, ${alpha.toFixed(2)})` : `rgba(248, 113, 113, ${alpha.toFixed(2)})`;
}

export function FnoPage() {
  const [query, setQuery] = useState("");
  const [sector, setSector] = useState("ALL");
  const [sortKey, setSortKey] = useState<SortKey>("changePct");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [view, setView] = useState<ViewMode>("table");

  const sectors = useMemo(() => Array.from(new Set(FNO_STOCKS.map((stock) => stock.sector))).sort(), []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = FNO_STOCKS.filter((stock) => {
      const matchesSector = sector === "ALL" || stock.sector === sector;
      const matchesQuery =
        !needle ||
        stock.symbol.toLowerCase().includes(needle) ||
        stock.name.toLowerCase().includes(needle) ||
        stock.sector.toLowerCase().includes(needle);
      return matchesSector && matchesQuery;
    });
    const direction = sortDir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortKey === "symbol") return a.symbol.localeCompare(b.symbol) * direction;
      return (a[sortKey] - b[sortKey]) * direction;
    });
  }, [query, sector, sortKey, sortDir]);

  const columns: Array<DataColumn<FnoStock>> = [
    {
      key: "symbol",
      label: "Stock",
      align: "left",
      render: (row) => (
        <span className="fno-symbol">
          <strong>{row.symbol}</strong>
          <span>{row.name}</span>
        </span>
      ),
    },
    {
      key: "sector",
      label: "Sector",
      align: "left",
      render: (row) => <span className="fno-sector">{row.sector}</span>,
    },
    {
      key: "ltp",
      label: "LTP",
      render: (row) => formatINR(row.ltp),
    },
    {
      key: "change",
      label: "Change",
      render: (row) => (
        <span className="heat-cell" style={{ background: heatBackground(row.changePct) }}>
          {formatSignedPct(row.changePct)}
        </span>
      ),
    },
    {
      key: "volume",
      label: "Volume",
      render: (row) => formatCompact(row.volume),
    },
    {
      key: "oi",
      label: "OI Δ",
      render: (row) => (
        <span className={row.oiChangePct >= 0 ? "text-up" : "text-down"}>{formatSignedPct(row.oiChangePct)}</span>
      ),
    },
    {
      key: "buildup",
      label: "Buildup",
      render: (row) => {
        const meta = BUILDUP_META[classifyBuildup(row.changePct, row.oiChangePct)];
        return (
          <span className="pill" style={{ color: meta.color, borderColor: `${meta.color}55`, background: `${meta.color}1a` }}>
            {meta.label}
          </span>
        );
      },
    },
    {
      key: "pcr",
      label: "PCR",
      render: (row) => row.pcr.toFixed(2),
    },
    {
      key: "callWall",
      label: "Call wall",
      render: (row) => formatINR(row.callWall),
    },
    {
      key: "putWall",
      label: "Put wall",
      render: (row) => formatINR(row.putWall),
    },
  ];

  const handleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "symbol" ? "asc" : "desc");
    }
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <div className="eyebrow">F&amp;O Universe · Issue #1</div>
          <h1>F&amp;O Stocks</h1>
          <p className="page-subtitle">
            {FNO_UNIVERSE_SIZE} Indian F&amp;O stocks plus {INDICES.length} indices with search, sortable columns and
            heatmap colours. Quotes and OI are simulated until the live feed is connected.
          </p>
        </div>
        <div className="page-header__right page-header__right--status">
          <StatusDot />
        </div>
      </header>

      <section className="card">
        <div className="card__header">
          <div>
            <h2>Indices</h2>
            <p className="card__subtitle">Index derivatives available across NSE and BSE.</p>
          </div>
          <DataBadge />
        </div>
        <div className="fno-index-strip">
          {INDICES.map((index) => {
            const changePct = indexChangePct(index);
            return (
              <div key={index.id} className="fno-index-chip">
                <div>
                  <strong>{index.shortName}</strong>
                  <span className="pill pill--neutral">{index.exchange}</span>
                </div>
                <div className="fno-index-chip__quote">
                  <span>{formatINR(index.spot)}</span>
                  <span className={changePct >= 0 ? "text-up" : "text-down"}>{formatSignedPct(changePct)}</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="card">
        <div className="card__header">
          <div>
            <h2>F&amp;O Stock Screener</h2>
            <p className="card__subtitle">
              Showing {filtered.length} of {FNO_UNIVERSE_SIZE} stocks · sorted by {sortKey} ({sortDir}).
            </p>
          </div>
          <DataBadge />
        </div>

        <div className="radar-controls">
          <label className="field field--inline fno-search">
            <span>Search</span>
            <input
              type="search"
              placeholder="Symbol, company or sector"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <label className="field field--inline">
            <span>Sector</span>
            <select value={sector} onChange={(event) => setSector(event.target.value)}>
              <option value="ALL">All sectors</option>
              {sectors.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label className="field field--inline">
            <span>Sort by</span>
            <select value={sortKey} onChange={(event) => handleSort(event.target.value as SortKey)}>
              <option value="changePct">Change %</option>
              <option value="ltp">LTP</option>
              <option value="volume">Volume</option>
              <option value="oiChangePct">OI change %</option>
              <option value="pcr">PCR</option>
              <option value="symbol">Symbol</option>
            </select>
          </label>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setSortDir((dir) => (dir === "asc" ? "desc" : "asc"))}
          >
            {sortDir === "desc" ? "↓ Descending" : "↑ Ascending"}
          </button>
          <Tabs
            ariaLabel="F&O view"
            active={view}
            onChange={setView}
            tabs={[
              { id: "table", label: "Table" },
              { id: "heatmap", label: "Heatmap" },
            ]}
          />
        </div>

        {filtered.length === 0 ? (
          <div className="empty-state">
            No F&amp;O stocks match “{query}”{sector !== "ALL" ? ` in ${sector}` : ""}. Clear the search or pick another
            sector.
          </div>
        ) : view === "table" ? (
          <DataTable
            columns={columns}
            rows={filtered}
            rowKey={(row) => row.symbol}
            minWidth={960}
            ariaLabel="F&O stocks"
          />
        ) : (
          <div className="heatmap heatmap--fno">
            {filtered.map((stock) => (
              <div
                key={stock.symbol}
                className="heat-tile heat-tile--compact"
                style={{ background: heatBackground(stock.changePct) }}
                title={`${stock.name} · ${formatINR(stock.ltp)} · ${formatSignedPct(stock.changePct)}`}
              >
                <span className="heat-tile__name">{stock.symbol}</span>
                <span className="heat-tile__value">{formatSignedPct(stock.changePct)}</span>
              </div>
            ))}
          </div>
        )}

        <FormulaNote
          label="Formulas"
          formula="Change % = (LTP − prev close) ÷ prev close × 100 · Buildup = price change vs OI change (Long/Short Buildup, Covering)"
          inputs={`Universe ${FNO_UNIVERSE_SIZE} stocks · filtered ${filtered.length} · sort ${sortKey} ${sortDir} · heat clamp ±3%`}
        />
      </section>
    </div>
  );
}
