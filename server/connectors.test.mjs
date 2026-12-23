import { describe, expect, it } from "vitest";
import {
  buildDhanLtpBody,
  buildUpstoxOAuthUrl,
  buildUpstoxOptionChainUrl,
  buildUpstoxQuotesUrl,
  connectorStatus,
  fetchDhanQuotes,
  fetchLiveOptionChain,
  fetchLiveQuotes,
  fetchUpstoxQuotes,
  normalizeDhanOptionChain,
  normalizeUpstoxOptionChain,
  resolveInstrument,
  selectLiveConnectors,
} from "./connectors.mjs";

function jsonResponse(status, payload) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  };
}

describe("connector URLs and catalogue", () => {
  it("resolves official broker identifiers", () => {
    expect(resolveInstrument("nifty")).toMatchObject({ upstoxKey: "NSE_INDEX|Nifty 50", dhanSecurityId: 13 });
    expect(resolveInstrument("BANKNIFTY")).toMatchObject({ upstoxKey: "NSE_INDEX|Nifty Bank", dhanSecurityId: 25 });
    expect(resolveInstrument("RELIANCE")).toMatchObject({ upstoxKey: "NSE_EQ|INE002A01018", dhanSecurityId: 2885 });
    expect(resolveInstrument("UNKNOWN")).toBeNull();
  });

  it("builds Upstox read-only URLs", () => {
    expect(buildUpstoxQuotesUrl(["NIFTY", "BANKNIFTY"])).toBe(
      "https://api.upstox.com/v2/market-quote/ltp?instrument_key=NSE_INDEX%7CNifty+50%2CNSE_INDEX%7CNifty+Bank",
    );
    expect(buildUpstoxOptionChainUrl("NIFTY", "2025-01-30")).toBe(
      "https://api.upstox.com/v2/option/chain?instrument_key=NSE_INDEX%7CNifty+50&expiry_date=2025-01-30",
    );
  });

  it("builds Dhan LTP request body by segment", () => {
    expect(buildDhanLtpBody(["NIFTY", "RELIANCE"])).toEqual({
      IDX_I: [13],
      NSE_EQ: [2885],
    });
  });

  it("builds official Upstox OAuth dialog URL without secrets", () => {
    const url = buildUpstoxOAuthUrl({
      clientId: "public-client-id",
      redirectUri: "http://localhost:8787/api/connectors/oauth/callback",
      state: "abc",
    });
    expect(url).toContain("https://api.upstox.com/v2/login/authorization/dialog?");
    expect(url).toContain("client_id=public-client-id");
    expect(url).toContain("response_type=code");
    expect(url).not.toContain("secret");
  });

  it("reports read-only status", () => {
    const status = connectorStatus({ LIVE_ORDERS_LOCKED: "true" });
    expect(status.readOnly).toBe(true);
    expect(status.liveOrdersLocked).toBe(true);
    expect(status.connectors.find((c) => c.id === "upstox")).toMatchObject({ role: "primary", readOnly: true, implemented: true });
    expect(status.connectors.find((c) => c.id === "dhan")).toMatchObject({ role: "backup", readOnly: true, implemented: true });
  });
});

