# Local Models and the `.env` Connection

How the game is set up from a `.env` file, and how a request is shaped for a small model (12B to 24B) served on the player's own machine by LM Studio or another OpenAI-compatible server. The transport itself is unchanged: see [AI System Overview](ai-overview.md).

## The `.env` connection

`.env.example` at the repository root lists every variable. The server reads `.env` before anything else (`server/loadEnv.js`, imported first by `server/server.js`; a variable already set in the environment wins), and `server/aiEnv.js` turns it into one connection:

| Variable | Meaning |
|---|---|
| `OH_AI_TARGET` | `local`, `cloud`, or empty/`off` for none. The one-line switch. |
| `OH_AI_LOCAL_BASE_URL`, `OH_AI_LOCAL_MODEL`, `OH_AI_LOCAL_API_KEY` | The local server (default `http://127.0.0.1:1234/v1`, LM Studio). |
| `OH_AI_CLOUD_BASE_URL`, `OH_AI_CLOUD_MODEL`, `OH_AI_CLOUD_API_KEY` | A hosted OpenAI-compatible API. |
| `OH_AI_TEMPERATURE`, `OH_AI_MAX_TOKENS` | Sent with every request as the entry's custom parameters, winning over the game's per-task values. |
| `OH_AI_PROFILE` | `auto` (compact for a server on this machine or network), `compact`, `standard`. |
| `OH_AI_CONTEXT_TOKENS` | The context length the model was loaded with; picks the compact budget. |
| `OH_AI_STRUCTURED_MODE` | Where the structured-output ladder starts (`json_schema` by default for local). |

- `GET /api/ai/env-config` answers what the page applies (`publicAiEnv`): never the key, and a `revision` that changes with the settings.
- At start the page applies it (`src/main.jsx` → `Game/AI/envConnection.js` `applyEnvAiConfig`, not in the web or Android builds): Connection `conn_env` and entry `entry_env` at the top of the Fallback list, task picks to other entries cleared, the profile and window stored (`ai_prompt_profile`, `ai_local_context_tokens`), and for a compact profile *My key has no request limit* off, so lookup rounds are off and a skip is one request. A revision already applied is not applied again, so the player's own edits in Settings stand until the file changes. A file that names no connection any more takes `conn_env` and `entry_env` away.
- **The cloud key stays on the server.** The Connection has no key and is marked `serverKey`; `callOpenAICompatible` sends `X-OH-Server-Key` instead, `providerFetch` sends such a request through the relay, and the relay replaces the header with `Authorization: Bearer <key>` only when the target is under `OH_AI_CLOUD_BASE_URL` (`serverKeyFor`). With *Let other devices send AI calls through this server* on, devices on the network can use the key through the relay too.

## The compact profile

`Game/AI/promptProfile.js` (pure, tested in `promptProfile.test.js`) with its rules in `Game/AI/profiles/compact.js`. `callAI` (`main.jsx`) shapes the request per Fallback entry (`requestFor`): the compact profile only for the entries it applies to, so a cloud entry lower in the list still gets the whole request. The context preflight sizes each entry's own request.

1. **The system prompt is cut section by section** (`[Heading]` to `[Heading]`). Rules a small model does not need are dropped (city coordinates, espionage, groups, reports, the social feed), long rules keep their opening and each long line its start, and the live records keep their opening: every builder lists the player, its neighbours, the powers at war with or allied to it and the other powers in view first (`promptFocus.js`), so the head is the part that matters. The event history keeps its opening and its newest lines. Then the whole is brought under the budget (`COMPACT_SYSTEM_BUDGETS`), largest sections first, never below a section's `floor`. The priority line, the player's orders, the output contract and the language directive are never cut.
2. **The output function is slimmed** (`slimTool`): the optional branches a small model rarely fills well (chats it opens, documents, strikes, groups, institutions, spy operations, social posts, polls, a country's strategic indices and military figures) are left out, descriptions are cut to their first sentence and dropped below depth 5. Required fields are never left out.
3. **Checking is unchanged.** The answer is validated against the full schema (`validateGameplayPayload`), and `runJsonTask`'s salvage, corrective retry and canned fallback, the structured-output ladder and `extractJsonPayload` all work as before.

Measured with `node scripts/prompt-size.mjs <save> --profile compact [--context-tokens N]` (or `PROMPT_SIZE_STORAGE='{"ai_prompt_profile":"compact"}'`, which goes through `callAI` itself):

| Request | Standard | Compact |
|---|---:|---:|
| Fresh Modern Day game, round 1, time skip (lookups off) | ~31,000 tokens (system 23,000, schema 7,800) | ~11,300 tokens (system 7,300, schema 3,800) |
| Same, with a 280,000-character system prompt (a long campaign, synthetic) | ~78,000 tokens | ~11,500 tokens (16K window), ~10,300 (8K) |

Not done: the advisor's and the leaders' conversation history is sent whole; only their system prompts are compacted.

## Turkish terms and voice

A small model writing Turkish tends to translate word for word, and sometimes
translates the JSON keys too. Three pieces deal with that:

- **The style guide**, `src/Game/AI/locales/trStyleGuide.js`: a glossary of
  statecraft and diplomacy terms (puppet state = uydu devlet, overlord = hâmi
  devlet, armistice = mütareke, treaty = antlaşma, sanctions = yaptırımlar,
  coup = darbe…), the rules of the voice (formal, active voice, no "tarafından"
  chains), and the JSON rules: keys stay in English exactly as the schema spells
  them, only player-read text is Turkish. `callAI` appends it after the
  language directive whenever the answer is in Turkish: about 410 tokens on the
  compact profile (16 terms, 3 voice rules), about 740 on the standard one. The
  JSON rules are never shortened. Another language gets a guide by adding a
  file beside it and naming it in `locales/index.js`.
- **The interface pack**: `node scripts/i18n/apply-tr-glossary.mjs` brings
  `public/lang/tr.json` and `public/lang/prompts/tr.json` into line with the
  glossary (whole-word rewrites, some only where the English line says
  "event", "treaty" or "overlord", and a few lines rewritten by hand in
  `TR_UI_OVERRIDES`). `--check` fails when a string has drifted; the test
  `trStyleGuide.test.js` runs it. After changing a prompt pack, run
  `node scripts/prompts/record-shipped-guidance.mjs` as usual.
- **Key repair**, `src/Game/AI/jsonKeyRepair.js`: before an answer is checked,
  a key that is the schema's key in another case or a known Turkish alias
  ("olaylar", "Başlık", "durmaTarihi") is renamed back, only where the schema
  has that key at that place and the answer does not already carry it. Values
  are never touched.
