import { useEffect, useMemo, useState } from "react";
import { IndexDropdown } from "../components/market/IndexDropdown";
import { DataBadge } from "../components/system/DataBadge";
import { FormulaNote } from "../components/system/FormulaNote";
import { Tabs } from "../components/system/Tabs";
import { INDICES, getExpiries, getIndexById } from "../data/indices";
import { generateOptionChain } from "../data/optionChain";
import { BUILDUP_META, classifyOptionBuildup, type BuildupType } from "../lib/buildup";
import { formatCompact, formatINR, formatSignedPct } from "../lib/format";
import { oiWalls, pcr } from "../lib/optionsMath";
import { useMarketStore } from "../store/useMarketStore";
import type { OptionChain } from "../types/options";

type RadarView = "buyer" | "seller";
type SideFilter = "ALL" | "CE" | "PE";

interface RadarRow {
  key: string;
  strike: number;
  side: "CE" | "PE";
  ltp: number;
  changePct: number;
  oi: number;
  changeOI: number;
  oiChangePct: number;
  buildup: BuildupType;
  distanceFromSpotPct: number;
}

const BUYER_TYPES: BuildupType[] = ["Long Buildup", "Short Covering"];
const SELLER_TYPES: BuildupType[] = ["Short Buildup", "Long Covering"];

