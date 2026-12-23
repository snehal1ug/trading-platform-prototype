export interface CardLayoutState {
  minimized: boolean;
  maximized: boolean;
}

export type CardLayoutMap = Record<string, CardLayoutState>;

export const CARD_LAYOUT_STORAGE_KEY = "tp.expiry-card-layout.v1";
export const CARD_LAYOUT_RESET_EVENT = "tp:card-layout-reset";

export const DEFAULT_CARD_LAYOUT: CardLayoutState = { minimized: false, maximized: false };

function hasStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function isDefaultLayout(state: CardLayoutState): boolean {
  return !state.minimized && !state.maximized;
}

export function parseCardLayoutMap(raw: string | null): CardLayoutMap {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const result: CardLayoutMap = {};
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== "object" || Array.isArray(value)) continue;
      const entry = value as Record<string, unknown>;
      const minimized = entry.minimized === true;
      const maximized = entry.maximized === true;
      if (minimized || maximized) result[id] = { minimized, maximized };
    }
    return result;
  } catch {
    return {};
  }
}

export function readCardLayoutMap(): CardLayoutMap {
  if (!hasStorage()) return {};
  try {
    return parseCardLayoutMap(window.localStorage.getItem(CARD_LAYOUT_STORAGE_KEY));
  } catch {
    return {};
  }
}

export function readCardLayout(cardId: string): CardLayoutState {
  const entry = readCardLayoutMap()[cardId];
  return entry ? { ...entry } : { ...DEFAULT_CARD_LAYOUT };
}

export function writeCardLayout(cardId: string, state: CardLayoutState): void {
  if (!hasStorage()) return;
  try {
    const map = readCardLayoutMap();
    if (isDefaultLayout(state)) {
      delete map[cardId];
    } else {
      map[cardId] = { minimized: state.minimized, maximized: state.maximized };
    }
    if (Object.keys(map).length) {
      window.localStorage.setItem(CARD_LAYOUT_STORAGE_KEY, JSON.stringify(map));
    } else {
      window.localStorage.removeItem(CARD_LAYOUT_STORAGE_KEY);
    }
  } catch {
    /* Storage can be unavailable (private mode/quota); layout still works in memory. */
  }
}

export function resetAllCardLayouts(): void {
  if (hasStorage()) {
    try {
      window.localStorage.removeItem(CARD_LAYOUT_STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(CARD_LAYOUT_RESET_EVENT));
  }
}
