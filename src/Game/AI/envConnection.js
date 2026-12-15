// The AI connection the server's .env file sets up (server/aiEnv.js), applied
// to this browser's Connections and Fallback list.
//
// The file is the authority while it says something new: each time its
// settings change (`revision`), the .env Connection and its entry are written
// again and the entry goes to the top of the list, so the one-line switch
// between `OH_AI_TARGET=local` and `cloud` takes effect on the next start. Until
// the file changes again, what the player does in Settings stands (they may
// move the entry, change its model, or remove it).
//
// planEnvAiSetup is pure and tested (envConnection.test.js); applyEnvAiConfig
// fetches the server's answer and writes the plan.

import { logDebugEvent } from "../../runtime/debugLog.js";
import { REQUEST_BUDGET_KEYS } from "./requestBudget.js";
import { LOCAL_CONTEXT_TOKENS_KEY, PROMPT_PROFILE_KEY } from "./promptProfile.js";
import { getConnections, getFallbackList, getTaskPicks, replaceAiSetup } from "./providerConfig.js";

export const ENV_CONNECTION_ID = "conn_env";
export const ENV_ENTRY_ID = "entry_env";
export const ENV_REVISION_KEY = "ai_env_revision";

const connectionName = (config) => (config.target === "local" ? "Local model (.env)" : "Cloud API (.env)");

// The request-body settings the file names, as the entry's custom parameters
// (main.jsx parseCustomParams merges them last, so they win over the game's own).
export const envCustomParams = (config) => {
  const params = {};
  if (Number.isFinite(config?.temperature)) params.temperature = config.temperature;
  if (Number.isFinite(config?.maxTokens)) params.max_tokens = config.maxTokens;
  return Object.keys(params).length ? JSON.stringify(params) : "";
};

// The setup after applying `config` to `state` ({ connections, list, picks,
// revision }), and the settings to store beside it; null when nothing changes.
export const planEnvAiSetup = (state, config) => {
  const connections = Array.isArray(state?.connections) ? state.connections : [];
  const list = Array.isArray(state?.list) ? state.list : [];
  const picks = state?.picks && typeof state.picks === "object" ? state.picks : {};
  const hadEnv = connections.some((connection) => connection.id === ENV_CONNECTION_ID);

  if (!config?.enabled) {
    if (!hadEnv && !state?.revision) return null;
    // The file no longer sets a connection: what it set up goes with it.
    return {
      connections: connections.filter((connection) => connection.id !== ENV_CONNECTION_ID),
      list: list.filter((entry) => entry.id !== ENV_ENTRY_ID),
      picks: Object.fromEntries(Object.entries(picks).filter(([, entryId]) => entryId !== ENV_ENTRY_ID)),
      settings: { [ENV_REVISION_KEY]: null },
      summary: "the .env file no longer sets an AI connection; its Connection and entry were removed",
    };
  }
  if (state?.revision === config.revision && hadEnv) return null;

  const connection = {
    id: ENV_CONNECTION_ID,
    provider: config.provider || "openai-compatible",
    name: connectionName(config),
    apiKey: "",
    endpoint: config.endpoint,
    customParams: envCustomParams(config),
    toolStrict: false,
    suggestedModel: config.model || "",
    managed: "env",
    serverKey: config.serverKey === true,
  };
  const entry = {
    id: ENV_ENTRY_ID,
    connectionId: ENV_CONNECTION_ID,
    model: config.model || "",
    customParamsOverride: "",
    structuredMode: config.structuredMode || "auto",
  };
  const compact = config.profile === "compact" || (config.profile !== "standard" && config.target === "local");
  return {
    connections: [connection, ...connections.filter((item) => item.id !== ENV_CONNECTION_ID)],
    list: [entry, ...list.filter((item) => item.id !== ENV_ENTRY_ID)],
    // A task pick would start that task on another entry, past the model the
    // file names: the picks go, except those already on the .env entry.
    picks: Object.fromEntries(Object.entries(picks).filter(([, entryId]) => entryId === ENV_ENTRY_ID)),
    settings: {
      [ENV_REVISION_KEY]: config.revision,
      [PROMPT_PROFILE_KEY]: config.profile || "auto",
      [LOCAL_CONTEXT_TOKENS_KEY]: Number.isFinite(config.contextTokens) ? String(config.contextTokens) : null,
      // A small model is asked as few times as possible: no lookup rounds,
      // one request a time skip (requestBudget.js, "My key has no request limit" off).
      ...(compact ? { [REQUEST_BUDGET_KEYS.noRequestLimit]: "0" } : {}),
    },
    summary: `${connectionName(config)} -> ${config.endpoint}${config.model ? ` (${config.model})` : ""}, prompt profile ${config.profile || "auto"}, at the top of the Fallback list`,
  };
};

const readStored = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const writeStored = (key, value) => {
  try {
    if (value === null || value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, String(value));
  } catch {
    // Private-mode storage: the setup stays as it was.
  }
};

// Asks the server for the .env connection and applies it. Never throws: a
// build without a server, or a server that answers nothing, leaves the
// player's setup as it is.
export async function applyEnvAiConfig({ fetchImpl = typeof fetch === "function" ? fetch : null } = {}) {
  if (!fetchImpl || typeof localStorage === "undefined") return false;
  let config;
  try {
    const response = await fetchImpl("/api/ai/env-config", { headers: { Accept: "application/json" } });
    if (!response.ok) return false;
    config = await response.json();
  } catch {
    return false;
  }
  if (!config || typeof config !== "object") return false;
  const plan = planEnvAiSetup({
    connections: getConnections(),
    list: getFallbackList(),
    picks: getTaskPicks(),
    revision: readStored(ENV_REVISION_KEY),
  }, config);
  if (!plan) return false;
  for (const [key, value] of Object.entries(plan.settings)) writeStored(key, value);
  replaceAiSetup(plan);
  logDebugEvent("setting", `AI from the .env file: ${plan.summary}.`);
  return true;
}
