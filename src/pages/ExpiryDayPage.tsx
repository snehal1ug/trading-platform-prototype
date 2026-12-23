import { useEffect, useMemo, useRef, useState } from "react";
import { ExpiryAlertsCard } from "../components/expiry/ExpiryAlertsCard";
import { ExpiryPredictionCard } from "../components/expiry/ExpiryPredictionCard";
import { GreeksWatcher } from "../components/expiry/GreeksWatcher";
import { MaxPainGauge } from "../components/expiry/MaxPainGauge";
import { PivotChart } from "../components/expiry/PivotChart";
import { RiskRewardCard } from "../components/expiry/RiskRewardCard";
import { StraddleStrangleCard } from "../components/expiry/StraddleStrangleCard";
import { TimeDecaySellerCard } from "../components/expiry/TimeDecaySellerCard";
import { IndexDropdown } from "../components/market/IndexDropdown";
import { DataTable, type DataColumn } from "../components/system/DataTable";
import { ExpandableCard } from "../components/system/ExpandableCard";
import { StatusDot } from "../components/system/StatusDot";
import { ALL_INSTRUMENTS, getExpiries, getIndexById } from "../data/indices";
import { generateOptionChain } from "../data/optionChain";
import { readCardLayout } from "../lib/cardLayout";
import { formatCompact, formatINR, formatSignedPct } from "../lib/format";
import { maxPain, pcr, pivots, straddleStrangle } from "../lib/optionsMath";
import { useMarketStore } from "../store/useMarketStore";
import type { OptionChain, OptionChainRow } from "../types/options";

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
  const [optionChainMaximized, setOptionChainMaximized] = useState(() => readCardLayout("option-chain").maximized);
  const expiryChipRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const selectExpiryByIndex = (index: number) => {
    const count = expiries.length;
    if (!count) return;
    const nextIndex = ((index % count) + count) % count;
    const next = expiries[nextIndex];
    if (!next) return;
    setExpiry(next.date);
    expiryChipRefs.current[nextIndex]?.focus();
  };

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
    const straddle = straddleStrangle(chain, spot);
    const straddlePremium = straddle?.straddlePremium ?? 0;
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
      straddle,
      straddlePremium,
      support: pivotLevels.s1,
      resistance: pivotLevels.r1,
    };
  }, [chain, index, status]);

  const isRefreshing = status === "loading";

  const callMoneyness = (row: OptionChainRow) => {
    if (!derived) return "";
    return row.strike < derived.spot ? "cell-itm" : row.strike > derived.spot ? "cell-otm" : "";
  };
  const putMoneyness = (row: OptionChainRow) => {
    if (!derived) return "";
    return row.strike > derived.spot ? "cell-itm" : row.strike < derived.spot ? "cell-otm" : "";
  };

  const chainColumns: Array<DataColumn<OptionChainRow>> = [
    {
      key: "strike",
      label: "Strike",
      align: "left",
      render: (row) => {
        if (!derived) return formatINR(row.strike);
        const isAtm = row.strike === derived.atm.strike;
        const isMaxPain = row.strike === derived.maxPainStrike;
        return (
          <span className="chain-strike">
            <strong>{formatINR(row.strike)}</strong>
            {isMaxPain ? <span className="pill pill--warn table-tag">Max pain</span> : null}
            {isAtm && !isMaxPain ? <span className="pill pill--info table-tag">ATM</span> : null}
          </span>
        );
      },
    },
    { key: "call-oi", label: "Call OI", render: (row) => formatCompact(row.callOI), cellClassName: callMoneyness },
    {
      key: "call-doi",
      label: "Call ΔOI",
      cellClassName: callMoneyness,
      render: (row) => (
        <span className={row.callChangeOI >= 0 ? "text-up" : "text-down"}>
          {row.callChangeOI >= 0 ? "+" : ""}
          {formatCompact(row.callChangeOI)}
        </span>
      ),
    },
    { key: "call-iv", label: "Call IV", render: (row) => `${row.callIV.toFixed(1)}%`, cellClassName: callMoneyness },
    { key: "call-ltp", label: "Call LTP", render: (row) => formatINR(row.callLTP), cellClassName: callMoneyness },
    {
      key: "call-chg",
      label: "Call Chg%",
      cellClassName: callMoneyness,
      render: (row) => (
        <span className={row.callChangePct >= 0 ? "text-up" : "text-down"}>{formatSignedPct(row.callChangePct)}</span>
      ),
    },
    { key: "put-ltp", label: "Put LTP", render: (row) => formatINR(row.putLTP), cellClassName: putMoneyness },
    {
      key: "put-chg",
      label: "Put Chg%",
      cellClassName: putMoneyness,
      render: (row) => (
        <span className={row.putChangePct >= 0 ? "text-up" : "text-down"}>{formatSignedPct(row.putChangePct)}</span>
      ),
    },
    { key: "put-iv", label: "Put IV", render: (row) => `${row.putIV.toFixed(1)}%`, cellClassName: putMoneyness },
    {
      key: "put-doi",
      label: "Put ΔOI",
      cellClassName: putMoneyness,
      render: (row) => (
        <span className={row.putChangeOI >= 0 ? "text-up" : "text-down"}>
          {row.putChangeOI >= 0 ? "+" : ""}
          {formatCompact(row.putChangeOI)}
        </span>
      ),
    },
    { key: "put-oi", label: "Put OI", render: (row) => formatCompact(row.putOI), cellClassName: putMoneyness },
  ];

  return (
    <div className="page">
      <header className="page-header page-header--compact">
        <div>
          <h1>Expiry Day Desk</h1>
          <p className="page-subtitle">Max pain, momentum, Greeks, and option chain analytics.</p>
        </div>
        <div className="page-header__right page-header__right--status">
          <StatusDot />
        </div>
      </header>

      <div className="expiry-controls">
        <IndexDropdown indices={ALL_INSTRUMENTS} selectedId={selectedIndexId} onSelect={setIndex} compact />
        <span className="expiry-controls__divider" aria-hidden="true" />
        <div className="expiry-chips" role="group" aria-label="Select expiry">
          {expiries.map((option, index) => {
            const active = effectiveExpiry?.date === option.date;
            const shortLabel = option.label.replace(/\s+\d{4}$/, "");
            const tag = option.dte === 0 ? "0 DTE" : option.isMonthly ? "Monthly" : null;
            const meta = option.dte === 0 ? "Today" : `${option.dte}d`;
            return (
              <button
                key={option.date}
                ref={(element) => {
                  expiryChipRefs.current[index] = element;
                }}
                type="button"
                className={`expiry-chip expiry-chip--compact${active ? " expiry-chip--active" : ""}`}
                aria-pressed={active}
                tabIndex={active ? 0 : -1}
                title={option.label}
                onClick={() => setExpiry(option.date)}
                onKeyDown={(event) => {
                  if (event.key === "ArrowRight" || event.key === "ArrowDown") {
                    event.preventDefault();
                    selectExpiryByIndex(index + 1);
                  } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
                    event.preventDefault();
                    selectExpiryByIndex(index - 1);
                  } else if (event.key === "Home") {
                    event.preventDefault();
                    selectExpiryByIndex(0);
                  } else if (event.key === "End") {
                    event.preventDefault();
                    selectExpiryByIndex(expiries.length - 1);
                  }
                }}
              >
                <span className="expiry-chip__label">
                  {shortLabel}
                  {tag ? (
                    <span
                      className={`expiry-chip__tag-inline${option.dte === 0 ? " expiry-chip__tag-inline--warn" : " expiry-chip__tag-inline--neutral"}`}
                    >
                      · {tag}
                    </span>
                  ) : null}
                </span>
                <span className="expiry-chip__meta">{meta}</span>
              </button>
            );
          })}
        </div>
        {/* Right side intentionally left open for future action buttons/cards. */}
        <div className="expiry-controls__spacer" aria-hidden="true" />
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
        <ExpandableCard title="Could not load the expiry desk" cardId="expiry-error">
          <div className="empty-state">
            <p>{errorMessage ?? "Something went wrong while building the simulated chain."}</p>
            <button type="button" className="btn-primary" onClick={() => setReloadKey((value) => value + 1)}>
              Retry
            </button>
          </div>
        </ExpandableCard>
      ) : null}

      {status === "ready" && derived ? (
        <>
          <MaxPainGauge
            chain={chain}
            spot={derived.spot}
            maxPainStrike={derived.maxPainStrike}
            pcrValue={derived.pcrValue}
          />

          <div className="grid-2 grid-2--stretch">
            <ExpiryPredictionCard
              spot={derived.spot}
              maxPainStrike={derived.maxPainStrike}
              pcrValue={derived.pcrValue}
              straddlePremium={derived.straddlePremium}
              support={derived.support}
              resistance={derived.resistance}
              momentumPct={derived.changePct}
            />
            <ExpiryAlertsCard
              spot={derived.spot}
              maxPainStrike={derived.maxPainStrike}
              straddlePremium={derived.straddlePremium}
              support={derived.support}
              resistance={derived.resistance}
            />
          </div>

          <div className="grid-2 grid-2--stretch">
            <StraddleStrangleCard chain={chain} spot={derived.spot} />
            <RiskRewardCard spot={derived.spot} />
          </div>

          <GreeksWatcher chain={chain} spot={derived.spot} daysToExpiry={effectiveExpiry?.dte ?? 0} />
          <TimeDecaySellerCard
            startPremium={derived.straddlePremium}
            daysToExpiry={effectiveExpiry?.dte ?? 0}
            atmStrike={derived.atm.strike}
            spot={derived.spot}
          />

          <PivotChart spot={derived.spot} levels={derived.pivotLevels} />

          <ExpandableCard
            title="Option Chain Snapshot"
            cardId="option-chain"
            jumpToAtm
            onMaximizedChange={setOptionChainMaximized}
          >
            <DataTable
              columns={chainColumns}
              rows={optionChainMaximized ? chain : derived.snapshotRows}
              rowKey={(row) => row.strike}
              rowClassName={(row) =>
                `${row.strike === derived.atm.strike ? "row-atm" : ""}${row.strike === derived.maxPainStrike ? " row-max-pain" : ""}`.trim()
              }
              minWidth={1040}
              ariaLabel="Option chain snapshot"
            />
            {isRefreshing ? <p className="loading-caption">Refreshing…</p> : null}
          </ExpandableCard>
        </>
      ) : null}

      {status === "ready" && !derived ? (
        <ExpandableCard title="Option Chain Snapshot" cardId="option-chain">
          <div className="empty-state">No option chain data for this expiry.</div>
        </ExpandableCard>
      ) : null}
    </div>
  );
}
