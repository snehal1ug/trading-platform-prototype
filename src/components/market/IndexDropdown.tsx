import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { formatINR, formatSignedPct } from "../../lib/format";
import { pushEscapeHandler } from "../../lib/escapeStack";
import type { IndexId, MarketIndex } from "../../types/market";

interface IndexDropdownProps {
  indices: MarketIndex[];
  selectedId: IndexId;
  onSelect: (id: IndexId) => void;
  disabled?: boolean;
  /** Fit-to-text compact trigger for dense control bars. */
  compact?: boolean;
}

const VIEWPORT_MARGIN = 8;
const POPOVER_GAP = 8;
const MAX_POPOVER_HEIGHT = 420;

export function IndexDropdown({ indices, selectedId, onSelect, disabled = false, compact = false }: IndexDropdownProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  const baseId = useId().replace(/:/g, "");
  const listboxId = `${baseId}-listbox`;
  const optionId = (index: number) => `${baseId}-option-${index}`;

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

  const openMenu = () => {
    if (disabled) return;
    const selectedIndex = indices.findIndex((index) => index.id === selectedId);
    setQuery("");
    setActiveIndex(Math.max(0, selectedIndex));
    setOpen(true);
  };

  const chooseOption = (index: MarketIndex) => {
    onSelect(index.id);
    setOpen(false);
    triggerRef.current?.focus();
  };

  // Focus the search field and keep it focused while arrow-navigating options.
  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      searchRef.current?.focus();
      searchRef.current?.select();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  // Keep the highlighted option within the filtered range.
  useEffect(() => {
    if (!open) return;
    setActiveIndex((previous) => {
      if (!visible.length) return 0;
      return Math.min(Math.max(previous, 0), visible.length - 1);
    });
  }, [open, visible.length]);

  // Keep the highlighted option visible inside the scrollable list.
  useEffect(() => {
    if (!open) return;
    const element = listRef.current?.querySelector<HTMLElement>(`[data-option-index="${activeIndex}"]`);
    element?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      const insideTrigger = rootRef.current?.contains(target);
      const insideMenu = menuRef.current?.contains(target);
      if (!insideTrigger && !insideMenu) {
        setOpen(false);
      }
    };
    const releaseEscape = pushEscapeHandler(() => {
      setOpen(false);
      triggerRef.current?.focus();
    });
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    return () => {
      releaseEscape();
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [open]);

  /**
   * Position the portal menu against the trigger in viewport coordinates.
   * Left-aligned to the trigger (expands rightward into the open content area);
   * flips to right-aligned / clamps only when the viewport edge would clip it.
   */
  useLayoutEffect(() => {
    if (!open) return;
    const positionMenu = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const viewportW = window.innerWidth;
      const viewportH = window.innerHeight;
      const width = Math.round(
        Math.min(380, Math.max(rect.width, 330), Math.max(240, viewportW - VIEWPORT_MARGIN * 2)),
      );
      let left = rect.left;
      if (left + width > viewportW - VIEWPORT_MARGIN) {
        left = rect.right - width;
      }
      left = Math.max(VIEWPORT_MARGIN, Math.min(left, viewportW - VIEWPORT_MARGIN - width));

      const gap = POPOVER_GAP;
      const spaceBelow = viewportH - rect.bottom - VIEWPORT_MARGIN - gap;
      const spaceAbove = rect.top - VIEWPORT_MARGIN - gap;
      const base: CSSProperties = {
        position: "fixed",
        left,
        width,
        zIndex: 70,
        visibility: "visible",
      };
      if (spaceBelow < 240 && spaceAbove > spaceBelow) {
        setMenuStyle({
          ...base,
          bottom: Math.round(viewportH - rect.top + gap),
          maxHeight: Math.round(Math.max(160, Math.min(MAX_POPOVER_HEIGHT, spaceAbove))),
        });
      } else {
        setMenuStyle({
          ...base,
          top: Math.round(rect.bottom + gap),
          maxHeight: Math.round(Math.max(160, Math.min(MAX_POPOVER_HEIGHT, spaceBelow))),
        });
      }
    };
    positionMenu();
    window.addEventListener("resize", positionMenu);
    window.addEventListener("scroll", positionMenu, true);
    return () => {
      window.removeEventListener("resize", positionMenu);
      window.removeEventListener("scroll", positionMenu, true);
    };
  }, [open]);

  if (!selected) return null;

  const change = selected.spot - selected.previousClose;
  const changePct = selected.previousClose ? (change / selected.previousClose) * 100 : 0;
  const up = change >= 0;

  const handleTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) openMenu();
      return;
    }
    if (!open && (event.key === "ArrowRight" || event.key === "ArrowLeft")) {
      const currentIndex = indices.findIndex((index) => index.id === selected.id);
      if (currentIndex < 0 || indices.length < 2) return;
      event.preventDefault();
      const delta = event.key === "ArrowRight" ? 1 : -1;
      const next = indices[(currentIndex + delta + indices.length) % indices.length];
      if (next) onSelect(next.id);
    }
  };

  return (
    <div
      className={`index-dropdown${compact ? " index-dropdown--compact" : ""}${open ? " index-dropdown--open" : ""}`}
      ref={rootRef}
    >
      <button
        ref={triggerRef}
        type="button"
        className="index-dropdown__trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        disabled={disabled}
        onClick={() => {
          if (open) {
            setOpen(false);
          } else {
            openMenu();
          }
        }}
        onKeyDown={handleTriggerKeyDown}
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

      {open
        ? createPortal(
            <div ref={menuRef} className="index-dropdown__menu" style={menuStyle}>
              <div className="index-dropdown__search">
                <input
                  ref={searchRef}
                  type="search"
                  role="combobox"
                  aria-label="Search instruments"
                  aria-expanded="true"
                  aria-controls={listboxId}
                  aria-autocomplete="list"
                  aria-activedescendant={visible[activeIndex] ? optionId(activeIndex) : undefined}
                  value={query}
                  placeholder={`Search ${indices.length} indices & F&O stocks…`}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setActiveIndex(0);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowDown") {
                      event.preventDefault();
                      if (visible.length) setActiveIndex((previous) => (previous + 1) % visible.length);
                    } else if (event.key === "ArrowUp") {
                      event.preventDefault();
                      if (visible.length) setActiveIndex((previous) => (previous - 1 + visible.length) % visible.length);
                    } else if (event.key === "Home") {
                      event.preventDefault();
                      if (visible.length) setActiveIndex(0);
                    } else if (event.key === "End") {
                      event.preventDefault();
                      if (visible.length) setActiveIndex(visible.length - 1);
                    } else if (event.key === "Enter") {
                      event.preventDefault();
                      const chosen = visible[activeIndex];
                      if (chosen) chooseOption(chosen);
                    }
                  }}
                />
              </div>
              <ul
                ref={listRef}
                id={listboxId}
                className="index-dropdown__list"
                role="listbox"
                aria-label="Select index or F&O stock"
              >
                {visible.map((index, optionIndex) => {
                  const isSelected = index.id === selected.id;
                  const idxChangePct = index.previousClose
                    ? ((index.spot - index.previousClose) / index.previousClose) * 100
                    : 0;
                  return (
                    <li key={index.id} role="none">
                      <button
                        type="button"
                        id={optionId(optionIndex)}
                        data-option-index={optionIndex}
                        role="option"
                        tabIndex={-1}
                        aria-selected={isSelected}
                        className={`index-dropdown__option${isSelected ? " index-dropdown__option--selected" : ""}${
                          optionIndex === activeIndex ? " index-dropdown__option--active" : ""
                        }`}
                        onMouseEnter={() => setActiveIndex(optionIndex)}
                        onClick={() => chooseOption(index)}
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
                  ↑↓ browse · Enter select · Esc close · simulated quotes
                </li>
              </ul>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
