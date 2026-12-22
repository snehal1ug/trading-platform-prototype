import { useMemo, useState } from "react";
import { StatusDot } from "../components/system/StatusDot";
import { Tabs } from "../components/system/Tabs";
import { NEWS_ITEMS } from "../data/market";
import type { NewsImpact } from "../types/market";

type NewsTab = "all" | "Global" | "India" | "impact";

const IMPACT_CLASS: Record<NewsImpact, string> = {
  High: "pill--down",
  Medium: "pill--warn",
  Low: "pill--neutral",
};

export function NewsPage() {
  const [tab, setTab] = useState<NewsTab>("all");

  const counts = useMemo(
    () => ({
      all: NEWS_ITEMS.length,
      Global: NEWS_ITEMS.filter((item) => item.region === "Global").length,
      India: NEWS_ITEMS.filter((item) => item.region === "India").length,
      impact: NEWS_ITEMS.filter((item) => item.impact === "High").length,
    }),
    [],
  );

  const items = useMemo(() => {
    const list =
      tab === "all"
        ? NEWS_ITEMS
        : tab === "impact"
          ? NEWS_ITEMS.filter((item) => item.impact === "High")
          : NEWS_ITEMS.filter((item) => item.region === tab);
    const rank: Record<NewsImpact, number> = { High: 0, Medium: 1, Low: 2 };
    return [...list].sort((a, b) => rank[a.impact] - rank[b.impact]);
  }, [tab]);

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <div className="eyebrow">News &amp; Impact · Issue #1</div>
          <h1>News &amp; Impact</h1>
          <p className="page-subtitle">
            Global and India market headlines with an impact badge for F&amp;O positioning. Headlines are simulated
            fixtures until a news feed is connected.
          </p>
        </div>
        <div className="page-header__right page-header__right--status">
          <StatusDot />
        </div>
      </header>

      <div className="news-toolbar">
        <Tabs
          ariaLabel="News filter"
          active={tab}
          onChange={setTab}
          tabs={[
            { id: "all", label: "All", count: counts.all },
            { id: "Global", label: "Global", count: counts.Global },
            { id: "India", label: "India", count: counts.India },
            { id: "impact", label: "Major Impact", count: counts.impact },
          ]}
        />
        <span className="stat-hint">Sorted by impact: High → Medium → Low</span>
      </div>

      {items.length ? (
        <div className="news-list">
          {items.map((item) => (
            <article key={item.id} className="card news-card">
              <div className="news-card__meta">
                <span className={`pill ${IMPACT_CLASS[item.impact]}`}>{item.impact} impact</span>
                <span className="pill pill--info">{item.region}</span>
                <span className="news-card__source">
                  {item.source} · {item.time}
                </span>
              </div>
              <h2>{item.title}</h2>
              <p>{item.summary}</p>
            </article>
          ))}
        </div>
      ) : (
        <section className="card">
          <div className="empty-state">No headlines in this tab.</div>
        </section>
      )}
    </div>
  );
}
