import { useMemo } from "react";
import { DataBadge } from "../components/system/DataBadge";
import { DataTable, type DataColumn } from "../components/system/DataTable";
import { FormulaNote } from "../components/system/FormulaNote";
import { StatusDot } from "../components/system/StatusDot";
import { INDICES, getExpiries, getIndexById, indexChangePct } from "../data/indices";
import { FNO_STOCKS } from "../data/fnoStocks";
import { GLOBAL_INDICES, MONEY_FLOW } from "../data/market";
import { formatCompact, formatINR, formatSignedPct } from "../lib/format";
import { useMarketStore } from "../store/useMarketStore";
import type { MoneyFlowRow } from "../types/market";

function heatBackground(changePct: number): string {
  const clamped = Math.max(-3, Math.min(3, changePct));
  const alpha = 0.12 + (Math.abs(clamped) / 3) * 0.5;
  return clamped >= 0
    ? `rgba(52, 211, 153, ${alpha.toFixed(2)})`
    : `rgba(248, 113, 113, ${alpha.toFixed(2)})`;
}

function formatCr(value: number): string {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}₹${Math.abs(value).toFixed(1)} Cr`;
}

interface OrderBlockRow {
  key: string;
  instrument: string;
  kind: "Bullish OB" | "Bearish OB";
  zoneLow: number;
  zoneHigh: number;
  strength: number;
  status: "Fresh" | "Tested" | "Mitigated";
  ltp: number;
  distancePct: number;
}

export function DashboardPage() {
  const setPage = useMarketStore((state) => state.setPage);
  const setIndex = useMarketStore((state) => state.setIndex);
  const selectedIndexId = useMarketStore((state) => state.selectedIndexId);

  const breadth = useMemo(() => {
    const bulls = FNO_STOCKS.filter((stock) => stock.changePct > 0).length;
    const bears = FNO_STOCKS.filter((stock) => stock.changePct < 0).length;
    const flat = FNO_STOCKS.length - bulls - bears;
    const avgChange = FNO_STOCKS.reduce((sum, stock) => sum + stock.changePct, 0) / FNO_STOCKS.length;
    return { bulls, bears, flat, avgChange, total: FNO_STOCKS.length };
  }, []);

  const sectorHeat = useMemo(() => {
    const groups = new Map<string, { sum: number; count: number; advancers: number }>();
    for (const stock of FNO_STOCKS) {
      const entry = groups.get(stock.sector) ?? { sum: 0, count: 0, advancers: 0 };
      entry.sum += stock.changePct;
      entry.count += 1;
      if (stock.changePct > 0) entry.advancers += 1;
      groups.set(stock.sector, entry);
    }
    return Array.from(groups.entries())
      .map(([sector, value]) => ({
        sector,
        avgChange: value.sum / value.count,
        count: value.count,
        advancers: value.advancers,
      }))
      .sort((a, b) => b.avgChange - a.avgChange);
  }, []);

  const topMovers = useMemo(
    () => [...FNO_STOCKS].sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct)).slice(0, 12),
    [],
  );

  const moneyFlowColumns: Array<DataColumn<MoneyFlowRow>> = [
    {
      key: "label",
      label: "Participant",
      align: "left",
      render: (row) => <strong>{row.label}</strong>,
    },
    {
      key: "cash",
      label: "Cash (₹ Cr)",
      render: (row) => <span className={row.cash >= 0 ? "text-up" : "text-down"}>{formatCr(row.cash)}</span>,
    },
    {
      key: "futures",
      label: "Futures (₹ Cr)",
      render: (row) => <span className={row.futures >= 0 ? "text-up" : "text-down"}>{formatCr(row.futures)}</span>,
    },
    {
      key: "options",
      label: "Options (₹ Cr)",
      render: (row) => <span className={row.options >= 0 ? "text-up" : "text-down"}>{formatCr(row.options)}</span>,
    },
  ];

  const orderBlocks = useMemo<OrderBlockRow[]>(() => {
    const rows: OrderBlockRow[] = [];
    const pushBlock = (
      instrument: string,
      ltp: number,
      changePct: number,
      seed: number,
      oiChangePct: number,
    ) => {
      const bullish = changePct >= 0;
      const width = ltp * 0.006;
      const mid = bullish ? ltp - width * 0.6 : ltp + width * 0.6;
      const zoneLow = Number((mid - width / 2).toFixed(2));
      const zoneHigh = Number((mid + width / 2).toFixed(2));
      const strength = Math.max(45, Math.min(96, Math.round(58 + Math.abs(changePct) * 9 + (seed % 17))));
      const status: OrderBlockRow["status"] = Math.abs(oiChangePct) > 3 ? "Fresh" : Math.abs(changePct) > 1.5 ? "Tested" : "Mitigated";
      const zoneMid = (zoneLow + zoneHigh) / 2;
      rows.push({
        key: `${instrument}-${bullish ? "bull" : "bear"}`,
        instrument,
        kind: bullish ? "Bullish OB" : "Bearish OB",
        zoneLow,
        zoneHigh,
        strength,
        status,
        ltp,
        distancePct: ((ltp - zoneMid) / zoneMid) * 100,
      });
    };
    const index = getIndexById(selectedIndexId);
    const indexChange = indexChangePct(index);
    pushBlock(index.name, index.spot, indexChange, Math.round(index.spot) % 13, indexChange * 4);
    for (const stock of topMovers.slice(0, 7)) {
      pushBlock(stock.symbol, stock.ltp, stock.changePct, stock.volume % 17, stock.oiChangePct);
    }
    return rows;
  }, [selectedIndexId, topMovers]);

  const orderBlockColumns: Array<DataColumn<OrderBlockRow>> = [
    {
      key: "instrument",
      label: "Instrument",
      align: "left",
      render: (row) => (
        <span className="fno-symbol">
          <strong>{row.instrument}</strong>
          <span>LTP {formatINR(row.ltp)}</span>
        </span>
      ),
    },
    {
      key: "kind",
      label: "Block",
      render: (row) => (
        <span className={`pill ${row.kind === "Bullish OB" ? "pill--up" : "pill--down"}`}>{row.kind}</span>
      ),
    },
    {
      key: "zone",
      label: "Zone (low – high)",
      render: (row) => `${formatINR(row.zoneLow)} – ${formatINR(row.zoneHigh)}`,
    },
    { key: "strength", label: "Strength", render: (row) => `${row.strength}/100` },
    {
      key: "status",
      label: "Status",
      render: (row) => (
        <span className={`pill ${row.status === "Fresh" ? "pill--info" : row.status === "Tested" ? "pill--warn" : "pill--neutral"}`}>
          {row.status}
        </span>
      ),
    },
    {
      key: "distance",
      label: "LTP vs zone",
      render: (row) => (
        <span className={row.distancePct >= 0 ? "text-up" : "text-down"}>{formatSignedPct(row.distancePct)}</span>
      ),
    },
  ];

  const bullPct = breadth.total ? (breadth.bulls / breadth.total) * 100 : 0;

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <div className="eyebrow">Dashboard · Issue #1</div>
          <h1>Market Dashboard</h1>
          <p className="page-subtitle">
            Indian indices, F&amp;O breadth, sector and global heatmaps, and participant money flow. Every number is
            simulated until the live broker feed and NSE Data Vault are connected.
          </p>
        </div>
        <div className="page-header__right page-header__right--status">
          <StatusDot />
        </div>
      </header>

      <section className="card">
        <div className="card__header">
          <div>
            <h2>Indian Indices</h2>
            <p className="card__subtitle">Select an index to open its Expiry Day desk.</p>
          </div>
          <DataBadge />
        </div>
        <div className="index-card-grid">
          {INDICES.map((index) => {
            const changePct = indexChangePct(index);
            const expiry = getExpiries(index, 1)[0];
            return (
              <button
                key={index.id}
                type="button"
                className="index-card"
                onClick={() => {
                  setIndex(index.id);
                  setPage("expiry");
                }}
              >
                <span className="index-card__top">
                  <span className="index-card__name">{index.name}</span>
                  <span className="pill pill--neutral">{index.exchange}</span>
                </span>
                <span className="index-card__value">{formatINR(index.spot)}</span>
                <span className="index-card__meta">
                  <span className={changePct >= 0 ? "text-up" : "text-down"}>{formatSignedPct(changePct)}</span>
                  <span>Lot {index.lotSize}</span>
                </span>
                <span className="index-card__expiry">
                  {expiry ? `${expiry.label} · ${expiry.dte === 0 ? "0 DTE" : `${expiry.dte}d`}` : "Expiry calendar pending"}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid-2">
        <section className="card">
          <div className="card__header">
            <div>
              <h2>Bulls vs Bears</h2>
              <p className="card__subtitle">Advance / decline breadth across the {breadth.total}-stock F&amp;O universe.</p>
            </div>
            <DataBadge />
          </div>
          <div className="breadth">
            <div className="breadth__counts">
              <div>
                <div className="stat-label">Bulls</div>
                <div className="stat-value text-up">{breadth.bulls}</div>
              </div>
              <div>
                <div className="stat-label">Flat</div>
                <div className="stat-value">{breadth.flat}</div>
              </div>
              <div>
                <div className="stat-label">Bears</div>
                <div className="stat-value text-down">{breadth.bears}</div>
              </div>
            </div>
            <div className="breadth__bar" role="img" aria-label={`${breadth.bulls} bulls vs ${breadth.bears} bears`}>
              <div className="breadth__bulls" style={{ width: `${bullPct.toFixed(1)}%` }} />
            </div>
            <div className="breadth__labels">
              <span className="text-up">{bullPct.toFixed(1)}% advancing</span>
              <span className="text-down">{(100 - bullPct).toFixed(1)}% declining / flat</span>
            </div>
          </div>
          <FormulaNote
            label="Breadth formula"
            formula="Bulls = count(change% > 0) · Bears = count(change% < 0) · Flat = remainder"
            inputs={`Universe ${breadth.total} · average change ${formatSignedPct(breadth.avgChange)} · bulls ${breadth.bulls} · bears ${breadth.bears} · flat ${breadth.flat}`}
          />
        </section>

        <section className="card">
          <div className="card__header">
            <div>
              <h2>Global Indices Heatmap</h2>
              <p className="card__subtitle">Overnight and concurrent global benchmarks. Simulated quotes.</p>
            </div>
            <DataBadge />
          </div>
          <div className="heatmap heatmap--global">
            {GLOBAL_INDICES.map((item) => (
              <div
                key={item.id}
                className="heat-tile"
                style={{ background: heatBackground(item.changePct) }}
                title={`${item.name}: ${formatSignedPct(item.changePct)}`}
              >
                <span className="heat-tile__name">{item.name}</span>
                <span className="heat-tile__value">{formatINR(item.value)}</span>
                <span className="heat-tile__change">{formatSignedPct(item.changePct)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="card">
        <div className="card__header">
          <div>
            <h2>Sector Heatmap</h2>
            <p className="card__subtitle">
              Average change of F&amp;O stocks per sector. Colour intensity scales with move size (clamped at ±3%).
            </p>
          </div>
          <DataBadge />
        </div>
        <div className="heatmap heatmap--sector">
          {sectorHeat.map((item) => (
            <div
              key={item.sector}
              className="heat-tile heat-tile--tall"
              style={{ background: heatBackground(item.avgChange) }}
            >
              <span className="heat-tile__name">{item.sector}</span>
              <span className="heat-tile__value">{formatSignedPct(item.avgChange)}</span>
              <span className="heat-tile__change">
                {item.advancers}/{item.count} advancing
              </span>
            </div>
          ))}
        </div>
      </section>

      <div className="grid-2">
        <section className="card">
          <div className="card__header">
            <div>
              <h2>Top Movers (F&amp;O)</h2>
              <p className="card__subtitle">Largest absolute moves in the simulated F&amp;O universe.</p>
            </div>
            <DataBadge />
          </div>
          <div className="mover-list">
            {topMovers.map((stock) => (
              <div key={stock.symbol} className="mover-row">
                <div>
                  <div className="mover-row__symbol">{stock.symbol}</div>
                  <div className="mover-row__meta">{stock.sector}</div>
                </div>
                <div className="mover-row__right">
                  <div>{formatINR(stock.ltp)}</div>
                  <div className={stock.changePct >= 0 ? "text-up" : "text-down"}>{formatSignedPct(stock.changePct)}</div>
                </div>
                <div className="mover-row__oi">
                  <span className="stat-label">OI chg</span>
                  <span className={stock.oiChangePct >= 0 ? "text-up" : "text-down"}>
                    {formatSignedPct(stock.oiChangePct)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="card__header">
            <div>
              <h2>Money Flow</h2>
              <p className="card__subtitle">Participant-wise net flows in ₹ crore across cash, futures and options.</p>
            </div>
            <DataBadge />
          </div>
          <DataTable
            columns={moneyFlowColumns}
            rows={MONEY_FLOW}
            rowKey={(row) => row.category}
            minWidth={460}
            ariaLabel="Participant money flow"
          />
          <p className="card__footnote">
            Simulated participant flows · total cash net{" "}
            {formatCr(MONEY_FLOW.reduce((sum, row) => sum + row.cash, 0))} · open interest notional{" "}
            {formatCompact(1_250_000)} contracts.
          </p>
        </section>
      </div>

      <section className="card">
        <div className="card__header">
          <div>
            <h2>Order Blocks</h2>
            <p className="card__subtitle">
              Simulated supply/demand zones for {getIndexById(selectedIndexId).name} and the most active F&amp;O movers.
              Bullish OB = last demand zone before an up-move; Bearish OB = last supply zone before a down-move.
            </p>
          </div>
          <DataBadge />
        </div>
        <DataTable
          columns={orderBlockColumns}
          rows={orderBlocks}
          rowKey={(row) => row.key}
          minWidth={760}
          ariaLabel="Simulated order blocks"
        />
        <FormulaNote
          label="Order block inputs"
          formula="Zone midpoint = LTP − 0.6×width (bullish) or LTP + 0.6×width (bearish), width = 0.6% of LTP · Strength = 58 + |change%|×9 + deterministic seed term (clamped 45–96) · Status: Fresh if |OI Δ%| > 3, Tested if |change%| > 1.5, else Mitigated"
          inputs={`Selected index ${getIndexById(selectedIndexId).name} spot ${formatINR(getIndexById(selectedIndexId).spot)} · ${topMovers.slice(0, 7).map((s) => s.symbol).join(", ")}`}
        />
        <p className="card__footnote">
          Simulated structure zones for practice only — derived deterministically from the simulated quote set, not from
          real order-book or tick data.
        </p>
      </section>
    </div>
  );
}
