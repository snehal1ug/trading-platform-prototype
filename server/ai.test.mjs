import { describe, expect, it } from "vitest";
import {
  AiProxyError,
  chatWithFallback,
  fetchProviderModels,
  normalizeBaseUrl,
  parseModelIds,
} from "./ai.mjs";

function jsonResponse(status, payload) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(payload),
  };
}

describe("AI proxy helpers", () => {
  it("normalizes base URLs and rejects invalid ones", () => {
    expect(normalizeBaseUrl("https://api.openai.com/v1/")).toBe("https://api.openai.com/v1");
    expect(() => normalizeBaseUrl("")).toThrow(/required/);
    expect(() => normalizeBaseUrl("ftp://x")).toThrow(/http or https/);
    expect(() => normalizeBaseUrl("not a url")).toThrow(/valid URL/);
  });

  it("parses model ids from OpenAI, Gemini-style and array payloads", () => {
    expect(parseModelIds({ data: [{ id: "gpt-4o-mini" }, { id: "gpt-4o" }] })).toEqual(["gpt-4o", "gpt-4o-mini"]);
    expect(parseModelIds({ models: [{ name: "models/gemini-2.0-flash" }] })).toEqual(["gemini-2.0-flash"]);
    expect(parseModelIds(["deepseek-chat"])).toEqual(["deepseek-chat"]);
  });
});

describe("fetchProviderModels", () => {
  it("calls GET /models with bearer key and returns sorted ids", async () => {
    let seenUrl = "";
    let seenAuth = "";
    const fetchImpl = async (url, options) => {
      seenUrl = url;
      seenAuth = options.headers.Authorization;
      return jsonResponse(200, { data: [{ id: "model-b" }, { id: "model-a" }] });
    };
    const result = await fetchProviderModels({
      baseUrl: "https://api.example.com/v1/",
      apiKey: "sk-1",
      fetchImpl,
    });
    expect(seenUrl).toBe("https://api.example.com/v1/models");
    expect(seenAuth).toBe("Bearer sk-1");
    expect(result.models).toEqual(["model-a", "model-b"]);
    expect(result.count).toBe(2);
  });

  it("does not leak the API key in error messages", async () => {
    const fetchImpl = async () => jsonResponse(401, { error: { message: "bad key" } });
    let caught = null;
    try {
      await fetchProviderModels({ baseUrl: "https://api.example.com/v1", apiKey: "sk-2", fetchImpl });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(AiProxyError);
    expect(caught.message).not.toContain("sk-2");
    expect(caught.providerStatus).toBe(401);
  });

  it("fails clearly when provider returns no models", async () => {
    const fetchImpl = async () => jsonResponse(200, { data: [] });
    await expect(fetchProviderModels({ baseUrl: "https://api.example.com/v1", fetchImpl })).rejects.toThrow(/no models/);
  });
});

describe("chatWithFallback", () => {
  it("uses the primary model when it succeeds", async () => {
    let seenBody = null;
    const fetchImpl = async (url, options) => {
      seenBody = JSON.parse(options.body);
      return jsonResponse(200, { choices: [{ message: { content: "hello from primary" } }] });
    };
    const result = await chatWithFallback({
      baseUrl: "https://api.example.com/v1",
      apiKey: "key",
      model: "primary-model",
      fallbackModels: ["fallback-1"],
      messages: [{ role: "user", content: "hi" }],
      fetchImpl,
    });
    expect(result.modelUsed).toBe("primary-model");
    expect(result.content).toBe("hello from primary");
    expect(result.attempts).toHaveLength(1);
    expect(seenBody.model).toBe("primary-model");
  });

  it("falls back on 429, 500, 503 and timeout in order", async () => {
    for (const mode of ["429", "500", "503", "timeout", "network"]) {
      const fetchImpl = async (url, options) => {
        const body = JSON.parse(options.body);
        if (body.model === "primary-model") {
          if (mode === "timeout") {
            const error = new Error("aborted");
            error.name = "AbortError";
            throw error;
          }
          if (mode === "network") throw new Error("ECONNRESET");
          return jsonResponse(Number(mode), { error: { message: "busy" } });
        }
        return jsonResponse(200, { choices: [{ message: { content: `reply from ${body.model}` } }] });
      };
      const result = await chatWithFallback({
        baseUrl: "https://api.example.com/v1",
        apiKey: "key",
        model: "primary-model",
        fallbackModels: ["fallback-1", "fallback-2"],
        messages: [{ role: "user", content: "hi" }],
        fetchImpl,
        timeoutMs: 1000,
      });
      expect(result.modelUsed).toBe("fallback-1");
      expect(result.content).toBe("reply from fallback-1");
      expect(result.attempts).toHaveLength(2);
      expect(result.attempts[0]).toMatchObject({ model: "primary-model", ok: false });
      expect(result.attempts[1]).toMatchObject({ model: "fallback-1", ok: true });
    }
  });

  it("walks the full chain and reports all attempts on total failure", async () => {
    const fetchImpl = async () => jsonResponse(503, { error: { message: "down" } });
    let caught = null;
    try {
      await chatWithFallback({
        baseUrl: "https://api.example.com/v1",
        apiKey: "key",
        model: "m1",
        fallbackModels: ["m2", "m3"],
        messages: [{ role: "user", content: "hi" }],
        fetchImpl,
      });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(AiProxyError);
    expect(caught.attempts.map((a) => a.model)).toEqual(["m1", "m2", "m3"]);
    expect(caught.message).not.toContain("key");
  });

  it("stops on non-fallback 400 errors", async () => {
    const calls = [];
    const fetchImpl = async (url, options) => {
      calls.push(JSON.parse(options.body).model);
      return jsonResponse(400, { error: { message: "bad request" } });
    };
    await expect(
      chatWithFallback({
        baseUrl: "https://api.example.com/v1",
        model: "m1",
        fallbackModels: ["m2"],
        messages: [{ role: "user", content: "hi" }],
        fetchImpl,
      }),
    ).rejects.toThrow(/bad request/);
    expect(calls).toEqual(["m1"]);
  });

  it("validates model and messages", async () => {
    await expect(
      chatWithFallback({ baseUrl: "https://api.example.com/v1", model: "", messages: [{ role: "user", content: "x" }] }),
    ).rejects.toThrow(/model is required/);
    await expect(
      chatWithFallback({ baseUrl: "https://api.example.com/v1", model: "m", messages: [] }),
    ).rejects.toThrow(/messages/);
  });
});
