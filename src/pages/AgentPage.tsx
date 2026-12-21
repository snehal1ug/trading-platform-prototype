import { useMemo, useState } from "react";
import { DataBadge } from "../components/system/DataBadge";
import { FormulaNote } from "../components/system/FormulaNote";
import { Tabs } from "../components/system/Tabs";
import { getExpiries, getIndexById } from "../data/indices";
import {
  CUSTOM_ENDPOINT_PRESETS,
  PINE_SCRIPTS,
  PROVIDERS,
  type ProviderDefinition,
} from "../data/market";
import { generateOptionChain } from "../data/optionChain";
import { formatINR } from "../lib/format";
import { maxPain, predictExpiryBias, pcr, straddleStrangle } from "../lib/optionsMath";
import { useMarketStore } from "../store/useMarketStore";
import { useTradingStore } from "../store/useTradingStore";
import type { ProviderConnectionConfig } from "../types/trade";

type AgentTab = "control" | "providers" | "pine";

const CUSTOM_PROVIDER: ProviderDefinition = {
  id: "custom",
  name: "Custom provider",
  baseUrl: "",
  defaultModel: "",
  models: [],
  note: "Bring any OpenAI-compatible endpoint",
};

function makeConnectionId(): string {
  return `conn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function runSimulatedAgent(indexId: string, expiryDate: string) {
  const index = getIndexById(indexId as Parameters<typeof getIndexById>[0]);
  const chain = generateOptionChain(index, expiryDate);
  const maxPainStrike = maxPain(chain);
  const totalPutOI = chain.reduce((sum, row) => sum + row.putOI, 0);
  const totalCallOI = chain.reduce((sum, row) => sum + row.callOI, 0);
  const pcrValue = pcr(totalPutOI, totalCallOI);
  const straddle = straddleStrangle(chain, index.spot);
  const straddlePremium = straddle?.straddlePremium ?? 0;
  const support = index.spot * 0.992;
  const resistance = index.spot * 1.008;
  const momentumPct = ((index.spot - index.previousClose) / index.previousClose) * 100;
  const prediction = predictExpiryBias({
    spot: index.spot,
    maxPainStrike,
    pcrValue,
    straddlePremium,
    support,
    resistance,
    momentumPct,
  });
  return {
    index,
    maxPainStrike,
    pcrValue,
    straddlePremium,
    prediction,
    inputs: `Spot ${formatINR(index.spot)} · Max pain ${formatINR(maxPainStrike)} · PCR ${pcrValue.toFixed(2)} · ATM straddle ${formatINR(straddlePremium)} · Momentum ${momentumPct.toFixed(2)}% · S1 ${formatINR(support)} / R1 ${formatINR(resistance)}`,
  };
}

export function AgentPage() {
  const selectedIndexId = useMarketStore((state) => state.selectedIndexId);
  const selectedExpiry = useMarketStore((state) => state.selectedExpiry);
  const index = getIndexById(selectedIndexId);
  const effectiveExpiry = getExpiries(index).find((option) => option.date === selectedExpiry) ?? getExpiries(index)[0];

  const killSwitch = useTradingStore((state) => state.killSwitch);
  const setKillSwitch = useTradingStore((state) => state.setKillSwitch);
  const sessionLocked = useTradingStore((state) => state.sessionLocked);
  const providerConnections = useTradingStore((state) => state.providerConnections);
  const addProviderConnection = useTradingStore((state) => state.addProviderConnection);
  const updateProviderConnection = useTradingStore((state) => state.updateProviderConnection);
  const removeProviderConnection = useTradingStore((state) => state.removeProviderConnection);

  const [tab, setTab] = useState<AgentTab>("control");
  const [agentRun, setAgentRun] = useState<ReturnType<typeof runSimulatedAgent> | null>(null);

  // Provider form state. apiKey is component memory only and is never written to the store or audit log.
  const [providerId, setProviderId] = useState<string>("gemini");
  const [label, setLabel] = useState("Gemini primary");
  const [baseUrl, setBaseUrl] = useState(PROVIDERS[0].baseUrl);
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState(PROVIDERS[0].defaultModel);
  const [availableModels, setAvailableModels] = useState<string[]>(PROVIDERS[0].models);
  const [fallbackModels, setFallbackModels] = useState<string[]>([]);
  const [customName, setCustomName] = useState("");
  const [customModels, setCustomModels] = useState("");
  const [presetId, setPresetId] = useState("");
  const [fetchNote, setFetchNote] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [fallbackLog, setFallbackLog] = useState<Record<string, string[]>>({});

  const [pineCategory, setPineCategory] = useState("ALL");
  const [copiedPineId, setCopiedPineId] = useState<string | null>(null);

  const providerDef = providerId === "custom" ? CUSTOM_PROVIDER : PROVIDERS.find((item) => item.id === providerId) ?? PROVIDERS[0];
  const pineCategories = useMemo(() => Array.from(new Set(PINE_SCRIPTS.map((item) => item.category))), []);
  const visiblePine = PINE_SCRIPTS.filter((item) => pineCategory === "ALL" || item.category === pineCategory);

  const selectProvider = (nextId: string) => {
    setProviderId(nextId);
    setFetchNote(null);
    setFormError(null);
    setFallbackModels([]);
    if (nextId === "custom") {
      setLabel("");
      setBaseUrl("");
      setModel("");
      setAvailableModels([]);
      setCustomName("");
      setCustomModels("");
      setPresetId("");
      return;
    }
    const def = PROVIDERS.find((item) => item.id === nextId) ?? PROVIDERS[0];
    setLabel(`${def.name} connection`);
    setBaseUrl(def.baseUrl);
    setModel(def.defaultModel);
    setAvailableModels(def.models);
  };

  const applyPreset = (nextPresetId: string) => {
    setPresetId(nextPresetId);
    const preset = CUSTOM_ENDPOINT_PRESETS.find((item) => item.id === nextPresetId);
    if (!preset) return;
    setProviderId("custom");
    setLabel(preset.name);
    setCustomName(preset.name);
    setBaseUrl(preset.baseUrl);
    setAvailableModels(preset.models);
    setCustomModels(preset.models.join(", "));
    setModel(preset.models[0] ?? "");
    setFallbackModels([]);
  };

  const fetchModels = () => {
    // Simulated GET {baseUrl}/models — no network call and no key transmitted.
    if (!baseUrl.trim()) {
      setFormError("Enter a base URL before fetching models.");
      return;
    }
    const def = providerId === "custom" ? null : providerDef;
    const models = def
      ? def.models
      : customModels
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean);
    if (!models.length) {
      setFormError("No models available for this endpoint. Enter at least one model id.");
      return;
    }
    setAvailableModels(models);
    if (!models.includes(model)) setModel(models[0]);
    setFormError(null);
    setFetchNote(
      `Simulated GET ${baseUrl.replace(/\/$/, "")}/models returned ${models.length} models (no network call; key never sent).`,
    );
  };

  const toggleFallback = (modelId: string) => {
    setFallbackModels((prev) =>
      prev.includes(modelId) ? prev.filter((item) => item !== modelId) : [...prev, modelId],
    );
  };

  const handleAddConnection = () => {
    if (!baseUrl.trim()) {
      setFormError("Base URL is required.");
      return;
    }
    if (!model.trim()) {
      setFormError("Pick a model first.");
      return;
    }
    if (providerId === "custom" && !customName.trim() && !label.trim()) {
      setFormError("Give the custom provider a name.");
      return;
    }
    const connection: ProviderConnectionConfig = {
      id: makeConnectionId(),
      providerId,
      label: label.trim() || customName.trim() || providerDef.name,
      baseUrl: baseUrl.trim(),
      model,
      fallbackModels: fallbackModels.filter((item) => item !== model),
      status: "idle",
    };
    addProviderConnection(connection);
    setApiKey("");
    setFetchNote("Connection saved. API key was not stored, logged or sent anywhere.");
    setFormError(null);
  };

  const testFallback = (connection: ProviderConnectionConfig) => {
    const chainModels = [connection.model, ...connection.fallbackModels];
    const log: string[] = [];
    let succeeded = false;
    chainModels.forEach((modelId, idx) => {
      if (succeeded) return;
      if (idx === 0 && chainModels.length > 1) {
        log.push(`${modelId}: HTTP 429 rate limited → falling back`);
      } else if (idx === 0 && chainModels.length === 1) {
        log.push(`${modelId}: simulated response OK (add a fallback model to test failover)`);
        succeeded = true;
      } else {
        log.push(`${modelId}: simulated response OK`);
        succeeded = true;
      }
    });
    setFallbackLog((prev) => ({ ...prev, [connection.id]: log }));
    updateProviderConnection(connection.id, { status: succeeded ? "connected" : "error" });
  };

  const copyPine = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedPineId(id);
      window.setTimeout(() => setCopiedPineId((current) => (current === id ? null : current)), 1600);
    } catch {
      setCopiedPineId(null);
    }
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <div className="eyebrow">AI Agent · Issue #2</div>
          <h1>AI Agent Control Room</h1>
          <p className="page-subtitle">
            Agent status, provider connections with model fallback, and the Pine Script library. Analysis is simulated
            and paper-only; API keys stay in memory and are never stored or logged.
          </p>
        </div>
        <div className="page-header__right">
          <DataBadge />
        </div>
      </header>

      <div className="news-toolbar">
        <Tabs
          ariaLabel="AI agent sections"
          active={tab}
          onChange={setTab}
          tabs={[
            { id: "control", label: "Control Room" },
            { id: "providers", label: "Providers", count: providerConnections.length },
            { id: "pine", label: "Pine Library", count: PINE_SCRIPTS.length },
          ]}
        />
      </div>

      {tab === "control" ? (
        <>
          <div className="grid-2">
            <section className="card">
              <div className="card__header">
                <div>
                  <h2>Agent Safety State</h2>
                  <p className="card__subtitle">Kill switch and session lock apply to the agent and paper auto-trading instantly.</p>
                </div>
                <DataBadge />
              </div>
              <div className="agent-state">
                <div className={`agent-state__row${killSwitch ? " agent-state__row--danger" : ""}`}>
                  <div>
                    <strong>Kill switch</strong>
                    <span>{killSwitch ? "ACTIVE — agent and auto-trading stopped" : "Armed — no halt active"}</span>
                  </div>
                  <button
                    type="button"
                    className={killSwitch ? "btn-secondary" : "btn-danger"}
                    onClick={() => {
                      if (killSwitch) {
                        setKillSwitch(false);
                      } else if (
                        window.confirm("Activate KILL SWITCH? This stops the AI agent and paper auto-trading immediately.")
                      ) {
                        setKillSwitch(true);
                      }
                    }}
                  >
                    {killSwitch ? "Release kill switch" : "Activate kill switch"}
                  </button>
                </div>
                <div className="agent-state__row">
                  <div>
                    <strong>Session lock</strong>
                    <span>{sessionLocked ? "Locked — UI changes require unlock" : "Unlocked"}</span>
                  </div>
                  <span className={`pill ${sessionLocked ? "pill--warn" : "pill--neutral"}`}>
                    {sessionLocked ? "🔒 Locked" : "🔓 Unlocked"}
                  </span>
                </div>
                <div className="agent-state__row">
                  <div>
                    <strong>Live orders</strong>
                    <span>Locked until owner approval after paper + backtest validation.</span>
                  </div>
                  <span className="pill pill--warn">🔒 Locked</span>
                </div>
              </div>
            </section>

            <section className="card">
              <div className="card__header">
                <div>
                  <h2>Simulated Agent Run</h2>
                  <p className="card__subtitle">
                    Runs the expiry-bias model for {index.name}. No LLM is called in this prototype.
                  </p>
                </div>
                <DataBadge />
              </div>
              <div className="agent-run__controls">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={killSwitch || !effectiveExpiry}
                  onClick={() => {
                    if (!effectiveExpiry) return;
                    setAgentRun(runSimulatedAgent(selectedIndexId, effectiveExpiry.date));
                  }}
                >
                  Run simulated analysis
                </button>
                <span className="stat-hint">
                  {killSwitch
                    ? "Kill switch is active — agent runs are blocked."
                    : effectiveExpiry
                      ? `Target: ${index.name} · ${effectiveExpiry.label}`
                      : "No expiry available."}
                </span>
              </div>
              {agentRun ? (
                <div className="agent-result">
                  <div className="agent-result__head">
                    <span className={`pill ${agentRun.prediction.bias === "Bullish" ? "pill--up" : agentRun.prediction.bias === "Bearish" ? "pill--down" : "pill--warn"}`}>
                      {agentRun.prediction.bias}
                    </span>
                    <span className="stat-hint">
                      Confidence {agentRun.prediction.confidence}% · Expected move {formatINR(agentRun.prediction.expectedMoveLow)} –{" "}
                      {formatINR(agentRun.prediction.expectedMoveHigh)} ({agentRun.prediction.expectedMovePct.toFixed(2)}%)
                    </span>
                  </div>
                  <ul className="reason-list">
                    {agentRun.prediction.reasons.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                  <FormulaNote
                    label="Model inputs"
                    formula="Bias score = max-pain gap + PCR regime + intraday momentum; expected move = spot ± ATM straddle"
                    inputs={agentRun.inputs}
                  />
                </div>
              ) : (
                <p className="stat-hint">Run the simulated model to see bias, confidence, expected move and the inputs used.</p>
              )}
            </section>
          </div>
        </>
      ) : null}

      {tab === "providers" ? (
        <>
          <section className="card">
            <div className="card__header">
              <div>
                <h2>Provider Connections</h2>
                <p className="card__subtitle">
                  Multiple connections supported. Requests try the primary model first, then each fallback model on
                  timeout / 429 / 5xx.
                </p>
              </div>
              <DataBadge />
            </div>
            {providerConnections.length ? (
              <div className="connection-list">
                {providerConnections.map((connection) => {
                  const def = PROVIDERS.find((item) => item.id === connection.providerId);
                  return (
                    <article key={connection.id} className="connection-card">
                      <header className="connection-card__head">
                        <div>
                          <h3>
                            {connection.label} <span className="pill pill--neutral">{def?.name ?? "Custom"}</span>
                          </h3>
                          <p className="stat-hint">
                            {connection.baseUrl} · key not stored · status{" "}
                            <span className={connection.status === "connected" ? "text-up" : connection.status === "error" ? "text-down" : ""}>
                              {connection.status}
                            </span>
                          </p>
                        </div>
                        <div className="connection-card__actions">
                          <button type="button" className="btn-secondary" onClick={() => testFallback(connection)}>
                            Test fallback (simulated)
                          </button>
                          <button type="button" className="btn-danger" onClick={() => removeProviderConnection(connection.id)}>
                            Remove
                          </button>
                        </div>
                      </header>
                      <ol className="fallback-chain">
                        <li>
                          <span className="pill pill--info">Primary</span> {connection.model}
                        </li>
                        {connection.fallbackModels.map((fallback) => (
                          <li key={fallback}>
                            <span className="pill pill--neutral">Fallback</span> {fallback}
                          </li>
                        ))}
                        {!connection.fallbackModels.length ? (
                          <li className="stat-hint">No fallback models configured.</li>
                        ) : null}
                      </ol>
                      {fallbackLog[connection.id] ? (
                        <ul className="reason-list">
                          {fallbackLog[connection.id].map((line) => (
                            <li key={line}>{line}</li>
                          ))}
                        </ul>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="empty-state">
                No provider connections yet. Add Gemini, OpenRouter, DeepSeek, an OpenAI-compatible endpoint or a custom
                provider below. API keys are optional in this simulated build and are never persisted.
              </div>
            )}
          </section>

          <section className="card">
            <div className="card__header">
              <div>
                <h2>Add Provider Connection</h2>
                <p className="card__subtitle">API key stays in component memory only; it is masked, never stored and never logged.</p>
              </div>
              <DataBadge />
            </div>
            <div className="provider-form">
              <label className="field">
                <span>Provider</span>
                <select value={providerId} onChange={(event) => selectProvider(event.target.value)}>
                  {PROVIDERS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                  <option value="custom">Custom provider (OpenAI-compatible)</option>
                </select>
              </label>
              {providerId === "custom" ? (
                <label className="field">
                  <span>OpenAI-compatible preset</span>
                  <select value={presetId} onChange={(event) => applyPreset(event.target.value)}>
                    <option value="">Choose a preset (optional)</option>
                    {CUSTOM_ENDPOINT_PRESETS.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.name} — {preset.baseUrl}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <label className="field">
                <span>Connection label</span>
                <input
                  type="text"
                  value={label}
                  placeholder="e.g. Gemini primary"
                  onChange={(event) => setLabel(event.target.value)}
                />
              </label>
              <label className="field">
                <span>Base URL</span>
                <input
                  type="url"
                  value={baseUrl}
                  placeholder="https://api.example.com/v1"
                  onChange={(event) => setBaseUrl(event.target.value)}
                />
              </label>
              <label className="field">
                <span>API key (session only, masked)</span>
                <input
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Never stored · never logged"
                  value={apiKey}
                  onChange={(event) => setApiKey(event.target.value)}
                />
              </label>
              <div className="field">
                <span>Model</span>
                <div className="model-row">
                  <select value={model} onChange={(event) => setModel(event.target.value)}>
                    {!availableModels.length ? <option value="">No models fetched yet</option> : null}
                    {availableModels.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                  <button type="button" className="btn-secondary" onClick={fetchModels}>
                    Fetch /models (simulated)
                  </button>
                </div>
              </div>
              {providerId === "custom" ? (
                <label className="field">
                  <span>Custom model ids (comma separated)</span>
                  <input
                    type="text"
                    value={customModels}
                    placeholder="model-a, model-b"
                    onChange={(event) => {
                      setCustomModels(event.target.value);
                      setAvailableModels(
                        event.target.value
                          .split(",")
                          .map((item) => item.trim())
                          .filter(Boolean),
                      );
                    }}
                  />
                </label>
              ) : null}
              <div className="field provider-form__wide">
                <span>Fallback chain (tried in order after the primary model)</span>
                <div className="fallback-picker">
                  {availableModels
                    .filter((item) => item !== model)
                    .map((item) => {
                      const active = fallbackModels.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          className={`fallback-pick${active ? " fallback-pick--active" : ""}`}
                          aria-pressed={active}
                          onClick={() => toggleFallback(item)}
                        >
                          {active ? "✓ " : "+ "}
                          {item}
                        </button>
                      );
                    })}
                  {availableModels.filter((item) => item !== model).length === 0 ? (
                    <span className="stat-hint">Fetch models to configure fallbacks.</span>
                  ) : null}
                </div>
              </div>
            </div>
            {fetchNote ? <p className="stat-hint">{fetchNote}</p> : null}
            {formError ? <p className="form-error">{formError}</p> : null}
            <div className="modal__actions">
              <button type="button" className="btn-primary" onClick={handleAddConnection}>
                Save connection
              </button>
            </div>
            <FormulaNote
              label="Fallback rule"
              formula="attempt(primary) → on timeout / 429 / 5xx → attempt(fallback[0]) → … → surface error"
              inputs={`Configured connections ${providerConnections.length} · keys stored 0 · provider endpoint ${providerDef.baseUrl || "custom"}`}
            />
          </section>
        </>
      ) : null}

      {tab === "pine" ? (
        <section className="card">
          <div className="card__header">
            <div>
              <h2>Pine Script Library</h2>
              <p className="card__subtitle">Copy-ready Pine v5 indicators and strategies for TradingView. Educational only.</p>
            </div>
            <DataBadge />
          </div>
          <div className="radar-controls">
            <label className="field field--inline">
              <span>Category</span>
              <select value={pineCategory} onChange={(event) => setPineCategory(event.target.value)}>
                <option value="ALL">All categories</option>
                {pineCategories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="pine-grid">
            {visiblePine.map((item) => (
              <article key={item.id} className="pine-card">
                <header className="pine-card__head">
                  <div>
                    <h3>{item.title}</h3>
                    <p className="stat-hint">{item.description}</p>
                  </div>
                  <span className="pill pill--info">{item.category}</span>
                </header>
                <pre className="pine-code">
                  <code>{item.code}</code>
                </pre>
                <button type="button" className="btn-secondary" onClick={() => copyPine(item.id, item.code)}>
                  {copiedPineId === item.id ? "Copied ✓" : "Copy script"}
                </button>
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
