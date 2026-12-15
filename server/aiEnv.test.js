import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_LOCAL_BASE_URL, normalizeBaseUrl, publicAiEnv, readAiEnv, serverKeyFor } from "./aiEnv.js";

test("no OH_AI_TARGET: no .env connection, the player's Settings stand", () => {
  assert.equal(readAiEnv({}), null);
  assert.equal(readAiEnv({ OH_AI_TARGET: "off" }), null);
  assert.deepEqual(publicAiEnv(null), { enabled: false });
});

test("local target defaults to LM Studio and starts structured output at json_schema", () => {
  const config = readAiEnv({ OH_AI_TARGET: "local", OH_AI_LOCAL_MODEL: "gemma-4-12b-qat" });
  assert.equal(config.target, "local");
  assert.equal(config.baseUrl, DEFAULT_LOCAL_BASE_URL);
  assert.equal(config.model, "gemma-4-12b-qat");
  assert.equal(config.structuredMode, "json_schema");
  assert.equal(config.profile, "auto");
  assert.deepEqual(config.problems, []);
});

test("the one-line switch: the same file, cloud picks the cloud address, model and key", () => {
  const env = {
    OH_AI_LOCAL_BASE_URL: "http://127.0.0.1:1234/v1",
    OH_AI_LOCAL_MODEL: "local-model",
    OH_AI_CLOUD_BASE_URL: "https://openrouter.ai/api/v1/",
    OH_AI_CLOUD_MODEL: "cloud-model",
    OH_AI_CLOUD_API_KEY: "sk-secret",
  };
  const local = readAiEnv({ ...env, OH_AI_TARGET: "local" });
  const cloud = readAiEnv({ ...env, OH_AI_TARGET: "CLOUD" });
  assert.equal(local.model, "local-model");
  assert.equal(local.apiKey, "");
  assert.equal(cloud.baseUrl, "https://openrouter.ai/api/v1");
  assert.equal(cloud.model, "cloud-model");
  assert.equal(cloud.apiKey, "sk-secret");
  assert.equal(cloud.structuredMode, "auto");
});

test("sampling settings are read, clamped, and bad values reported", () => {
  const config = readAiEnv({ OH_AI_TARGET: "local", OH_AI_TEMPERATURE: "3", OH_AI_MAX_TOKENS: "4096.4", OH_AI_CONTEXT_TOKENS: "abc", OH_AI_PROFILE: "Compact" });
  assert.equal(config.temperature, 2);
  assert.equal(config.maxTokens, 4096);
  assert.equal(config.contextTokens, null);
  assert.equal(config.profile, "compact");
  assert.equal(config.problems.length, 1);
});

test("an unknown target or a missing cloud address turns the .env connection off, with a reason", () => {
  assert.equal(readAiEnv({ OH_AI_TARGET: "moon" }).target, null);
  const missing = readAiEnv({ OH_AI_TARGET: "cloud" });
  assert.equal(missing.target, null);
  assert.match(missing.problems[0], /OH_AI_CLOUD_BASE_URL/);
  assert.equal(publicAiEnv(missing).enabled, false);
});

test("normalizeBaseUrl keeps http(s) only and drops credentials", () => {
  assert.equal(normalizeBaseUrl("http://127.0.0.1:1234/v1/"), "http://127.0.0.1:1234/v1");
  assert.equal(normalizeBaseUrl("file:///etc/passwd"), "");
  assert.equal(normalizeBaseUrl("https://user:pass@example.com/v1"), "");
  assert.equal(normalizeBaseUrl("not a url"), "");
});

test("the page is never told the key, and the revision follows the settings", () => {
  const config = readAiEnv({ OH_AI_TARGET: "cloud", OH_AI_CLOUD_BASE_URL: "https://api.example.com/v1", OH_AI_CLOUD_API_KEY: "sk-secret" });
  const shown = publicAiEnv(config);
  assert.equal(shown.serverKey, true);
  assert.equal(JSON.stringify(shown).includes("sk-secret"), false);
  const again = publicAiEnv(readAiEnv({ OH_AI_TARGET: "cloud", OH_AI_CLOUD_BASE_URL: "https://api.example.com/v1", OH_AI_CLOUD_API_KEY: "sk-other" }));
  assert.equal(again.revision, shown.revision, "a new key alone does not re-apply the page's setup");
  const changed = publicAiEnv(readAiEnv({ OH_AI_TARGET: "cloud", OH_AI_CLOUD_BASE_URL: "https://api.example.com/v1", OH_AI_CLOUD_API_KEY: "sk-secret", OH_AI_TEMPERATURE: "0.4" }));
  assert.notEqual(changed.revision, shown.revision);
});

test("the relay adds the key only for the configured address", () => {
  const config = readAiEnv({ OH_AI_TARGET: "cloud", OH_AI_CLOUD_BASE_URL: "https://api.example.com/v1", OH_AI_CLOUD_API_KEY: "sk-secret" });
  assert.equal(serverKeyFor(config, "https://api.example.com/v1/chat/completions"), "sk-secret");
  assert.equal(serverKeyFor(config, new URL("https://api.example.com/v1/models")), "sk-secret");
  assert.equal(serverKeyFor(config, "https://api.example.com/v2/chat/completions"), "");
  assert.equal(serverKeyFor(config, "https://api.example.com.evil.test/v1/chat/completions"), "");
  assert.equal(serverKeyFor(config, "http://api.example.com/v1/chat/completions"), "");
  assert.equal(serverKeyFor(null, "https://api.example.com/v1/chat/completions"), "");
});