describe("Upstox connector", () => {
  it("maps LTP response to normalized quotes and sends bearer token", async () => {
    let seenUrl = "";
    let seenAuth = "";
    const fetchImpl = async (url, options) => {
      seenUrl = url;
      seenAuth = options.headers.Authorization;
      return jsonResponse(200, {
        status: "success",
        data: {
          "NSE_INDEX:Nifty 50": { last_price: 26480.35, instrument_token: "NSE_INDEX|Nifty 50" },
          "NSE_EQ:RELIANCE": { last_price: 1212.5, instrument_token: "NSE_EQ|INE002A01018" },
        },
      });
    };
    const quotes = await fetchUpstoxQuotes({ symbols: ["NIFTY", "RELIANCE"], accessToken: "tok-123", fetchImpl });
    expect(seenAuth).toBe("Bearer tok-123");
    expect(seenUrl).toContain("instrument_key=");
    expect(quotes).toEqual([
      { symbol: "NIFTY", name: "NIFTY 50", lastPrice: 26480.35, source: "upstox", instrumentKey: "NSE_INDEX|Nifty 50" },
      { symbol: "RELIANCE", name: "Reliance Industries", lastPrice: 1212.5, source: "upstox", instrumentKey: "NSE_EQ|INE002A01018" },
    ]);
  });

  it("requires a session token", async () => {
    await expect(fetchUpstoxQuotes({ symbols: ["NIFTY"], accessToken: "", fetchImpl: async () => jsonResponse(200, {}) })).rejects.toThrow(
      /access token is required/,
    );
  });

  it("normalizes Upstox option chain rows", () => {
    const normalized = normalizeUpstoxOptionChain({
      data: [
        {
          expiry: "2025-01-30",
          strike_price: 23000,
          underlying_spot_price: 23050,
          call_options: {
            market_data: { ltp: 170, oi: 500000, prev_oi: 510000, close_price: 160 },
            option_greeks: { iv: 15.2, delta: 0.55, theta: -12 },
          },
          put_options: {
            market_data: { ltp: 130, oi: 600000, prev_oi: 585000, close_price: 140 },
            option_greeks: { iv: 16.1, delta: -0.45, theta: -11 },
          },
        },
      ],
    });
    expect(normalized.spot).toBe(23050);
    expect(normalized.chain[0]).toMatchObject({
      strike: 23000,
      callOI: 500000,
      putOI: 600000,
      callChangeOI: -10000,
      putChangeOI: 15000,
      callLTP: 170,
      putLTP: 130,
      callIV: 15.2,
      putIV: 16.1,
    });
  });
});

describe("Dhan connector", () => {
  it("maps Dhan LTP response and sends access-token/client-id headers", async () => {
    let seenHeaders;
    let seenBody;
    const fetchImpl = async (url, options) => {
      seenHeaders = options.headers;
      seenBody = JSON.parse(options.body);
      return jsonResponse(200, {
        status: "success",
        data: { IDX_I: { 13: { last_price: 26490.1 } } },
      });
    };
    const quotes = await fetchDhanQuotes({
      symbols: ["NIFTY"],
      accessToken: "tok1",
      clientId: "client-1",
      fetchImpl,
    });
    expect(seenHeaders["access-token"]).toBe("tok1");
    expect(seenHeaders["client-id"]).toBe("client-1");
    expect(seenBody).toEqual({ IDX_I: [13] });
    expect(quotes[0]).toMatchObject({ symbol: "NIFTY", lastPrice: 26490.1, source: "dhan" });
  });

  it("normalizes Dhan option chain payload", () => {
    const normalized = normalizeDhanOptionChain({
      data: {
        last_price: 23050,
        oc: {
          "23000.000000": {
            ce: { last_price: 170, oi: 500000, oi_change: -10000, implied_volatility: 15.2, greeks: { delta: 0.55, theta: -12 } },
            pe: { last_price: 130, oi: 600000, oi_change: 15000, implied_volatility: 16.1, greeks: { delta: -0.45, theta: -11 } },
          },
        },
      },
    });
    expect(normalized.spot).toBe(23050);
    expect(normalized.chain[0]).toMatchObject({ strike: 23000, callOI: 500000, putOI: 600000, callLTP: 170, putLTP: 130 });
  });
});

