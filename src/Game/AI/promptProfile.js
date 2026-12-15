// What a request carries, sized to the model that answers it.
//
// A time skip is built for a model with a large window: 30,000 tokens on a
// fresh game and 50,000 to 75,000 on a long campaign (docs/prompt-budget.md),
// of which the output function alone is about 8,000. A 12B to 24B model served
// by LM Studio on the player's machine cannot take that: it runs out of memory
// for the context, or it takes the request and follows little of it.
//
// The compact profile shapes the request for such a model at the moment it is
// sent to it (main.jsx callAI, per Fallback entry), so a cloud entry lower in
// the list still gets the whole request:
//
//   - The system prompt is cut section by section ([Heading] to [Heading]):
//     rules a small model does not need are dropped, long ones keep their
//     opening, long lines (a power's whole region list) keep their start, and
//     the live records keep the player's side, since every builder lists the
//     player, its neighbours and the powers in view first
//     (promptFocus.js). Then the whole is brought under a character budget.
//   - The output function keeps every field the engine requires, but loses
//     the optional branches a small model rarely fills well (chats it opens,
//     documents, strikes, groups, institutions, spies, the social feed), and
//     each description is cut to its first sentence. The answer is still
//     checked against the FULL schema (gameplaySchemas.js), and the task
//     runner's salvage and retry are unchanged.
//
// The rules live in profiles/compact.js, so the cuts are data, not code.
// Pure and import-free but for that table: tested in promptProfile.test.js.

import {
  COMPACT_DEFAULT_SECTION,
  COMPACT_DESCRIPTION_CHARS,
  COMPACT_DESCRIPTION_DEPTH,
  COMPACT_SECTION_RULES,
  COMPACT_SYSTEM_BUDGETS,
  COMPACT_TOOL_DROPS,
} from "./profiles/compact.js";

export const PROMPT_PROFILES = Object.freeze(["auto", "compact", "standard"]);
export const PROMPT_PROFILE_KEY = "ai_prompt_profile";
// The window the player's local model was loaded with, in tokens, when they
// said so (.env OH_AI_CONTEXT_TOKENS): it picks the compact budget.
export const LOCAL_CONTEXT_TOKENS_KEY = "ai_local_context_tokens";

export const SHORTENED_MARK = "… (shortened)";

const SELF_HOSTED = new Set(["openai-compatible", "anthropic-compatible"]);

export const normalizePromptProfile = (value) => {
  const lowered = String(value ?? "").trim().toLowerCase();
  return PROMPT_PROFILES.includes(lowered) ? lowered : "auto";
};

// Which profile a request to `entry` is shaped by. "auto": compact for a
// self-hosted server on this machine or network (`isLocal` says which), the
// whole request for everything else.
export const profileForEntry = (entry, setting = "auto", { isLocal = () => false } = {}) => {
  const chosen = normalizePromptProfile(setting);
  if (!entry || entry.provider === "agent") return "standard";
  if (chosen !== "auto") return chosen;
  return SELF_HOSTED.has(entry.provider) && isLocal(entry.endpoint) ? "compact" : "standard";
};

// The system prompt's budget in characters (about four a token), from the
// window the model was loaded with when it is known.
export const compactSystemBudget = (contextTokens = 0) => {
  const tokens = Number(contextTokens) || 0;
  const band = COMPACT_SYSTEM_BUDGETS.find((entry) => tokens >= entry.minContextTokens) ?? COMPACT_SYSTEM_BUDGETS.at(-1);
  return tokens > 0 ? band.chars : COMPACT_SYSTEM_BUDGETS.find((entry) => entry.isDefault)?.chars ?? band.chars;
};

// ---- Sections ------------------------------------------------------------------

// A heading opens a line: "[Title]" or "[Title — note]", the title starting
// with a capital letter (so a JSON line or a "[1]" is never one).
const HEADING = /^\[([A-Z][^\]\n]{0,160})\]/;
const LANGUAGE_DIRECTIVE = /^LANGUAGE: /;

export const splitSections = (text) => {
  const sections = [];
  let current = { title: "", lines: [] };
  for (const line of String(text ?? "").split("\n")) {
    const match = HEADING.exec(line);
    // The language directive callAI appends (runtime/i18n.js) is a section of
    // its own, so no cap on the section above it can cut it.
    const directive = !match && LANGUAGE_DIRECTIVE.test(line);
    if (match || directive) {
      sections.push(current);
      current = { title: directive ? "LANGUAGE" : match[1].trim(), lines: [line] };
    } else {
      current.lines.push(line);
    }
  }
  sections.push(current);
  return sections
    // Sections are joined again with one blank line between them.
    .map((section) => ({ title: section.title, text: section.lines.join("\n").replace(/\s+$/, "") }))
    .filter((section) => section.title || section.text.trim());
};

