import type { ReactNode } from "react";

export interface DataColumn<T> {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
  align?: "left" | "right" | "center";
  className?: string;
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
  if (!rows.length) {
    return <div className="empty-state">{emptyMessage}</div>;
  }

  return (
    <div className="table-wrap">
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
              {columns.map((column) => (
                <td key={column.key} data-label={column.label} className={`align-${column.align ?? "right"} ${column.className ?? ""}`}>
                  {column.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
