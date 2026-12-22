import { StatusDot } from "../components/system/StatusDot";
import { PAGE_META, type PageId } from "../data/navigation";

interface PlaceholderPageProps {
  page: PageId;
  onOpenExpiry: () => void;
}

export function PlaceholderPage({ page, onOpenExpiry }: PlaceholderPageProps) {
  const meta = PAGE_META[page];
  return (
    <div className="page">
      <header className="page-header">
        <div>
          <div className="eyebrow">Coming next</div>
          <h1>{meta.title}</h1>
          <p className="page-subtitle">{meta.description}</p>
        </div>
        <div className="page-header__right page-header__right--status">
          <StatusDot />
        </div>
      </header>
      <section className="card placeholder-card">
        <div className="placeholder-card__icon" aria-hidden="true">
          ◈
        </div>
        <h2>This screen is not built yet</h2>
        <p>
          Issue #1 starts with the Sidebar, IndexDropdown and Expiry Day screen. The remaining pages land in the next
          frontend passes.
        </p>
        <button type="button" className="btn-primary" onClick={onOpenExpiry}>
          Open Expiry Day
        </button>
      </section>
    </div>
  );
}