export function OIRadarPage() {
  const selectedIndexId = useMarketStore((state) => state.selectedIndexId);
  const selectedExpiry = useMarketStore((state) => state.selectedExpiry);
  const setIndex = useMarketStore((state) => state.setIndex);
  const setExpiry = useMarketStore((state) => state.setExpiry);

  const index = getIndexById(selectedIndexId);
  const expiries = useMemo(() => getExpiries(index), [index]);
  const effectiveExpiry = expiries.find((option) => option.date === selectedExpiry) ?? expiries[0];

  const [chain, setChain] = useState<OptionChain>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<RadarView>("buyer");
  const [sideFilter, setSideFilter] = useState<SideFilter>("ALL");
  const [buildupFilter, setBuildupFilter] = useState<"ALL" | BuildupType>("ALL");
  const [minOiChange, setMinOiChange] = useState(0);
  const [strikeWindow, setStrikeWindow] = useState(6);

  useEffect(() => {
    setLoading(true);
    const timer = window.setTimeout(() => {
      setChain(effectiveExpiry ? generateOptionChain(index, effectiveExpiry.date) : []);
      setLoading(false);
    }, 240);
    return () => window.clearTimeout(timer);
  }, [index, effectiveExpiry]);

  const summary = useMemo(() => {
    if (!chain.length) return null;
    const totalCallOI = chain.reduce((sum, row) => sum + row.callOI, 0);
    const totalPutOI = chain.reduce((sum, row) => sum + row.putOI, 0);
    const totalCallChange = chain.reduce((sum, row) => sum + row.callChangeOI, 0);
    const totalPutChange = chain.reduce((sum, row) => sum + row.putChangeOI, 0);
    const walls = oiWalls(chain, 3);
    const rows: RadarRow[] = [];
    for (const row of chain) {
      const callOiChangePct = row.callOI ? (row.callChangeOI / row.callOI) * 100 : 0;
      const putOiChangePct = row.putOI ? (row.putChangeOI / row.putOI) * 100 : 0;
      rows.push({
        key: `${row.strike}-CE`,
        strike: row.strike,
        side: "CE",
        ltp: row.callLTP,
        changePct: row.callChangePct,
        oi: row.callOI,
        changeOI: row.callChangeOI,
        oiChangePct: callOiChangePct,
        buildup: classifyOptionBuildup(row.callChangePct, callOiChangePct),
        distanceFromSpotPct: ((row.strike - index.spot) / index.spot) * 100,
      });
      rows.push({
        key: `${row.strike}-PE`,
        strike: row.strike,
        side: "PE",
        ltp: row.putLTP,
        changePct: row.putChangePct,
        oi: row.putOI,
        changeOI: row.putChangeOI,
        oiChangePct: putOiChangePct,
        buildup: classifyOptionBuildup(row.putChangePct, putOiChangePct),
        distanceFromSpotPct: ((row.strike - index.spot) / index.spot) * 100,
      });
    }
    return {
      totalCallOI,
      totalPutOI,
      totalCallChange,
      totalPutChange,
      pcrValue: pcr(totalPutOI, totalCallOI),
      walls,
      rows,
    };
  }, [chain, index.spot]);

  const visibleRows = useMemo(() => {
    if (!summary) return [];
    const viewTypes = view === "buyer" ? BUYER_TYPES : SELLER_TYPES;
    return summary.rows
      .filter((row) => Math.abs(row.strike - index.spot) <= strikeWindow * index.strikeStep)
      .filter((row) => (sideFilter === "ALL" ? true : row.side === sideFilter))
      .filter((row) => (buildupFilter === "ALL" ? viewTypes.includes(row.buildup) : row.buildup === buildupFilter))
      .filter((row) => Math.abs(row.oiChangePct) >= minOiChange)
      .sort((a, b) => {
        if (a.strike !== b.strike) return a.strike - b.strike;
        return a.side === "CE" ? -1 : 1;
      });
  }, [summary, view, sideFilter, buildupFilter, minOiChange, strikeWindow, index.spot, index.strikeStep]);

  const counts = useMemo(() => {
    const base: Record<BuildupType, number> = {
      "Long Buildup": 0,
      "Short Buildup": 0,
      "Long Covering": 0,
      "Short Covering": 0,
      Neutral: 0,
    };
    if (summary) {
      for (const row of summary.rows) base[row.buildup] += 1;
    }
    return base;
  }, [summary]);

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <div className="eyebrow">Options Radar · Issue #1</div>
          <h1>Options OI Radar</h1>
          <p className="page-subtitle">
            Buyer and seller buildup radar for {index.name}. Classification uses simulated premium change and OI change
            per strike; every row shows its inputs.
          </p>
        </div>
        <div className="page-header__right">
          <DataBadge />
          <IndexDropdown indices={INDICES} selectedId={selectedIndexId} onSelect={setIndex} />
        </div>
      </header>

      <div className="expiry-toolbar">
        <div className="expiry-chips" role="group" aria-label="Select expiry">
          {expiries.map((option) => {
            const active = effectiveExpiry?.date === option.date;
            return (
              <button
                key={option.date}
                type="button"
                className={`expiry-chip${active ? " expiry-chip--active" : ""}`}
                aria-pressed={active}
                onClick={() => setExpiry(option.date)}
              >
                <span className="expiry-chip__label">
                  {option.label}
                  {option.dte === 0 ? <span className="pill pill--warn expiry-chip__tag">0 DTE</span> : null}
                </span>
                <span className="expiry-chip__meta">
                  {option.dte === 0 ? "Expires today" : `${option.dte}d to expiry`}
                </span>
              </button>
            );
          })}
        </div>
        <div className="spot-chip">
          <span className="spot-chip__label">{index.shortName} spot</span>
          <span className="spot-chip__value">{formatINR(index.spot)}</span>
        </div>
      </div>

      {loading ? (
        <div aria-busy="true" aria-live="polite">
          <div className="skeleton-grid">
            <div className="skeleton-card" />
            <div className="skeleton-card" />
            <div className="skeleton-card skeleton-card--wide" />
          </div>
          <p className="loading-caption">Loading simulated OI radar for {index.name}…</p>
        </div>
      ) : null}

      {!loading && summary ? (
        <>
          <div className="stat-grid">
            <div className="card stat-card">
              <div className="stat-label">PCR (OI)</div>
              <div className="stat-value">{summary.pcrValue.toFixed(2)}</div>
              <div className="stat-hint">
                Put OI {formatCompact(summary.totalPutOI)} ÷ Call OI {formatCompact(summary.totalCallOI)}
              </div>
            </div>
            <div className="card stat-card">
              <div className="stat-label">Call OI change</div>
              <div className={`stat-value ${summary.totalCallChange >= 0 ? "text-up" : "text-down"}`}>
                {summary.totalCallChange >= 0 ? "+" : ""}
                {formatCompact(summary.totalCallChange)}
              </div>
              <div className="stat-hint">Net change across chain</div>
            </div>
            <div className="card stat-card">
              <div className="stat-label">Put OI change</div>
              <div className={`stat-value ${summary.totalPutChange >= 0 ? "text-up" : "text-down"}`}>
                {summary.totalPutChange >= 0 ? "+" : ""}
                {formatCompact(summary.totalPutChange)}
              </div>
              <div className="stat-hint">Net change across chain</div>
            </div>
            <div className="card stat-card">
              <div className="stat-label">Top call wall</div>
              <div className="stat-value stat-value--sm">{formatINR(summary.walls.callWalls[0]?.strike ?? 0)}</div>
              <div className="stat-hint">{formatCompact(summary.walls.callWalls[0]?.oi ?? 0)} call OI</div>
            </div>
            <div className="card stat-card">
              <div className="stat-label">Top put wall</div>
              <div className="stat-value stat-value--sm">{formatINR(summary.walls.putWalls[0]?.strike ?? 0)}</div>
              <div className="stat-hint">{formatCompact(summary.walls.putWalls[0]?.oi ?? 0)} put OI</div>
            </div>
          </div>

          <div className="grid-2">
            <section className="card">
              <div className="card__header">
                <div>
                  <h2>OI Walls</h2>
                  <p className="card__subtitle">Top three strikes by option open interest.</p>
                </div>
                <DataBadge />
              </div>
              <div className="pressure-grid">
                <div className="pressure-panel">
                  <div className="pressure-panel__label">
                    Call walls (resistance) <span className="pill pill--neutral">CE</span>
                  </div>
                  <ul className="wall-list">
                    {summary.walls.callWalls.map((wall) => (
                      <li key={wall.strike}>
                        <span>{formatINR(wall.strike)}</span>
                        <span>{formatCompact(wall.oi)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="pressure-panel">
                  <div className="pressure-panel__label">
                    Put walls (support) <span className="pill pill--neutral">PE</span>
                  </div>
                  <ul className="wall-list">
                    {summary.walls.putWalls.map((wall) => (
                      <li key={wall.strike}>
                        <span>{formatINR(wall.strike)}</span>
                        <span>{formatCompact(wall.oi)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <FormulaNote
                label="Walls formula"
                formula="OI wall = strike with highest call OI (resistance) / highest put OI (support)"
                inputs={`Call walls: ${summary.walls.callWalls.map((w) => `${w.strike} (${formatCompact(w.oi)})`).join(", ")} · Put walls: ${summary.walls.putWalls.map((w) => `${w.strike} (${formatCompact(w.oi)})`).join(", ")}`}
              />
            </section>

            <section className="card">
              <div className="card__header">
                <div>
                  <h2>Buildup Mix</h2>
                  <p className="card__subtitle">Strike-side rows classified across the whole chain.</p>
                </div>
                <DataBadge />
              </div>
              <div className="buildup-legend">
                {(Object.keys(counts) as BuildupType[]).map((type) => {
                  const meta = BUILDUP_META[type];
                  return (
                    <div
                      key={type}
                      className="buildup-chip"
                      style={{ borderColor: `${meta.color}55`, background: `${meta.color}1a` }}
                    >
                      <span className="buildup-chip__dot" style={{ background: meta.color }} />
                      <span className="buildup-chip__label">{type}</span>
                      <span className="buildup-chip__count">{counts[type]}</span>
                    </div>
                  );
                })}
              </div>
              <FormulaNote
                label="Classification formula"
                formula="Long Buildup = price ↑ & OI ↑ · Short Buildup = price ↓ & OI ↑ · Long Covering = price ↓ & OI ↓ · Short Covering = price ↑ & OI ↓"
                inputs="Thresholds: price change ±0.05%, OI change ±0.50%. Rows within thresholds are Neutral."
              />
            </section>
          </div>

          <section className="card">
            <div className="card__header">
              <div>
                <h2>Strike Radar</h2>
                <p className="card__subtitle">
                  Background colour follows the buildup regime. Switch views to see where buyers or writers are active.
                </p>
              </div>
              <DataBadge />
            </div>

            <div className="radar-controls">
              <Tabs
                ariaLabel="Radar view"
                active={view}
                onChange={(next) => {
                  setView(next);
                  setBuildupFilter("ALL");
                }}
                tabs={[
                  { id: "buyer", label: "Buyer view", count: counts["Long Buildup"] + counts["Short Covering"] },
                  { id: "seller", label: "Seller view", count: counts["Short Buildup"] + counts["Long Covering"] },
                ]}
              />
              <label className="field field--inline">
                <span>Buildup</span>
                <select value={buildupFilter} onChange={(event) => setBuildupFilter(event.target.value as "ALL" | BuildupType)}>
                  <option value="ALL">{view === "buyer" ? "Buyer active (2)" : "Seller active (2)"}</option>
                  <option value="Long Buildup">Long Buildup</option>
                  <option value="Short Buildup">Short Buildup</option>
                  <option value="Long Covering">Long Covering</option>
                  <option value="Short Covering">Short Covering</option>
                  <option value="Neutral">Neutral</option>
                </select>
              </label>
              <label className="field field--inline">
                <span>Side</span>
                <select value={sideFilter} onChange={(event) => setSideFilter(event.target.value as SideFilter)}>
                  <option value="ALL">Call + Put</option>
                  <option value="CE">Calls only</option>
                  <option value="PE">Puts only</option>
                </select>
              </label>
              <label className="field field--inline">
                <span>Min |OI Δ| %</span>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step={0.5}
                  value={minOiChange}
                  onChange={(event) => setMinOiChange(Math.max(0, Number(event.target.value) || 0))}
                />
              </label>
              <label className="field field--inline">
                <span>Strike window ±</span>
                <select value={strikeWindow} onChange={(event) => setStrikeWindow(Number(event.target.value))}>
                  {[2, 4, 6, 8, 10].map((count) => (
                    <option key={count} value={count}>
                      {count} strikes
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {visibleRows.length ? (
              <div className="radar-grid">
                {visibleRows.map((row) => {
                  const meta = BUILDUP_META[row.buildup];
                  const isAtm = Math.abs(row.strike - index.spot) <= index.strikeStep / 2;
                  return (
                    <article
                      key={row.key}
                      className={`radar-tile${isAtm ? " radar-tile--atm" : ""}`}
                      style={{
                        background: `linear-gradient(160deg, ${meta.color}33, rgba(16, 26, 46, 0.9) 65%)`,
                        borderColor: `${meta.color}66`,
                      }}
                    >
                      <header className="radar-tile__head">
                        <span className="radar-tile__strike">{formatINR(row.strike)}</span>
                        <span className={`pill ${row.side === "CE" ? "pill--info" : "pill--warn"}`}>
                          {row.side === "CE" ? "CALL" : "PUT"}
                        </span>
                      </header>
                      <div className="radar-tile__badge" style={{ color: meta.color }}>
                        <span className="buildup-chip__dot" style={{ background: meta.color }} />
                        {row.buildup}
                      </div>
                      <dl className="radar-tile__metrics">
                        <div>
                          <dt>Premium</dt>
                          <dd>{formatINR(row.ltp)}</dd>
                        </div>
                        <div>
                          <dt>Premium Δ</dt>
                          <dd className={row.changePct >= 0 ? "text-up" : "text-down"}>{formatSignedPct(row.changePct)}</dd>
                        </div>
                        <div>
                          <dt>OI</dt>
                          <dd>{formatCompact(row.oi)}</dd>
                        </div>
                        <div>
                          <dt>OI Δ</dt>
                          <dd className={row.oiChangePct >= 0 ? "text-up" : "text-down"}>{formatSignedPct(row.oiChangePct)}</dd>
                        </div>
                      </dl>
                      <p className="radar-tile__inputs">
                        Inputs: premium {formatSignedPct(row.changePct)} · OI {formatSignedPct(row.oiChangePct)} ·{" "}
                        {formatSignedPct(row.distanceFromSpotPct)} from spot
                      </p>
                      <p className="radar-tile__desc">{meta.description}</p>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="empty-state">
                No strike-side rows match the current filters. Widen the strike window, lower the minimum OI change, or
                switch to the other view.
              </div>
            )}
          </section>
        </>
      ) : null}

      {!loading && !summary ? (
        <section className="card">
          <div className="empty-state">No option chain data available for this expiry.</div>
        </section>
      ) : null}
    </div>
  );
}
