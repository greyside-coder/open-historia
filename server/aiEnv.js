// The AI connection a `.env` file sets up, for the desktop app and a local
// server (never the website or the Android app, which have no server).
//
// One line picks where the game's AI goes:
//
//   OH_AI_TARGET=local   → LM Studio (or any OpenAI-compatible server) on this machine
//   OH_AI_TARGET=cloud   → a hosted OpenAI-compatible API, with its key kept here
//
// Each target has its own address and model, so switching is that one line.
// The key never leaves the server: the page is told only that the server holds
// one, and the AI relay adds it to requests bound for the cloud address
// (server.js, /api/ai/relay). Everything here is pure and tested
// (aiEnv.test.js); loadEnv.js reads the file into process.env first.

export const AI_TARGETS = Object.freeze(["local", "cloud"]);
export const AI_PROFILES = Object.freeze(["auto", "compact", "standard"]);
export const AI_STRUCTURED_MODES = Object.freeze(["auto", "tool", "json_schema", "json_object", "text_json"]);

export const DEFAULT_LOCAL_BASE_URL = "http://127.0.0.1:1234/v1";

// The header the page puts on a request whose key the server holds. The relay
// takes it off and, for the cloud address only, puts the key in its place.
export const SERVER_KEY_HEADER = "x-oh-server-key";

const text = (value) => (typeof value === "string" ? value.trim() : "");

const oneOf = (value, allowed, fallback) => {
  const lowered = text(value).toLowerCase();
  return allowed.includes(lowered) ? lowered : fallback;
};

// A number in [min, max], or null when absent or not a number. Out of range is
// clamped rather than dropped: a temperature of 3 was meant to be "high".
const boundedNumber = (value, { min, max, integer = false }) => {
  const raw = text(value);
  if (!raw) return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return null;
  const clamped = Math.min(max, Math.max(min, parsed));
  return integer ? Math.round(clamped) : clamped;
};

// An http(s) URL without a trailing slash, or "" when it is not one.
export const normalizeBaseUrl = (value) => {
  const raw = text(value);
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    if (parsed.username || parsed.password) return "";
    return parsed.href.replace(/\/+$/, "");
  } catch {
    return "";
  }
};

// The configuration the environment describes, or null when it describes none
// (no OH_AI_TARGET): the game then keeps whatever the player set up in Settings.
// `problems` lists what was read and ignored, for the server's start-up log.
export const readAiEnv = (env = {}) => {
  const rawTarget = text(env.OH_AI_TARGET).toLowerCase();
  if (!rawTarget || rawTarget === "off" || rawTarget === "none") return null;
  const problems = [];
  if (!AI_TARGETS.includes(rawTarget)) {
    problems.push(`OH_AI_TARGET must be "local" or "cloud" (it is "${rawTarget}"); the .env connection is off.`);
    return { target: null, problems };
  }
  const target = rawTarget;
  const local = target === "local";
  const rawBase = local ? (text(env.OH_AI_LOCAL_BASE_URL) || DEFAULT_LOCAL_BASE_URL) : text(env.OH_AI_CLOUD_BASE_URL);
  const baseUrl = normalizeBaseUrl(rawBase);
  if (!baseUrl) {
    problems.push(local
      ? `OH_AI_LOCAL_BASE_URL is not an http(s) address ("${rawBase}"); the .env connection is off.`
      : "OH_AI_CLOUD_BASE_URL is missing or not an http(s) address; the .env connection is off.");
    return { target: null, problems };
  }
  const model = text(local ? env.OH_AI_LOCAL_MODEL : env.OH_AI_CLOUD_MODEL);
  const apiKey = local ? text(env.OH_AI_LOCAL_API_KEY) : text(env.OH_AI_CLOUD_API_KEY);
  if (!local && !apiKey) problems.push("OH_AI_CLOUD_API_KEY is empty: requests go out without a key.");

  const temperature = boundedNumber(env.OH_AI_TEMPERATURE, { min: 0, max: 2 });
  if (text(env.OH_AI_TEMPERATURE) && temperature === null) problems.push("OH_AI_TEMPERATURE is not a number and is ignored.");
  const maxTokens = boundedNumber(env.OH_AI_MAX_TOKENS, { min: 256, max: 262144, integer: true });
  if (text(env.OH_AI_MAX_TOKENS) && maxTokens === null) problems.push("OH_AI_MAX_TOKENS is not a number and is ignored.");
  const contextTokens = boundedNumber(env.OH_AI_CONTEXT_TOKENS, { min: 4096, max: 2097152, integer: true });
  if (text(env.OH_AI_CONTEXT_TOKENS) && contextTokens === null) problems.push("OH_AI_CONTEXT_TOKENS is not a number and is ignored.");

  return {
    target,
    provider: "openai-compatible",
    baseUrl,
    model,
    apiKey,
    temperature,
    maxTokens,
    contextTokens,
    profile: oneOf(env.OH_AI_PROFILE, AI_PROFILES, "auto"),
    structuredMode: oneOf(env.OH_AI_STRUCTURED_MODE, AI_STRUCTURED_MODES, local ? "json_schema" : "auto"),
    problems,
  };
};

// What the page is told: everything but the key. `revision` changes whenever a
// setting the page applies changes, so the page re-applies the .env connection
// only after the file was edited, and a player's own edits in Settings stand
// until then.
export const publicAiEnv = (config) => {
  if (!config?.target) return { enabled: false };
  const shown = {
    enabled: true,
    target: config.target,
    provider: config.provider,
    endpoint: config.baseUrl,
    model: config.model,
    temperature: config.temperature,
    maxTokens: config.maxTokens,
    contextTokens: config.contextTokens,
    profile: config.profile,
    structuredMode: config.structuredMode,
    serverKey: Boolean(config.apiKey),
  };
  return { ...shown, revision: revisionOf(shown) };
};

// A short, stable fingerprint (FNV-1a) of what the page applies.
const revisionOf = (value) => {
  const source = JSON.stringify(value);
  let hash = 0x811c9dc5;
  for (let index = 0; index < source.length; index += 1) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
};

// The key the relay may add to a request for `targetUrl`: the configured key,
// and only when the request goes to the configured address (same origin, and a
// path under the configured base). Anything else gets nothing, so a page cannot
// send the key to another server by asking for it.
export const serverKeyFor = (config, targetUrl) => {
  if (!config?.target || !config.apiKey) return "";
  let base;
  let target;
  try {
    base = new URL(config.baseUrl);
    target = targetUrl instanceof URL ? targetUrl : new URL(String(targetUrl ?? ""));
  } catch {
    return "";
  }
  if (base.origin !== target.origin) return "";
  const basePath = base.pathname.replace(/\/+$/, "");
  if (basePath && target.pathname !== basePath && !target.pathname.startsWith(`${basePath}/`)) return "";
  return config.apiKey;
};
