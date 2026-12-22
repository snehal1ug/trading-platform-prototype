import { useEffect, useRef, useState } from "react";
import { formatINR, formatSignedPct } from "../../lib/format";
import type { IndexId, MarketIndex } from "../../types/market";

interface IndexDropdownProps {
  indices: MarketIndex[];
  selectedId: IndexId;
  onSelect: (id: IndexId) => void;
  disabled?: boolean;
}

export function IndexDropdown({ indices, selectedId, onSelect, disabled = false }: IndexDropdownProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement | null>(null);
  const selected = indices.find((index) => index.id === selectedId) ?? indices[0];
  const needle = query.trim().toLowerCase();
  const filtered = needle
    ? indices.filter(
        (index) =>
          index.id.toLowerCase().includes(needle) ||
          index.name.toLowerCase().includes(needle) ||
          index.shortName.toLowerCase().includes(needle),
      )
    : indices;
  const visible = filtered.slice(0, 80);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  if (!selected) return null;

  const change = selected.spot - selected.previousClose;
  const changePct = selected.previousClose ? (change / selected.previousClose) * 100 : 0;
  const up = change >= 0;

  return (
    <div className={`index-dropdown${open ? " index-dropdown--open" : ""}`} ref={rootRef}>
      <button
        type="button"
        className="index-dropdown__trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="index-dropdown__badge">{selected.shortName.slice(0, 3)}</span>
        <span className="index-dropdown__main">
          <span className="index-dropdown__name">{selected.name}</span>
          <span className="index-dropdown__quote">
            {formatINR(selected.spot)}
            <span className={up ? "text-up" : "text-down"}>
              {up ? "▲" : "▼"} {formatSignedPct(changePct)}
            </span>
          </span>
        </span>
        <span className="index-dropdown__chevron" aria-hidden="true">
          {open ? "▴" : "▾"}
        </span>
      </button>

      {open ? (
        <ul className="index-dropdown__menu" role="listbox" aria-label="Select index or F&O stock">
          <li className="index-dropdown__search" role="none">
            <input
              type="search"
              value={query}
              placeholder={`Search ${indices.length} indices & F&O stocks…`}
              aria-label="Search instruments"
              onChange={(event) => setQuery(event.target.value)}
              onClick={(event) => event.stopPropagation()}
            />
          </li>
          {visible.map((index) => {
            const isSelected = index.id === selected.id;
            const idxChangePct = index.previousClose
              ? ((index.spot - index.previousClose) / index.previousClose) * 100
              : 0;
            return (
              <li key={index.id} role="none">
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`index-dropdown__option${isSelected ? " index-dropdown__option--selected" : ""}`}
                  onClick={() => {
                    onSelect(index.id);
                    setOpen(false);
                  }}
                >
                  <span className="index-dropdown__option-name">
                    {index.name}
                    <span className="index-dropdown__option-meta">
                      Lot {index.lotSize} · Step {index.strikeStep}
                    </span>
                  </span>
                  <span className="index-dropdown__option-quote">
                    <span>{formatINR(index.spot)}</span>
                    <span className={idxChangePct >= 0 ? "text-up" : "text-down"}>
                      {formatSignedPct(idxChangePct)}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
          {!visible.length ? (
            <li className="index-dropdown__foot" role="none">
              No instrument matches “{query}”.
            </li>
          ) : null}
          {filtered.length > visible.length ? (
            <li className="index-dropdown__foot" role="none">
              Showing {visible.length} of {filtered.length} — type to narrow the list.
            </li>
          ) : null}
          <li className="index-dropdown__foot" aria-hidden="true">
            {indices.length} instruments · simulated quotes · replaces with live feed later
          </li>
        </ul>
      ) : null}
    </div>
  );
}
