import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { TR_GLOSSARY, TR_UI_OVERRIDES, applyTrRewrites, trStyleDirective } from "./trStyleGuide.js";
import { styleDirectiveFor, hasStyleGuide } from "./index.js";

const tokens = (text) => Math.ceil(text.length / 4);

test("the compact directive fits the small-model budget of 300 to 500 tokens", () => {
  const compact = trStyleDirective({ compact: true });
  assert.ok(tokens(compact) >= 300 && tokens(compact) <= 500, `${tokens(compact)} tokens`);
  assert.ok(trStyleDirective().length > compact.length, "the full directive carries more");
});

test("both directives make English JSON keys a hard rule and carry the asked-for terms", () => {
  for (const text of [trStyleDirective({ compact: true }), trStyleDirective()]) {
    assert.match(text, /JSON keys stay in English exactly as the schema spells them/);
    assert.match(text, /Never translate, rename or add a key/);
    for (const term of ["uydu devlet", "meşruiyet", "seferberlik", "ilhak", "darbe", "mütareke", "antlaşma", "yaptırımlar"]) {
      assert.ok(text.includes(term), `${term} in the directive`);
    }
    assert.match(text, /tarafından/, "the passive to avoid is named");
  }
});

test("the glossary names one Turkish term per English term", () => {
  const seen = new Set();
  for (const { en, tr } of TR_GLOSSARY) {
    assert.ok(en && tr);
    assert.equal(seen.has(en), false, `${en} once`);
    seen.add(en);
  }
});

test("only languages with a guide get a style directive", () => {
  assert.equal(hasStyleGuide("tr"), true);
  assert.equal(hasStyleGuide("tr-TR"), true);
  assert.equal(styleDirectiveFor("en"), "");
  assert.equal(styleDirectiveFor("tr", { compact: true }), trStyleDirective({ compact: true }));
});

test("interface rewrites follow the glossary, keep suffixes and stay out of other words", () => {
  assert.equal(applyTrRewrites("Puppet states", "Kukla devletler"), "Uydu devletler");
  assert.equal(applyTrRewrites("Your puppets", "kukla devletleriniz"), "uydu devletleriniz");
  assert.equal(applyTrRewrites("Puppet of", "Efendisi"), "Hâmi devleti");
  assert.equal(applyTrRewrites("{{name}} is no longer a puppet of {{name2}}", "{{name}} artık {{name2}}'in kuklası değil"), "{{name}} artık {{name2}}'in uydusu değil");
  assert.equal(applyTrRewrites("Their country becomes our protectorate", "Onların ülkesi protektoramız olur"), "Onların ülkesi himayemize girer");
  assert.equal(applyTrRewrites("treaties", "anlaşmalar"), "antlaşmalar");
  assert.equal(applyTrRewrites("a deal", "anlaşma"), "anlaşma", "an agreement that is no treaty stays anlaşma");
  assert.equal(applyTrRewrites("an event", "bir etkinlik"), "bir olay");
  assert.equal(applyTrRewrites("activity", "etkinlik"), "etkinlik", "etkinlik is rewritten only where the English says event");
  assert.equal(applyTrRewrites("events", "yetkinlik"), "yetkinlik", "a word that holds the stem is left alone");
  assert.equal(applyTrRewrites("Your masters", "efendileriniz"), "efendileriniz", "a spy's masters stay masters");
});

test("a line rewritten by hand wins over the word swaps", () => {
  const [english, turkish] = Object.entries(TR_UI_OVERRIDES)[0];
  assert.equal(applyTrRewrites(english, "anything"), turkish);
  for (const line of Object.values(TR_UI_OVERRIDES)) assert.doesNotMatch(line, /kukla|efendi|protektora|üst akur/i);
});

test("the Turkish packs are in line with the glossary", () => {
  execFileSync(process.execPath, ["scripts/i18n/apply-tr-glossary.mjs", "--check"], { stdio: "pipe" });
});
