import { useEffect, useMemo, useState } from "react";
import { IndexDropdown } from "../components/market/IndexDropdown";
import { DataBadge } from "../components/system/DataBadge";
import { DataTable, type DataColumn } from "../components/system/DataTable";
import { FormulaNote } from "../components/system/FormulaNote";
import { StatusDot } from "../components/system/StatusDot";
import { Tabs } from "../components/system/Tabs";
import { ALL_INSTRUMENTS, getExpiries, getIndexById } from "../data/indices";
import { generateOptionChain } from "../data/optionChain";
import { BUILDUP_META, classifyOptionBuildup, type BuildupType } from "../lib/buildup";
import { formatCompact, formatINR, formatSignedPct } from "../lib/format";
import { atmStrike, maxPain, oiWalls, pcr, riskReward } from "../lib/optionsMath";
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
  const setExpiry = useMarketStore((state) => state.setExpiry);
  const setIndex = useMarketStore((state) => state.setIndex);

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

  const smartStrike = useMemo(() => {
    if (!chain.length || !summary) return null;
    const maxPainStrike = maxPain(chain);
    const atm = atmStrike(chain, index.spot);
    const pcrValue = summary.pcrValue;
    const bias = pcrValue > 1.15 ? "Bullish" : pcrValue < 0.85 ? "Bearish" : "Range";
    const step = index.strikeStep;
    const buyerSide: "CE" | "PE" = bias === "Bearish" ? "PE" : "CE";
    const sellerSide: "CE" | "PE" = bias === "Bullish" ? "PE" : "CE";
    const strike =
      view === "buyer"
        ? bias === "Bullish"
          ? atm + step
          : bias === "Bearish"
            ? atm - step
            : atm
        : bias === "Bullish"
          ? Math.max(atm + step, summary.walls.callWalls[0]?.strike ?? atm + step)
          : bias === "Bearish"
            ? Math.min(atm - step, summary.walls.putWalls[0]?.strike ?? atm - step)
            : atm;
    const row = chain.find((item) => item.strike === strike) ?? chain.reduce((best, item) =>
      Math.abs(item.strike - index.spot) < Math.abs(best.strike - index.spot) ? item : best,
    );
    const side: "CE" | "PE" = view === "buyer" ? buyerSide : sellerSide;
    const ltp = side === "CE" ? row.callLTP : row.putLTP;
    const stop = Number((ltp * (view === "buyer" ? 0.6 : 1.5)).toFixed(2));
    const target = Number((ltp * (view === "buyer" ? 1.8 : 1.25)).toFixed(2));
    const rr = riskReward(ltp, stop, target);
    const biasReason =
      bias === "Bullish"
        ? `PCR ${pcrValue.toFixed(2)} > 1.15 (put writers dominant)`
        : bias === "Bearish"
          ? `PCR ${pcrValue.toFixed(2)} < 0.85 (call writers dominant)`
          : `PCR ${pcrValue.toFixed(2)} in 0.85–1.15 (range)`;
    const reason =
      view === "buyer"
        ? `${bias} bias: ${biasReason}. Buy ${side} ${strike} on a retest with spot ${formatINR(index.spot)} vs max pain ${formatINR(maxPainStrike)}; invalidation below the zone.`
        : `${bias} bias: ${biasReason}. Sell ${side} ${strike} into the OI wall with max pain ${formatINR(maxPainStrike)} as the pin target; exit on a 15m close beyond the wall.`;
    return {
      view,
      bias,
      side,
      strike,
      ltp,
      stop,
      target,
      rr: rr.rr,
      winRateNeeded: rr.winRateNeeded,
      maxPainStrike,
      atm,
      reason,
      inputs: `View ${view} · spot ${formatINR(index.spot)} · ATM ${formatINR(atm)} · max pain ${formatINR(maxPainStrike)} · PCR ${pcrValue.toFixed(2)} · call wall ${formatINR(summary.walls.callWalls[0]?.strike ?? 0)} · put wall ${formatINR(summary.walls.putWalls[0]?.strike ?? 0)} · LTP ${formatINR(ltp)}`,
    };
  }, [chain, summary, index.spot, index.strikeStep, view]);

  type ChainTableRow = { strike: number; ce?: RadarRow; pe?: RadarRow };
  const buildupCell = (side?: RadarRow) =>
    side ? (
      <span
        className="pill"
        style={{
          background: `${BUILDUP_META[side.buildup].color}22`,
          color: BUILDUP_META[side.buildup].color,
          border: `1px solid ${BUILDUP_META[side.buildup].color}55`,
        }}
      >
        {side.buildup}
      </span>
    ) : (
      "—"
    );
  const chainColumns: Array<DataColumn<ChainTableRow>> = [
    {
      key: "strike",
      label: "Strike",
      align: "left",
      render: (row) => (
        <span className="fno-symbol">
          <strong>{formatINR(row.strike)}</strong>
          <span>{Math.abs(row.strike - index.spot) <= index.strikeStep / 2 ? "ATM" : row.strike < index.spot ? "ITM PE / OTM CE" : "OTM PE / ITM CE"}</span>
        </span>
      ),
    },
    { key: "ceLtp", label: "CE LTP", render: (row) => (row.ce ? formatINR(row.ce.ltp) : "—") },
    {
      key: "ceChg",
      label: "CE Δ%",
      render: (row) => (row.ce ? <span className={row.ce.changePct >= 0 ? "text-up" : "text-down"}>{formatSignedPct(row.ce.changePct)}</span> : "—"),
    },
    { key: "ceOi", label: "CE OI", render: (row) => (row.ce ? formatCompact(row.ce.oi) : "—") },
    {
      key: "ceOiChg",
      label: "CE OI Δ%",
      render: (row) => (row.ce ? <span className={row.ce.oiChangePct >= 0 ? "text-up" : "text-down"}>{formatSignedPct(row.ce.oiChangePct)}</span> : "—"),
    },
    { key: "ceBuildup", label: "CE Buildup", render: (row) => buildupCell(row.ce) },
    { key: "peLtp", label: "PE LTP", render: (row) => (row.pe ? formatINR(row.pe.ltp) : "—") },
    {
      key: "peChg",
      label: "PE Δ%",
      render: (row) => (row.pe ? <span className={row.pe.changePct >= 0 ? "text-up" : "text-down"}>{formatSignedPct(row.pe.changePct)}</span> : "—"),
    },
    { key: "peOi", label: "PE OI", render: (row) => (row.pe ? formatCompact(row.pe.oi) : "—") },
    {
      key: "peOiChg",
      label: "PE OI Δ%",
      render: (row) => (row.pe ? <span className={row.pe.oiChangePct >= 0 ? "text-up" : "text-down"}>{formatSignedPct(row.pe.oiChangePct)}</span> : "—"),
    },
    { key: "peBuildup", label: "PE Buildup", render: (row) => buildupCell(row.pe) },
  ];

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
          <IndexDropdown indices={ALL_INSTRUMENTS} selectedId={selectedIndexId} onSelect={setIndex} compact />
          <StatusDot />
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
                <h2>Smart Strike</h2>
                <p className="card__subtitle">
                  Suggested strike for the active {view} view from PCR bias, max pain, OI walls and the ATM strike.
                  Simulated chain inputs; educational only.
                </p>
              </div>
              <DataBadge />
            </div>
            {smartStrike ? (
              <>
                <div className="stat-grid stat-grid--four">
                  <div className="stat-card stat-card--bare">
                    <div className="stat-label">Smart strike ({smartStrike.view})</div>
                    <div className="stat-value stat-value--sm">
                      {smartStrike.strike} {smartStrike.side}
                    </div>
                    <div className="stat-hint">
                      {smartStrike.bias} bias · LTP {formatINR(smartStrike.ltp)}
                    </div>
                  </div>
                  <div className="stat-card stat-card--bare">
                    <div className="stat-label">Stop loss</div>
                    <div className="stat-value stat-value--sm text-down">{formatINR(smartStrike.stop)}</div>
                    <div className="stat-hint">Premium stop</div>
                  </div>
                  <div className="stat-card stat-card--bare">
                    <div className="stat-label">Target</div>
                    <div className="stat-value stat-value--sm text-up">{formatINR(smartStrike.target)}</div>
                    <div className="stat-hint">Premium target</div>
                  </div>
                  <div className="stat-card stat-card--bare">
                    <div className="stat-label">R:R</div>
                    <div className="stat-value stat-value--sm">{smartStrike.rr.toFixed(2)}</div>
                    <div className="stat-hint">Win rate needed {smartStrike.winRateNeeded.toFixed(1)}%</div>
                  </div>
                </div>
                <ul className="reason-list">
                  <li>{smartStrike.reason}</li>
                  <li>
                    Max pain {formatINR(smartStrike.maxPainStrike)} · ATM {formatINR(smartStrike.atm)} · top call wall{" "}
                    {formatINR(summary.walls.callWalls[0]?.strike ?? 0)} · top put wall{" "}
                    {formatINR(summary.walls.putWalls[0]?.strike ?? 0)}
                  </li>
                </ul>
                <FormulaNote
                  label="Smart Strike inputs"
                  formula="Bias = PCR > 1.15 Bullish / PCR < 0.85 Bearish / else Range · buyer strike = ATM ± 1 step in bias direction · seller strike = nearest OI wall · premium SL 40% (buyer) or 50% (seller) · target 80% (buyer) or 25% (seller)"
                  inputs={smartStrike.inputs}
                />
              </>
            ) : (
              <div className="empty-state">No chain data to compute a Smart Strike.</div>
            )}
          </section>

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

          <section className="card">
            <div className="card__header">
              <div>
                <h2>Full Option Chain · {index.name}</h2>
                <p className="card__subtitle">
                  Every strike with call and put LTP, OI, OI change and buildup classification. Row colours follow the
                  buildup regime.
                </p>
              </div>
              <DataBadge />
            </div>
            <DataTable
              columns={chainColumns}
              rows={chain.map((row) => {
                const ce = summary.rows.find((item) => item.strike === row.strike && item.side === "CE");
                const pe = summary.rows.find((item) => item.strike === row.strike && item.side === "PE");
                return { strike: row.strike, ce, pe };
              })}
              rowKey={(row) => String(row.strike)}
              rowClassName={(row) => (Math.abs(row.strike - index.spot) <= index.strikeStep / 2 ? "row-atm" : "")}
              minWidth={1120}
              ariaLabel="Full option chain"
            />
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
