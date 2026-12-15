import assert from "node:assert/strict";
import test from "node:test";
import {
  SHORTENED_MARK,
  capLine,
  capText,
  compactSystemBudget,
  compactSystemPrompt,
  normalizePromptProfile,
  profileForEntry,
  readProfileSettings,
  shapeRequestForProfile,
  shortDescription,
  slimTool,
  splitSections,
} from "./promptProfile.js";
import { validateGameplayPayload, getGameplayTool } from "./gameplaySchemas.js";

const local = (endpoint) => /127\.0\.0\.1|localhost/.test(String(endpoint));

test("auto: compact for a self-hosted server on this machine, the whole request elsewhere", () => {
  const lmStudio = { provider: "openai-compatible", endpoint: "http://127.0.0.1:1234/v1" };
  const gateway = { provider: "openai-compatible", endpoint: "https://openrouter.ai/api/v1" };
  assert.equal(profileForEntry(lmStudio, "auto", { isLocal: local }), "compact");
  assert.equal(profileForEntry(gateway, "auto", { isLocal: local }), "standard");
  assert.equal(profileForEntry({ provider: "gemini", endpoint: "" }, "auto", { isLocal: local }), "standard");
  assert.equal(profileForEntry(gateway, "compact", { isLocal: local }), "compact", "a chosen profile applies to every entry");
  assert.equal(profileForEntry(lmStudio, "standard", { isLocal: local }), "standard");
  assert.equal(profileForEntry({ provider: "agent" }, "compact", { isLocal: local }), "standard", "an Agent is never shortened");
  assert.equal(normalizePromptProfile("COMPACT"), "compact");
  assert.equal(normalizePromptProfile("tiny"), "auto");
});

test("the budget follows the window the model was loaded with", () => {
  assert.equal(compactSystemBudget(0), 30000);
  assert.equal(compactSystemBudget(8192), 20000);
  assert.equal(compactSystemBudget(16384), 30000);
  assert.equal(compactSystemBudget(65536), 40000);
});

test("readProfileSettings reads the stored choice and window, and survives a storage that throws", () => {
  const storage = new Map([["ai_prompt_profile", "compact"], ["ai_local_context_tokens", "16384"]]);
  assert.deepEqual(readProfileSettings({ getItem: (key) => storage.get(key) ?? null }), { setting: "compact", contextTokens: 16384 });
  assert.deepEqual(readProfileSettings({ getItem: () => { throw new Error("denied"); } }), { setting: "auto", contextTokens: 0 });
});

test("splitSections cuts at [Headings] that open a line, and never at a JSON line", () => {
  const sections = splitSections("Lead line\n[First]\na\n[{\"op\":1}]\n[Second — note] inline\nb");
  assert.deepEqual(sections.map((section) => section.title), ["", "First", "Second — note"]);
  assert.match(sections[1].text, /\[\{"op":1\}\]/);
});

test("capLine and capText keep the opening and say that they cut", () => {
  const line = `- Power [40 regions]: ${Array.from({ length: 40 }, (_, index) => `Region ${index}`).join(", ")}`;
  const cut = capLine(line, 120);
  assert.ok(cut.length <= 120 + SHORTENED_MARK.length + 1);
  assert.ok(cut.startsWith("- Power [40 regions]: Region 0, Region 1"));
  assert.ok(cut.endsWith(SHORTENED_MARK));
  const text = ["[Heading]", ...Array.from({ length: 50 }, (_, index) => `line ${index}`)].join("\n");
  const head = capText(text, 100);
  assert.ok(head.startsWith("[Heading]\nline 0"));
  assert.ok(head.length <= 100);
  const tail = capText(text, 100, { mode: "tail" });
  assert.ok(tail.startsWith("[Heading]\n"));
  assert.ok(tail.endsWith("line 49"));
  const both = capText(text, 120, { mode: "headTail" });
  assert.match(both, /line 0[\s\S]*shortened[\s\S]*line 49$/);
});

