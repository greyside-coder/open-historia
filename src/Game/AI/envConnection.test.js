import assert from "node:assert/strict";
import test from "node:test";
import { ENV_CONNECTION_ID, ENV_ENTRY_ID, ENV_REVISION_KEY, envCustomParams, planEnvAiSetup } from "./envConnection.js";

const lmStudio = {
  enabled: true,
  target: "local",
  provider: "openai-compatible",
  endpoint: "http://127.0.0.1:1234/v1",
  model: "gemma-4-12b-qat",
  temperature: 0.7,
  maxTokens: 4096,
  contextTokens: 16384,
  profile: "auto",
  structuredMode: "json_schema",
  serverKey: false,
  revision: "r1",
};

const playerSetup = {
  connections: [{ id: "conn_gemini", provider: "gemini", name: "Gemini", apiKey: "key" }],
  list: [{ id: "entry_a", connectionId: "conn_gemini", model: "gemini-3.5-flash-lite" }],
  picks: { advisor: "entry_a" },
  revision: null,
};

test("the .env connection goes to the top of the list, the player's entries below it", () => {
  const plan = planEnvAiSetup(playerSetup, lmStudio);
  assert.equal(plan.connections[0].id, ENV_CONNECTION_ID);
  assert.equal(plan.connections[0].endpoint, "http://127.0.0.1:1234/v1");
  assert.equal(plan.connections[0].managed, "env");
  assert.equal(plan.list[0].id, ENV_ENTRY_ID);
  assert.equal(plan.list[0].model, "gemma-4-12b-qat");
  assert.equal(plan.list[0].structuredMode, "json_schema");
  assert.deepEqual(plan.list.slice(1).map((entry) => entry.id), ["entry_a"]);
  assert.deepEqual(plan.picks, {}, "a pick would start a task past the .env model");
  assert.equal(plan.settings[ENV_REVISION_KEY], "r1");
  assert.equal(plan.settings.ai_prompt_profile, "auto");
  assert.equal(plan.settings.ai_local_context_tokens, "16384");
  assert.equal(plan.settings.ai_no_request_limit, "0", "a local model is asked as few times as possible");
});

test("temperature and max_tokens ride as the entry's custom parameters", () => {
  assert.deepEqual(JSON.parse(envCustomParams(lmStudio)), { temperature: 0.7, max_tokens: 4096 });
  assert.equal(envCustomParams({ temperature: null, maxTokens: null }), "");
});

test("the same revision changes nothing, so the player's edits stand", () => {
  const applied = planEnvAiSetup(playerSetup, lmStudio);
  const state = { connections: applied.connections, list: [...applied.list].reverse(), picks: {}, revision: "r1" };
  assert.equal(planEnvAiSetup(state, lmStudio), null);
});

test("switching to cloud rewrites the same Connection and keeps the key on the server", () => {
  const applied = planEnvAiSetup(playerSetup, lmStudio);
  const cloud = { ...lmStudio, target: "cloud", endpoint: "https://openrouter.ai/api/v1", model: "some/model", serverKey: true, profile: "auto", revision: "r2" };
  const plan = planEnvAiSetup({ connections: applied.connections, list: applied.list, picks: {}, revision: "r1" }, cloud);
  assert.equal(plan.connections.filter((connection) => connection.id === ENV_CONNECTION_ID).length, 1);
  assert.equal(plan.connections[0].endpoint, "https://openrouter.ai/api/v1");
  assert.equal(plan.connections[0].apiKey, "", "the key is never in the browser");
  assert.equal(plan.connections[0].serverKey, true);
  assert.equal(plan.list[0].model, "some/model");
  assert.equal(plan.settings.ai_no_request_limit, undefined, "a cloud model keeps the player's request setting");
});

test("a file that no longer names a connection takes its Connection and entry away", () => {
  const applied = planEnvAiSetup(playerSetup, lmStudio);
  const plan = planEnvAiSetup({ connections: applied.connections, list: applied.list, picks: { advisor: ENV_ENTRY_ID }, revision: "r1" }, { enabled: false });
  assert.deepEqual(plan.connections.map((connection) => connection.id), ["conn_gemini"]);
  assert.deepEqual(plan.list.map((entry) => entry.id), ["entry_a"]);
  assert.deepEqual(plan.picks, {});
  assert.equal(planEnvAiSetup(playerSetup, { enabled: false }), null, "nothing to take away");
});
