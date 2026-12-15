// A language's own rules for what the AI writes in it: its terms, its voice,
// and how to keep the JSON readable while writing it. callAI (main.jsx)
// appends the directive after the prompt is shaped for its entry, so it is
// never cut, and the compact profile gets the short form (~400 tokens).
//
// A language with no style guide gets nothing here: the plain language
// directive (runtime/i18n.js languageDirective) still applies. To add one,
// write locales/<code>StyleGuide.js and name it below.

import { TR_KEY_ALIASES, trStyleDirective } from "./trStyleGuide.js";

const STYLE_GUIDES = Object.freeze({
  tr: { directive: trStyleDirective, keyAliases: TR_KEY_ALIASES },
});

const baseCode = (code) => String(code ?? "").trim().toLowerCase().split(/[-_]/)[0];

export const hasStyleGuide = (code) => Boolean(STYLE_GUIDES[baseCode(code)]);

export const styleDirectiveFor = (code, { compact = false } = {}) => {
  const guide = STYLE_GUIDES[baseCode(code)];
  return guide ? guide.directive({ compact }) : "";
};

// Every language's key aliases together: an answer is repaired whatever
// language the model slipped into.
export const KEY_ALIASES = Object.freeze(Object.assign({}, ...Object.values(STYLE_GUIDES).map((guide) => guide.keyAliases ?? {})));
