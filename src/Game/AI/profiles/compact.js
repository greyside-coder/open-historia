// The compact prompt profile's rules: what a request sent to a small local
// model keeps (promptProfile.js applies them). Data only, so a section is
// re-weighed here without touching the code that builds the prompt.
//
// A rule matches a section by its [Heading] (the title, from its start):
//   action "keep"     the whole section, never shortened by the budget pass
//   action "drop"     left out
//   action "replace"  `text` in its place
//   (no action)       `cap` characters at most (`mode`: "head" keeps the
//                     opening lines, "tail" the last ones, "headTail" both);
//                     `lineCap` cuts each long line; `dropLines` removes the
//                     lines that match; `floor` is what it keeps however
//                     tight the budget
// A section no rule names gets COMPACT_DEFAULT_SECTION.
//
// Sizes were weighed on the built-in Modern Day scenario (scripts/prompt-size.mjs
// --profile compact, docs/local-models.md): a fresh game's skip goes from about
// 31,000 tokens to about 10,000.

// Levers' detail for operations the compact output function does not offer,
// and the long argsJson catalogue (the schema's own descriptions carry the shape).
const LEVER_DETAIL = [
  /^Inside argsJson/,
  /^- [a-z-]+ argsJson=/,
  /^Dependency order inside one event/,
  /^Government formation in a parliamentary/,
  /^When a polity already has canonical parties/,
  /^When an election or a new government/,
  /^• institutionLifecycleOps/,
  /^• strikes/,
  /^• groupOps/,
  /^• spyOps/,
  /^• createdChats/,
  /^• reports/,
];