export const ruleForSection = (title, rules = COMPACT_SECTION_RULES) => {
  const name = String(title ?? "");
  return rules.find((rule) => rule.match.test(name)) ?? null;
};

// A line no longer than `cap`, cut at a word or a comma where one is near.
export const capLine = (line, cap) => {
  const value = String(line ?? "");
  if (!cap || value.length <= cap) return value;
  const head = value.slice(0, cap);
  const cut = Math.max(head.lastIndexOf(", "), head.lastIndexOf(" "));
  return `${(cut > cap * 0.6 ? head.slice(0, cut) : head).replace(/[,\s]+$/, "")} ${SHORTENED_MARK}`;
};

// The first lines of `text` that fit `cap` characters; the heading line is
// always kept. `tail` keeps the last lines instead (after the heading).
export const capText = (text, cap, { mode = "head" } = {}) => {
  const value = String(text ?? "");
  if (!cap || value.length <= cap) return value;
  const lines = value.split("\n");
  const heading = HEADING.test(lines[0]) ? lines.shift() : null;
  const room = Math.max(0, cap - (heading ? heading.length + 1 : 0) - SHORTENED_MARK.length - 1);
  const pick = (source, budget) => {
    const kept = [];
    let used = 0;
    for (const line of source) {
      if (used + line.length + 1 > budget) {
        if (!kept.length && budget > 40) kept.push(capLine(line, budget));
        break;
      }
      kept.push(line);
      used += line.length + 1;
    }
    return kept;
  };
  let body;
  if (mode === "tail") {
    body = [SHORTENED_MARK, ...pick([...lines].reverse(), room).reverse()];
  } else if (mode === "headTail") {
    const head = pick(lines, Math.floor(room * 0.4));
    const rest = lines.slice(head.length);
    const tail = pick([...rest].reverse(), room - head.join("\n").length).reverse();
    body = [...head, SHORTENED_MARK, ...tail];
  } else {
    body = [...pick(lines, room), SHORTENED_MARK];
  }
  return [heading, ...body].filter((line) => line !== null).join("\n");
};

const applyRule = (section, rule) => {
  if (!rule) rule = COMPACT_DEFAULT_SECTION;
  if (rule.action === "drop") return "";
  if (rule.action === "replace") return rule.text;
  let lines = section.text.split("\n");
  if (Array.isArray(rule.dropLines) && rule.dropLines.length) {
    lines = lines.filter((line, index) => index === 0 || !rule.dropLines.some((pattern) => pattern.test(line)));
  }
  if (rule.lineCap) lines = lines.map((line, index) => (index === 0 ? line : capLine(line, rule.lineCap)));
  const joined = lines.join("\n").replace(/\n{3,}/g, "\n\n");
  return rule.action === "keep" ? joined : capText(joined, rule.cap, { mode: rule.mode });
};

// The system prompt shaped for a small model, and what was done to it.
export const compactSystemPrompt = (systemPrompt, { budgetChars = compactSystemBudget(), rules = COMPACT_SECTION_RULES } = {}) => {
  const original = String(systemPrompt ?? "");
  const sections = splitSections(original).map((section) => {
    const rule = ruleForSection(section.title, rules);
    return { ...section, rule, text: applyRule(section, rule) };
  });
  let total = sections.reduce((sum, section) => sum + section.text.length + 2, 0);
  // Still over the budget: the sections that may shrink are cut in turn,
  // largest first, each to the share of the budget its size earns. A rule
  // marked keep (the priority line, the output contract) never shrinks.
  if (total > budgetChars) {
    const fixed = sections.filter((section) => section.rule?.action === "keep" || !section.text);
    const flexible = sections.filter((section) => !fixed.includes(section));
    const fixedChars = fixed.reduce((sum, section) => sum + section.text.length + 2, 0);
    const flexibleChars = flexible.reduce((sum, section) => sum + section.text.length + 2, 0);
    const room = Math.max(budgetChars - fixedChars, flexible.length * 200);
    const ratio = Math.min(1, room / Math.max(1, flexibleChars));
    for (const section of flexible) {
      // A rule's floor is what the section keeps however tight the budget.
      const target = Math.max(section.rule?.floor ?? 200, Math.floor(section.text.length * ratio));
      if (section.text.length > target) section.text = capText(section.text, target, { mode: section.rule?.mode });
    }
    total = sections.reduce((sum, section) => sum + section.text.length + 2, 0);
  }
  const text = sections.map((section) => section.text).filter((part) => part.trim()).join("\n\n");
  return {
    text,
    stats: {
      originalChars: original.length,
      chars: text.length,
      budgetChars,
      dropped: sections.filter((section) => section.title && !section.text.trim()).map((section) => section.title),
    },
  };
};

