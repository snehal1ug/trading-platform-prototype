import { create } from "zustand";
import { getExpiries, getIndexById } from "../data/indices";
import type { PageId } from "../data/navigation";
import type { IndexId } from "../types/market";

interface MarketState {
  activePage: PageId;
  selectedIndexId: IndexId;
  selectedExpiry: string | null;
  sidebarOpen: boolean;
  setPage: (page: PageId) => void;
  setIndex: (id: IndexId) => void;
  setExpiry: (expiry: string) => void;
  setSidebarOpen: (open: boolean) => void;
}

const initialIndex: IndexId = "NIFTY";
const initialExpiry = getExpiries(getIndexById(initialIndex))[0]?.date ?? null;

export const useMarketStore = create<MarketState>((set) => ({
  activePage: "expiry",
  selectedIndexId: initialIndex,
  selectedExpiry: initialExpiry,
  sidebarOpen: false,
  setPage: (page) => set({ activePage: page, sidebarOpen: false }),
  setIndex: (id) => {
    const nextExpiry = getExpiries(getIndexById(id))[0]?.date ?? null;
    set({ selectedIndexId: id, selectedExpiry: nextExpiry });
  },
  setExpiry: (expiry) => set({ selectedExpiry: expiry }),
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
}));