describe("fallback chain", () => {
  it("uses primary when it succeeds", async () => {
    const fetchImpl = async () =>
      jsonResponse(200, { status: "success", data: { "NSE_INDEX:Nifty 50": { last_price: 100, instrument_token: "NSE_INDEX|Nifty 50" } } });
    const result = await fetchLiveQuotes({
      symbols: ["NIFTY"],
      primary: "upstox",
      backup: "dhan",
      tokens: { upstoxToken: "u", dhanToken: "d", dhanClientId: "c" },
      fetchImpl,
    });
    expect(result.source).toBe("upstox");
    expect(result.fallbackUsed).toBe(false);
    expect(result.data[0].lastPrice).toBe(100);
  });

  it("falls back to Dhan on Upstox 429 / 500 / timeout", async () => {
    for (const mode of ["429", "500", "timeout"]) {
      const fetchImpl = async (url) => {
        if (url.includes("upstox")) {
          if (mode === "timeout") {
            const error = new Error("aborted");
            error.name = "AbortError";
            throw error;
          }
          return jsonResponse(Number(mode), { error: { message: "busy" } });
        }
        return jsonResponse(200, { status: "success", data: { IDX_I: { 13: { last_price: 101 } } } });
      };
      const result = await fetchLiveQuotes({
        symbols: ["NIFTY"],
        primary: "upstox",
        backup: "dhan",
        tokens: { upstoxToken: "u", dhanToken: "d", dhanClientId: "c" },
        fetchImpl,
        timeoutMs: 2000,
      });
      expect(result.source).toBe("dhan");
      expect(result.fallbackUsed).toBe(true);
      expect(result.attempts).toHaveLength(2);
      expect(result.data[0].lastPrice).toBe(101);
    }
  });

  it("skips primary without token and uses backup token", async () => {
    const fetchImpl = async (url) => {
      if (url.includes("upstox")) throw new Error("should not call upstox without token");
      return jsonResponse(200, { status: "success", data: { IDX_I: { 13: { last_price: 102 } } } });
    };
    const result = await fetchLiveQuotes({
      symbols: ["NIFTY"],
      tokens: { dhanToken: "d", dhanClientId: "c" },
      fetchImpl,
    });
    expect(result.source).toBe("dhan");
    expect(result.attempts[0]).toMatchObject({ broker: "upstox", ok: false });
  });

  it("surfaces error when both connectors fail and never leaks tokens in messages", async () => {
    const fetchImpl = async () => jsonResponse(503, { error: { message: "unavailable" } });
    let caught = null;
    try {
      await fetchLiveQuotes({
        symbols: ["NIFTY"],
        tokens: { upstoxToken: "super-secret-token", dhanToken: "other-secret", dhanClientId: "c" },
        fetchImpl,
      });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeTruthy();
    expect(String(caught.message)).not.toContain("super-secret-token");
    expect(String(caught.message)).not.toContain("other-secret");
    expect(caught.attempts).toHaveLength(2);
  });

  it("falls back on option chain too", async () => {
    const fetchImpl = async (url) => {
      if (url.includes("upstox")) return jsonResponse(500, { error: { message: "down" } });
      return jsonResponse(200, {
        data: {
          last_price: 23050,
          oc: { "23000": { ce: { last_price: 170, oi: 10 }, pe: { last_price: 130, oi: 20 } } },
        },
      });
    };
    const result = await fetchLiveOptionChain({
      symbol: "NIFTY",
      expiry: "2025-01-30",
      tokens: { upstoxToken: "u", dhanToken: "d", dhanClientId: "c" },
      fetchImpl,
    });
    expect(result.source).toBe("dhan");
    expect(result.data.chain).toHaveLength(1);
  });

  it("rejects unsupported instruments", () => {
    expect(() => fetchLiveQuotes({ symbols: ["DOGE"], tokens: {}, fetchImpl: async () => jsonResponse(200, {}) })).toThrow(
      /Unsupported instrument/,
    );
  });
});

describe("user-chosen live broker selection", () => {
  it("uses the requested implemented connector with the other as backup", () => {
    expect(selectLiveConnectors({ requested: "dhan", primary: "upstox", backup: "dhan" })).toEqual({
      primary: "dhan",
      backup: "upstox",
    });
    expect(selectLiveConnectors({ requested: "UPSTOX", primary: "dhan", backup: "dhan" })).toEqual({
      primary: "upstox",
      backup: "dhan",
    });
  });

  it("keeps stored defaults when no per-request broker is sent", () => {
    expect(selectLiveConnectors({ primary: "upstox", backup: "dhan" })).toEqual({
      primary: "upstox",
      backup: "dhan",
    });
  });

  it("rejects brokers that only have planned OAuth connectors", () => {
    expect(() => selectLiveConnectors({ requested: "zerodha" })).toThrow(/only implemented for upstox and dhan/);
  });
});
