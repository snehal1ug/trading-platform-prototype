import { useEffect, useRef, useState, type ReactNode } from "react";

export interface DataColumn<T> {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
  align?: "left" | "right" | "center";
  className?: string;
  /** Optional per-row cell class (e.g. ITM/OTM shading). */
  cellClassName?: (row: T) => string;
}

interface DataTableProps<T> {
  columns: Array<DataColumn<T>>;
  rows: T[];
  rowKey: (row: T) => string | number;
  rowClassName?: (row: T) => string;
  emptyMessage?: string;
  minWidth?: number;
  ariaLabel?: string;
}

/**
 * Responsive table: regular table on desktop, stacked cards on mobile
 * (CSS uses data-label attributes; no horizontal scroll required).
 * When a desktop table is wider than its card, the wrapper scrolls
 * horizontally and shows a compact scroll hint.
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  rowClassName,
  emptyMessage = "No rows to show.",
  minWidth = 640,
  ariaLabel,
}: DataTableProps<T>) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [scrollable, setScrollable] = useState(false);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) {
      setScrollable(false);
      return;
    }
    const measure = () => {
      const cardsMode =
        typeof window.matchMedia === "function" && window.matchMedia("(max-width: 680px)").matches;
      setScrollable(!cardsMode && el.scrollWidth > el.clientWidth + 1);
    };
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, [rows, columns]);

  if (!rows.length) {
    return <div className="empty-state">{emptyMessage}</div>;
  }

  return (
    <div className="table-scroll">
      <div
        className="table-wrap"
        ref={wrapRef}
        tabIndex={scrollable ? 0 : undefined}
        role={scrollable ? "region" : undefined}
        aria-label={scrollable ? `${ariaLabel ?? "Data table"} scroll area` : undefined}
      >
        <table className="data-table" aria-label={ariaLabel} style={{ ["--table-min" as string]: `${minWidth}px` }}>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.key} scope="col" className={`align-${column.align ?? "right"}`}>
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)} className={rowClassName ? rowClassName(row) : undefined}>
                {columns.map((column) => {
                  const cellExtra = column.cellClassName ? column.cellClassName(row) : "";
                  return (
                    <td
                      key={column.key}
                      data-label={column.label}
                      className={`align-${column.align ?? "right"} ${column.className ?? ""} ${cellExtra}`.trim()}
                    >
                      {column.render(row)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {scrollable ? (
        <div className="table-scroll__hint" aria-hidden="true">
          ↔ Scroll horizontally
        </div>
      ) : null}
    </div>
  );
}