test("compactSystemPrompt drops, replaces and caps by rule, and meets its budget", () => {
  const filler = (count) => Array.from({ length: count }, (_, index) => `rule ${index} ${"x".repeat(80)}`).join("\n");
  const prompt = [
    "[PRIORITY — Difficulty: Medium]\nThe player's orders come first.",
    `[City Coordinates]\n${filler(100)}`,
    "[Social Media]\nWrite socialPosts: lots of them.",
    `[Game Map Description]\n- Player [3 regions]: A, B, C\n${filler(200)}`,
    `[Some Unknown Section]\n${filler(100)}`,
    "[Output]\nReturn JSON only.",
  ].join("\n\n");
  const { text, stats } = compactSystemPrompt(prompt, { budgetChars: 6000 });
  assert.ok(text.length <= 6500, `budget roughly kept (${text.length})`);
  assert.ok(text.includes("The player's orders come first."), "kept whole");
  assert.ok(text.includes("Return JSON only."), "the output contract is kept whole");
  assert.ok(!text.includes("[City Coordinates]"), "dropped");
  assert.ok(stats.dropped.includes("City Coordinates"));
  assert.match(text, /\[Social Media\]\nNot written in this game's answers/, "replaced");
  assert.ok(text.includes("- Player [3 regions]: A, B, C"), "the opening of the map, where the player is, is kept");
  assert.equal(stats.originalChars, prompt.length);
});

test("the language directive callAI appends survives any cap on the section before it", () => {
  const directive = "LANGUAGE: The player reads Turkish (tr). Write ALL natural-language text in Turkish.";
  const prompt = `[The World's Share]\n${"y ".repeat(3000)}\n\n${directive}`;
  const { text } = compactSystemPrompt(prompt, { budgetChars: 1500 });
  assert.ok(text.endsWith(directive), text.slice(-200));
});

test("a prompt already small is left as it is but for dropped sections", () => {
  const prompt = "[PRIORITY]\nShort.\n\n[Turns Premise]\nRound 1.";
  assert.equal(compactSystemPrompt(prompt).text, prompt);
});

test("shortDescription keeps the first sentence", () => {
  const long = "Polity changes made by this event. Each one names its polity by its full current name, never by a code or an id, and carries only what changed.";
  assert.equal(shortDescription(long), "Polity changes made by this event.");
  assert.equal(shortDescription("short"), "short");
});

test("the slim skip function keeps every required field and drops the optional branches", () => {
  const tool = getGameplayTool("jumpForward");
  const slim = slimTool(tool);
  const full = JSON.stringify(tool.schema).length;
  const small = JSON.stringify(slim.schema).length;
  assert.ok(small < full * 0.6, `the schema shrinks (${full} -> ${small})`);
  assert.equal(slim.name, tool.name);
  for (const field of tool.schema.required ?? []) assert.ok(slim.schema.properties[field], `required ${field} kept`);
  const impacts = slim.schema.properties.events.items.properties.impacts.properties;
  for (const kept of ["regionTransfers", "regionControlOps", "unitOps", "markerOps", "polityChanges", "actionIds"]) assert.ok(impacts[kept], `${kept} kept`);
  for (const dropped of ["reports", "strikes", "groupOps", "createdChats", "spyOps", "institutionLifecycleOps"]) assert.equal(impacts[dropped], undefined, `${dropped} dropped`);
  assert.equal(slim.schema.properties.socialPosts, undefined);
  assert.deepEqual(slim.schema.required, tool.schema.required);
});

test("an answer written to the slim function passes the full schema's check", () => {
  const answer = {
    events: [{
      date: "2016-01-10",
      title: "Cabinet crisis in Rome",
      description: "The coalition splits over the budget and the prime minister offers his resignation.",
      digest: "Italy's coalition splits over the budget.",
      impacts: { regionTransfers: [], unitOps: [] },
    }],
    stopDate: "2016-01-31",
    summary: "A month of domestic turmoil.",
    frontOrders: "",
    warFigures: "",
  };
  const result = validateGameplayPayload("jumpForward", answer);
  assert.equal(result.valid ?? result.ok ?? !result.errors?.length, true, JSON.stringify(result.errors ?? result).slice(0, 400));
});

test("a tool with no plan only loses long descriptions", () => {
  const tool = { name: "submit_other", description: "Do it. With many words after.", schema: { type: "object", required: ["a"], properties: { a: { type: "string", description: "A field. More words." }, b: { type: "string" } } } };
  const slim = slimTool(tool);
  assert.deepEqual(Object.keys(slim.schema.properties), ["a", "b"]);
  assert.equal(slim.description, "Do it. With many words after.");
});

test("shapeRequestForProfile leaves the standard request untouched", () => {
  const tool = getGameplayTool("jumpForward");
  const standard = shapeRequestForProfile({ profile: "standard", systemPrompt: "[PRIORITY]\nx", tool });
  assert.equal(standard.tool, tool);
  assert.equal(standard.stats, null);
  const compact = shapeRequestForProfile({ profile: "compact", systemPrompt: "[PRIORITY]\nx\n\n[City Coordinates]\ny", tool });
  assert.equal(compact.systemPrompt, "[PRIORITY]\nx");
  assert.ok(compact.stats.slimToolChars < compact.stats.toolChars);
});
