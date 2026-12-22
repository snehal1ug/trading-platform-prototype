import { create } from "zustand";

export type LiveFeedSource = "upstox" | "dhan";

interface LiveFeedState {
  live: boolean;
  source: LiveFeedSource | null;
  setLive: (live: boolean, source?: LiveFeedSource | null) => void;
}

/**
 * Session-only live feed status. Set true only after a live read-only broker
 * fetch succeeds; never persisted so a refresh returns to simulated mode.
 */
export const useLiveFeedStore = create<LiveFeedState>((set) => ({
  live: false,
  source: null,
  setLive: (live, source = null) => set({ live, source: live ? source : null }),
}));