export const COMPACT_SECTION_RULES = Object.freeze([
  // The contract and the player's orders: whole.
  { match: /^PRIORITY/, action: "keep" },
  // The player's language (callAI's directive): always whole.
  { match: /^LANGUAGE$/, action: "keep" },
  { match: /^Player Agency/, action: "keep" },
  { match: /^What an Order Can Do/, action: "keep" },
  { match: /^What to Simulate/, action: "keep" },
  { match: /^Output/, action: "keep" },
  { match: /^Turns Premise/, action: "keep" },
  { match: /^This Round/, action: "keep" },
  { match: /^Player Focus/, action: "keep" },
  { match: /^What Is True Now/, cap: 1200 },
  { match: /^Extra Simulation Rules/, cap: 1200 },

  // The standing rules, at their opening.
  { match: /^What a Polity Is/, cap: 400 },
  { match: /^Your Role/, cap: 500 },
  { match: /^Real History Is the Default/, cap: 900 },
  { match: /^Difficulty/, cap: 700 },
  { match: /^The World Answers Back/, cap: 900 },
  { match: /^The Map$/, cap: 1200 },
  { match: /^Polities$/, cap: 900 },
  { match: /^Placing Things/, cap: 500 },
  { match: /^Units and Structures$/, cap: 900 },
  { match: /^Diplomacy$/, cap: 700 },
  { match: /^Levers/, dropLines: LEVER_DETAIL, lineCap: 420, cap: 3600, floor: 2600 },
  { match: /^Every Event Carries Its Consequences/, lineCap: 420, cap: 3000, floor: 2200 },
  { match: /^Units and Structures on the Map/, cap: 900 },
  { match: /^Military Feasibility/, lineCap: 240, cap: 1000 },
  { match: /^Taking Ground/, cap: 900 },
  { match: /^How Wars Are Recorded/, lineCap: 420, cap: 1600 },
  { match: /^How Relations and Agreements Are Recorded/, lineCap: 420, cap: 1600 },
  { match: /^Reading the Diplomatic Ledger/, cap: 600 },
  { match: /^What Chats Bind/, cap: 500 },
  { match: /^Front Orders/, lineCap: 360, cap: 1500, floor: 900 },
  { match: /^How to Write an Event/, lineCap: 420, cap: 1800, floor: 1200 },
  { match: /^Projects & Operations/, lineCap: 360, cap: 1500 },

  // What the compact output function leaves out, and what only feeds it.
  { match: /^Reports/, action: "drop" },
  { match: /^Who Spies on the Player/, action: "drop" },
  { match: /^Espionage Orders/, action: "drop" },
  { match: /^How Groups Are Recorded/, action: "drop" },
  { match: /^Groups$/, action: "drop" },
  { match: /^City Coordinates/, action: "drop" },
  {
    match: /^Social Media/,
    action: "replace",
    text: "[Social Media]\nNot written in this game's answers: leave socialPosts and pollResults out.",
  },

  // The live records. Every list in them puts the player, its neighbours and
  // the powers in view first, so the opening is what matters most.
  { match: /^The Story So Far/, cap: 2400 },
  { match: /^Event History of This Game/, lineCap: 600, cap: 4200, mode: "headTail", floor: 2000 },
  { match: /^Game Map Description/, lineCap: 360, cap: 5200, floor: 2600 },
  { match: /^Diplomacy So Far/, lineCap: 400, cap: 2400, mode: "tail" },
  { match: /^Current Military Units/, lineCap: 320, cap: 2400 },
  { match: /^Structures Built During Play/, lineCap: 300, cap: 1200 },
  { match: /^This Game and Real History/, cap: 700 },
  { match: /^Occupied and Contested Regions/, lineCap: 260, cap: 1200 },
  { match: /^What Is in Motion/, lineCap: 300, cap: 2200 },
  { match: /^Canonical Diplomatic State/, lineCap: 300, cap: 1500 },
  { match: /^Storyline Records/, lineCap: 360, cap: 1200 },
  { match: /^Wars$/, lineCap: 360, cap: 1500 },
  { match: /^Relations and Agreements/, lineCap: 360, cap: 1200 },
  { match: /^Standing and Intelligence/, cap: 500 },
  { match: /^Military Strength/, lineCap: 300, cap: 900 },
  { match: /^Fronts$/, lineCap: 360, cap: 1800 },
  { match: /^Figures the War Needs/, lineCap: 360, cap: 1600 },
  { match: /^The World's Share/, cap: 900 },
]);

export const COMPACT_DEFAULT_SECTION = Object.freeze({ lineCap: 500, cap: 1800 });

// The system prompt's budget, in characters, by the window the model was
// loaded with (the largest band the window reaches). With no window given,
// the default band: about 7,500 tokens of system prompt, which with the
// compact output function (about 2,500) and the answer fits a 16K window.
export const COMPACT_SYSTEM_BUDGETS = Object.freeze([
  { minContextTokens: 32768, chars: 40000 },
  { minContextTokens: 16384, chars: 30000, isDefault: true },
  { minContextTokens: 0, chars: 20000 },
]);

// Descriptions in the output function are cut to their first sentence, at most this long.
export const COMPACT_DESCRIPTION_CHARS = 120;
// Below this depth a field keeps its name and type but no description
// ("events[].impacts.unitOps[]" is 4 deep; its fields are 5).
export const COMPACT_DESCRIPTION_DEPTH = 5;

// Optional fields the compact output function leaves out, by tool, by path
// ("" is the answer itself, "events[].impacts" an event's impacts). Required
// fields are never left out, whatever this says.
const SKIP_DROPS = Object.freeze({
  "": ["diplomaticOutreach", "pollResults", "socialPosts", "spiesOnPlayer"],
  "events[]": ["quote"],
  "events[].impacts": ["createdChats", "spyOps", "institutionLifecycleOps", "reports", "strikes", "groupOps"],
  // A country's change keeps what events move most: who leads, its stability,
  // its standing, its tags; the strategic indices and the military figures go.
  "events[].impacts.polityChanges[]": ["military", "color", "aliases"],
  "events[].impacts.polityChanges[].stats": ["indices"],
});

export const COMPACT_TOOL_DROPS = Object.freeze({
  submit_jump_result: SKIP_DROPS,
});