// ---- The output function ---------------------------------------------------------

// The first sentence of a description, no longer than `cap`.
export const shortDescription = (value, cap = COMPACT_DESCRIPTION_CHARS) => {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  if (text.length <= cap) return text;
  const sentence = /^(.{20,}?[.!?])\s/.exec(text);
  const first = sentence && sentence[1].length <= cap ? sentence[1] : text.slice(0, cap).replace(/\s+\S*$/, "");
  return first;
};

// How deep a path is: "events[].impacts.unitOps[]" is 4 (events, impacts, unitOps, and the item).
const pathDepth = (path) => (path ? path.split(".").reduce((sum, part) => sum + 1 + (part.match(/\[\]/g) ?? []).length, 0) : 0);

const slimSchema = (node, drops, cap, path, maxDepth) => {
  if (Array.isArray(node)) return node.map((item) => slimSchema(item, drops, cap, path, maxDepth));
  if (!node || typeof node !== "object") return node;
  const out = {};
  for (const [key, value] of Object.entries(node)) {
    if (key === "examples") continue;
    if (key === "description" && typeof value === "string") {
      // Deep inside the answer a field's name says enough; its description goes.
      if (maxDepth && pathDepth(path) > maxDepth) continue;
      out.description = shortDescription(value, cap);
      continue;
    }
    if (key === "properties" && value && typeof value === "object" && !Array.isArray(value)) {
      const required = new Set(Array.isArray(node.required) ? node.required : []);
      const dropHere = drops.get(path) ?? new Set();
      out.properties = {};
      for (const [name, child] of Object.entries(value)) {
        // A required field is never dropped: the answer would fail the check.
        if (dropHere.has(name) && !required.has(name)) continue;
        out.properties[name] = slimSchema(child, drops, cap, path ? `${path}.${name}` : name, maxDepth);
      }
      continue;
    }
    if (key === "items") {
      out.items = slimSchema(value, drops, cap, `${path}[]`, maxDepth);
      continue;
    }
    out[key] = slimSchema(value, drops, cap, path, maxDepth);
  }
  return out;
};

// The output function a small model is shown. `toolDrops` names, per tool, the
// optional fields to leave out, by path: "" is the answer's own level,
// "events[].impacts" an event's impacts.
export const slimTool = (tool, { toolDrops = COMPACT_TOOL_DROPS, descriptionChars = COMPACT_DESCRIPTION_CHARS, descriptionDepth = COMPACT_DESCRIPTION_DEPTH } = {}) => {
  if (!tool || typeof tool !== "object" || !tool.schema) return tool;
  const plan = toolDrops[tool.name] ?? {};
  const drops = new Map(Object.entries(plan).map(([path, names]) => [path, new Set(names)]));
  return {
    ...tool,
    description: shortDescription(tool.description, descriptionChars),
    schema: slimSchema(tool.schema, drops, descriptionChars, "", descriptionDepth),
  };
};

// Everything callAI changes about one request for the compact profile.
export const shapeRequestForProfile = ({ profile, systemPrompt, tool, contextTokens = 0 }) => {
  if (profile !== "compact") return { systemPrompt, tool, stats: null };
  const compacted = compactSystemPrompt(systemPrompt, { budgetChars: compactSystemBudget(contextTokens) });
  const slim = tool ? slimTool(tool) : tool;
  return {
    systemPrompt: compacted.text,
    tool: slim,
    stats: {
      ...compacted.stats,
      toolChars: tool ? JSON.stringify(tool.schema ?? {}).length : 0,
      slimToolChars: slim ? JSON.stringify(slim.schema ?? {}).length : 0,
    },
  };
};

// The player's (or the .env file's) choice and the local window, as stored.
export const readProfileSettings = (storage = (typeof localStorage !== "undefined" ? localStorage : null)) => {
  try {
    return {
      setting: normalizePromptProfile(storage?.getItem(PROMPT_PROFILE_KEY)),
      contextTokens: Math.max(0, Math.trunc(Number(storage?.getItem(LOCAL_CONTEXT_TOKENS_KEY)) || 0)),
    };
  } catch {
    return { setting: "auto", contextTokens: 0 };
  }
};
