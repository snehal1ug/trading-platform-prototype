import { useEffect, useMemo, useState } from "react";
import { MaxPainGauge } from "../components/expiry/MaxPainGauge";
import { PivotChart } from "../components/expiry/PivotChart";
import { RiskRewardCard } from "../components/expiry/RiskRewardCard";
import { StraddleStrangleCard } from "../components/expiry/StraddleStrangleCard";
import { IndexDropdown } from "../components/market/IndexDropdown";
import { DataBadge } from "../components/system/DataBadge";
import { INDICES, getExpiries, getIndexById } from "../data/indices";
import { generateOptionChain } from "../data/optionChain";
import { formatCompact, formatINR, formatSignedPct } from "../lib/format";
import { maxPain, pcr, pivots } from "../lib/optionsMath";
import { useMarketStore } from "../store/useMarketStore";
import type { OptionChain } from "../types/options";

type LoadStatus = "loading" | "ready" | "error";

const CHAIN_DISPLAY_RADIUS = 4;

export function ExpiryDayPage() {
  const selectedIndexId = useMarketStore((state) => state.selectedIndexId);
  const selectedExpiry = useMarketStore((state) => state.selectedExpiry);
  const setIndex = useMarketStore((state) => state.setIndex);
  const setExpiry = useMarketStore((state) => state.setExpiry);

  const index = getIndexById(selectedIndexId);
  const expiries = useMemo(() => getExpiries(index), [index]);
  const effectiveExpiry = expiries.find((option) => option.date === selectedExpiry) ?? expiries[0];

  const [status, setStatus] = useState<LoadStatus>("loading");
  const [chain, setChain] = useState<OptionChain>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!effectiveExpiry) {
      setChain([]);
      setStatus("error");
      setErrorMessage("No expiry calendar available for this index.");
      return;
    }

    let cancelled = false;
    setStatus("loading");
    setErrorMessage(null);

    // Simulated fetch latency so loading states are exercised before the feed is real.
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      try {
        const nextChain = generateOptionChain(index, effectiveExpiry.date);
        if (!nextChain.length) throw new Error("Option chain came back empty.");
        setChain(nextChain);
        setStatus("ready");
      } catch (error) {
        setChain([]);
        setErrorMessage(error instanceof Error ? error.message : "Unable to build the simulated option chain.");
        setStatus("error");
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [index, effectiveExpiry, reloadKey]);

  const derived = useMemo(() => {
    if (status !== "ready" || !chain.length) return null;
    const spot = index.spot;
    const atm = chain.reduce((best, row) =>
      Math.abs(row.strike - spot) < Math.abs(best.strike - spot) ? row : best,
    );
    const maxPainStrike = maxPain(chain);
    const totalPutOI = chain.reduce((sum, row) => sum + row.putOI, 0);
    const totalCallOI = chain.reduce((sum, row) => sum + row.callOI, 0);
    const pcrValue = pcr(totalPutOI, totalCallOI);
    const high = spot * 1.008;
    const low = spot * 0.992;
    const pivotLevels = pivots(high, low, spot);
    const snapshotRows = chain.filter((row) => Math.abs(row.strike - atm.strike) <= CHAIN_DISPLAY_RADIUS * index.strikeStep);
    const changePct = index.previousClose ? ((spot - index.previousClose) / index.previousClose) * 100 : 0;
    return {
      spot,
      atm,
      maxPainStrike,
      totalPutOI,
      totalCallOI,
      pcrValue,
      pivotLevels,
      snapshotRows,
      changePct,
    };
  }, [chain, index, status]);

  const isRefreshing = status === "loading";

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <div className="eyebrow">Expiry Day · Issue #1</div>
          <h1>Expiry Day Desk</h1>
          <p className="page-subtitle">
            Max pain, straddle/strangle pressure, pivot ladder and risk:reward for {index.name}. Quotes are simulated
            until the live broker feed is connected.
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
                  {option.isMonthly ? <span className="pill pill--neutral expiry-chip__tag">Monthly</span> : null}
                </span>
                <span className="expiry-chip__meta">
                  {option.dte === 0 ? "Expires today" : `${option.dte} day${option.dte === 1 ? "" : "s"} to expiry`}
                </span>
              </button>
            );
          })}
        </div>

        {derived ? (
          <div className="spot-chip" aria-live="polite">
            <span className="spot-chip__label">{index.shortName} spot</span>
            <span className="spot-chip__value">{formatINR(derived.spot)}</span>
            <span className={derived.changePct >= 0 ? "text-up" : "text-down"}>{formatSignedPct(derived.changePct)}</span>
          </div>
        ) : null}
      </div>

      {status === "loading" ? (
        <div aria-live="polite" aria-busy="true">
          <div className="skeleton-grid">
            <div className="skeleton-card skeleton-card--wide" />
            <div className="skeleton-card" />
            <div className="skeleton-card" />
            <div className="skeleton-card skeleton-card--wide" />
          </div>
          <p className="loading-caption">Loading simulated option chain for {index.name}…</p>
        </div>
      ) : null}

      {status === "error" ? (
        <section className="card">
          <div className="card__header">
            <h2>Could not load the expiry desk</h2>
            <DataBadge />
          </div>
          <div className="empty-state">
            <p>{errorMessage ?? "Something went wrong while building the simulated chain."}</p>
            <button type="button" className="btn-primary" onClick={() => setReloadKey((value) => value + 1)}>
              Retry
            </button>
          </div>
        </section>
      ) : null}

      {status === "ready" && derived ? (
        <>
          <MaxPainGauge
            chain={chain}
            spot={derived.spot}
            maxPainStrike={derived.maxPainStrike}
            pcrValue={derived.pcrValue}
          />

          <div className="grid-2">
            <StraddleStrangleCard chain={chain} spot={derived.spot} />
            <RiskRewardCard spot={derived.spot} />
          </div>

          <PivotChart spot={derived.spot} levels={derived.pivotLevels} />

          <section className="card">
            <div className="card__header">
              <div>
                <h2>Option Chain Snapshot</h2>
                <p className="card__subtitle">
                  Strikes around ATM {formatINR(derived.atm.strike)} · total call OI {formatCompact(derived.totalCallOI)} ·
                  total put OI {formatCompact(derived.totalPutOI)}.
                </p>
              </div>
              <DataBadge />
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Strike</th>
                    <th scope="col">Call OI</th>
                    <th scope="col">Call ΔOI</th>
                    <th scope="col">Call LTP</th>
                    <th scope="col">Put LTP</th>
                    <th scope="col">Put ΔOI</th>
                    <th scope="col">Put OI</th>
                  </tr>
                </thead>
                <tbody>
                  {derived.snapshotRows.map((row) => {
                    const isAtm = row.strike === derived.atm.strike;
                    const isMaxPain = row.strike === derived.maxPainStrike;
                    return (
                      <tr
                        key={row.strike}
                        className={`${isAtm ? "row-atm" : ""}${isMaxPain ? " row-max-pain" : ""}`.trim()}
                      >
                        <td>
                          {formatINR(row.strike)}
                          {isMaxPain ? <span className="pill pill--warn table-tag">Max pain</span> : null}
                          {isAtm && !isMaxPain ? <span className="pill pill--info table-tag">ATM</span> : null}
                        </td>
                        <td>{formatCompact(row.callOI)}</td>
                        <td className={row.callChangeOI >= 0 ? "text-up" : "text-down"}>
                          {row.callChangeOI >= 0 ? "+" : ""}
                          {formatCompact(row.callChangeOI)}
                        </td>
                        <td>{formatINR(row.callLTP)}</td>
                        <td>{formatINR(row.putLTP)}</td>
                        <td className={row.putChangeOI >= 0 ? "text-up" : "text-down"}>
                          {row.putChangeOI >= 0 ? "+" : ""}
                          {formatCompact(row.putChangeOI)}
                        </td>
                        <td>{formatCompact(row.putOI)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {isRefreshing ? <p className="loading-caption">Refreshing…</p> : null}
          </section>
        </>
      ) : null}

      {status === "ready" && !derived ? (
        <section className="card">
          <div className="empty-state">No option chain data for this expiry.</div>
        </section>
      ) : null}
    </div>
  );
}
