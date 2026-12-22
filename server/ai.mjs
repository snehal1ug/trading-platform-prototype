/**
 * Server-side AI provider proxy with real /models discovery and a fallback chain.
 *
 * Security rules:
 *  - Provider API keys are accepted per request only in the `X-Provider-Key` header.
 *    They are NEVER stored, logged, echoed or included in error messages/URLs.
 *  - Only OpenAI-compatible endpoints are called: GET {baseUrl}/models and
 *    POST {baseUrl}/chat/completions.
 *  - Fallback chain: primary model first, then each fallback model in order. The
 *    next model is tried on timeout, network error, 401/403/404, 408, 425, 429
 *    or any 5xx response.
 */

export class AiProxyError extends Error {
  constructor(message, { status = 502, attempts = [] } = {}) {
    super(message);
    this.name = "AiProxyError";
    this.status = status;
    this.attempts = attempts;
  }
}

export function normalizeBaseUrl(raw) {
  const value = String(raw ?? "").trim().replace(/\/+$/, "");
  if (!value) throw new AiProxyError("baseUrl is required.", { status: 400 });
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new AiProxyError("baseUrl must be a valid URL.", { status: 400 });
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new AiProxyError("baseUrl must use http or https.", { status: 400 });
  }
  return value;
}

function isFallbackStatus(status) {
  return status === 401 || status === 403 || status === 404 || status === 408 || status === 425 || status === 429 || status >= 500;
}

function authHeaders(apiKey) {
  const headers = { Accept: "application/json" };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  return headers;
}

async function requestJson(fetchImpl, url, options, timeoutMs, label) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, { ...options, signal: controller.signal });
    let payload = null;
    const text = await response.text();
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = null;
      }
    }
    if (!response.ok) {
      const detail =
        payload?.error?.message ?? payload?.error?.code ?? payload?.message ?? `HTTP ${response.status}`;
      const error = new AiProxyError(`${label}: HTTP ${response.status} — ${String(detail).slice(0, 160)}`, {
        status: response.status === 429 ? 429 : 502,
      });
      error.providerStatus = response.status;
      error.fallbackEligible = isFallbackStatus(response.status);
      throw error;
    }
    return payload;
  } catch (error) {
    if (error instanceof AiProxyError) throw error;
    const aborted = error?.name === "AbortError";
    const wrapped = new AiProxyError(
      aborted ? `${label}: request timed out after ${timeoutMs}ms` : `${label}: network error contacting provider`,
      { status: aborted ? 504 : 502 },
    );
    wrapped.fallbackEligible = true;
    throw wrapped;
  } finally {
    clearTimeout(timer);
  }
}

export function parseModelIds(payload) {
  const ids = new Set();
  const list = Array.isArray(payload?.data)
    ? payload.data
    : Array.isArray(payload?.models)
      ? payload.models
      : Array.isArray(payload)
        ? payload
        : [];
  for (const item of list) {
    const id =
      typeof item === "string"
        ? item
        : (item?.id ?? item?.name ?? item?.model);
    if (typeof id === "string" && id.trim()) ids.add(id.trim().replace(/^models\//, ""));
  }
  return [...ids].sort((a, b) => a.localeCompare(b));
}

export async function fetchProviderModels({ baseUrl, apiKey, fetchImpl = fetch, timeoutMs = 10000 }) {
  const base = normalizeBaseUrl(baseUrl);
  const payload = await requestJson(
    fetchImpl,
    `${base}/models`,
    { method: "GET", headers: authHeaders(apiKey) },
    timeoutMs,
    "Model discovery",
  );
  const models = parseModelIds(payload);
  if (!models.length) throw new AiProxyError("Provider returned no models.", { status: 502 });
  return { models, count: models.length, fetchedAt: new Date().toISOString() };
}

function extractContent(payload) {
  const choice = payload?.choices?.[0];
  const content = choice?.message?.content ?? choice?.text ?? payload?.message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === "string" ? part : part?.text ?? part?.content ?? ""))
      .join("");
  }
  return "";
}

export async function chatWithFallback({
  baseUrl,
  apiKey,
  model,
  fallbackModels = [],
  messages,
  maxTokens = 900,
  fetchImpl = fetch,
  timeoutMs = 20000,
}) {
  const base = normalizeBaseUrl(baseUrl);
  const primary = String(model ?? "").trim();
  if (!primary) throw new AiProxyError("model is required.", { status: 400 });
  if (!Array.isArray(messages) || !messages.length) {
    throw new AiProxyError("messages must be a non-empty array.", { status: 400 });
  }
  const cleanedMessages = messages.slice(0, 40).map((message) => {
    const role = ["system", "user", "assistant"].includes(message?.role) ? message.role : "user";
    const content = String(message?.content ?? "").slice(0, 8000);
    return { role, content };
  });
  const chain = [primary, ...fallbackModels.map((item) => String(item ?? "").trim()).filter(Boolean)]
    .filter((item, idx, arr) => arr.indexOf(item) === idx)
    .slice(0, 8);

  const attempts = [];
  let lastError = null;

  for (const candidate of chain) {
    const started = Date.now();
    try {
      const payload = await requestJson(
        fetchImpl,
        `${base}/chat/completions`,
        {
          method: "POST",
          headers: { ...authHeaders(apiKey), "Content-Type": "application/json" },
          body: JSON.stringify({
            model: candidate,
            messages: cleanedMessages,
            max_tokens: Math.max(64, Math.min(4000, Number(maxTokens) || 900)),
            temperature: 0.2,
          }),
        },
        timeoutMs,
        `Model ${candidate}`,
      );
      const content = extractContent(payload);
      if (!content.trim()) throw Object.assign(new AiProxyError(`Model ${candidate}: empty response.`, { status: 502 }), { fallbackEligible: true });
      attempts.push({ model: candidate, ok: true, ms: Date.now() - started });
      return { content, modelUsed: candidate, attempts, fetchedAt: new Date().toISOString() };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      attempts.push({
        model: candidate,
        ok: false,
        status: error?.providerStatus ?? error?.status,
        error: message,
        ms: Date.now() - started,
      });
      lastError = error;
      if (error instanceof AiProxyError && error.fallbackEligible === false) break;
    }
  }

  const failure = new AiProxyError(
    lastError ? `All models failed. Last error: ${lastError.message}` : "No models configured.",
    { status: lastError?.status === 429 ? 429 : 502, attempts },
  );
  throw failure;
}
