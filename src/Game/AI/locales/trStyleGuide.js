// Turkish: the terms and the voice of the game, for the interface and for the AI.
//
// One table serves three readers:
//   - the AI (TR_GLOSSARY, trStyleDirective): every request whose reader is
//     Turkish carries the style directive, short or full (locales/index.js);
//   - the interface pack (TR_UI_REWRITES): scripts/i18n/apply-tr-glossary.mjs
//     brings public/lang/tr.json and public/lang/prompts/tr.json into line
//     with the glossary, and --check fails when a string has drifted from it;
//   - the answer reader (TR_KEY_ALIASES): a key a small model wrote in Turkish
//     is put back to the schema's English (jsonKeyRepair.js).
//
// Pure data and string building; tested in trStyleGuide.test.js.

// The glossary: one Turkish term for one English term, everywhere. `ui` is
// the form the interface uses where it differs from the prose form.
export const TR_GLOSSARY = Object.freeze([
  // Sovereignty and subordination
  { en: "puppet state", tr: "uydu devlet" },
  { en: "protectorate", tr: "himaye altındaki devlet", note: "the relation itself: himaye" },
  { en: "client state", tr: "bağımlı devlet" },
  { en: "vassal", tr: "tâbi devlet" },
  { en: "overlord", tr: "hâmi devlet" },
  { en: "annexation / annex", tr: "ilhak / ilhak etmek" },
  { en: "occupation", tr: "işgal" },
  { en: "sovereignty", tr: "egemenlik" },
  { en: "legitimacy", tr: "meşruiyet" },
  { en: "secession", tr: "ayrılma / ayrılıkçılık" },
  { en: "government in exile", tr: "sürgündeki hükümet" },
  // War and peace
  { en: "mobilization", tr: "seferberlik" },
  { en: "declaration of war", tr: "harp ilanı / savaş ilanı" },
  { en: "ultimatum", tr: "ültimatom" },
  { en: "ceasefire", tr: "ateşkes" },
  { en: "armistice / truce", tr: "mütareke" },
  { en: "peace treaty", tr: "barış antlaşması" },
  { en: "treaty", tr: "antlaşma", note: "never anlaşma for a treaty between states" },
  { en: "capitulation (surrender)", tr: "teslim / kayıtsız şartsız teslim" },
  { en: "capitulations (privileges)", tr: "kapitülasyonlar" },
  { en: "front", tr: "cephe" },
  { en: "offensive", tr: "taarruz" },
  { en: "siege", tr: "kuşatma / muhasara" },
  { en: "garrison", tr: "garnizon" },
  { en: "general staff", tr: "genelkurmay" },
  // Diplomacy
  { en: "alliance", tr: "ittifak" },
  { en: "non-aggression pact", tr: "saldırmazlık paktı" },
  { en: "sanctions", tr: "yaptırımlar" },
  { en: "embargo", tr: "ambargo" },
  { en: "diplomatic note", tr: "nota" },
  { en: "envoy / ambassador", tr: "elçi / büyükelçi" },
  { en: "recognition", tr: "tanıma" },
  { en: "summit", tr: "zirve" },
  // State and politics
  { en: "cabinet crisis", tr: "kabine krizi" },
  { en: "coup", tr: "darbe / hükümet darbesi" },
  { en: "martial law", tr: "sıkıyönetim" },
  { en: "state of emergency", tr: "olağanüstü hâl" },
  { en: "coalition government", tr: "koalisyon hükümeti" },
  { en: "head of state / head of government", tr: "devlet başkanı / hükümet başkanı" },
  { en: "uprising / insurrection", tr: "ayaklanma / isyan" },
  { en: "stability", tr: "istikrar" },
  { en: "reputation", tr: "itibar" },
  { en: "treasury / budget", tr: "hazine / bütçe" },
  { en: "event", tr: "olay", note: "never etkinlik" },
]);

// The voice, in the order a model should weigh it.
const STYLE_RULES = Object.freeze([
  "Write as Turkish state papers, diplomatic notes and serious newspapers do: formal, sober, precise; never chatty, never slang.",
  "Active voice with the actor first: \"Fransa Ruhr'u işgal etti\", not \"Ruhr, Fransa tarafından işgal edildi\". Avoid chains of yapıldı / edildi / gerçekleştirildi and \"tarafından\".",
  "Headlines are short and verbal, news-wire style: \"Ankara'da kabine krizi: Başbakan istifasını sundu\".",
  "Diplomatic letters speak for the state: \"Hükümetimiz…\", \"Ekselansları\", the counterpart as \"siz\"; firm courtesy, no flattery.",
  "Use the era's vocabulary where it fits (seferberlik, mütareke, nota, muhtıra, kabine); never English loanwords or calques where Turkish has a word.",
  "Dates as \"3 Mart 1915\"; country names in their established Turkish form (Almanya, Avusturya-Macaristan, Birleşik Krallık) in prose.",
]);

// What keeps the answer readable by the game. This part is never shortened.
const JSON_RULES = Object.freeze([
  "JSON keys stay in English exactly as the schema spells them (\"events\", \"title\", \"description\", \"impacts\", \"regionTransfers\"…). Never translate, rename or add a key; enum values, ids, ISO codes and YYYY-MM-DD dates stay as specified.",
  "Only text a player reads is Turkish: titles, descriptions, digests, summaries, messages, reports.",
  "Every name that points at the map or the records (regions, countries/polities, cities, units, ids, \"region: X\", \"country: X\") is copied exactly as the prompt spells it, even in an English spelling; translate names only inside prose.",
  "Inside a string value never write a straight double quote: quote speech with « » or ‘ ’. Write Turkish letters (ç ğ ı İ ö ş ü) as they are, never as \\u escapes.",
]);

const glossaryLine = (entries) => entries.map((entry) => `${entry.en} = ${entry.tr}`).join("; ");

// The short form: the JSON rules whole, the voice in brief, the glossary terms
// a turn most often needs. About 1,500 characters (~400 tokens).
const COMPACT_TERMS = Object.freeze([
  "puppet state", "protectorate", "overlord", "annexation / annex", "legitimacy", "mobilization", "ceasefire",
  "armistice / truce", "treaty", "sanctions", "coup", "cabinet crisis", "martial law", "ultimatum", "diplomatic note", "event",
]);

export const trStyleDirective = ({ compact = false } = {}) => {
  const terms = compact ? TR_GLOSSARY.filter((entry) => COMPACT_TERMS.includes(entry.en)) : TR_GLOSSARY;
  const rules = compact ? STYLE_RULES.slice(0, 3) : STYLE_RULES;
  return [
    "TURKISH OUTPUT RULES (binding):",
    ...JSON_RULES.map((rule) => `- ${rule}`),
    "TURKISH STYLE:",
    ...rules.map((rule) => `- ${rule}`),
    `- Terms (English = Turkish): ${glossaryLine(terms)}.`,
  ].join("\n");
};

// ---- The interface pack -------------------------------------------------------------

// Rewrites that bring the shipped pack into line with the glossary. A rule
// applies to a translation (`pattern`, whole words) when its English key
// matches `whenKey` (every key when absent). Longer forms come first, so
// "kukla devlet" is rewritten before "kukla".
const word = (stem) => new RegExp(`(?<![\\p{L}])${stem}(?![\\p{L}])`, "gu");
// A stem that keeps its suffixes: "kukla devlet|leriniz" → "uydu devlet|leriniz".
const prefix = (stem) => new RegExp(`(?<![\\p{L}])${stem}`, "gu");

export const TR_UI_REWRITES = Object.freeze([
  // Puppet → uydu devlet
  { pattern: prefix("kukla devlet"), replacement: "uydu devlet" },
  { pattern: prefix("Kukla devlet"), replacement: "Uydu devlet" },
  { pattern: prefix("Kukla Devlet"), replacement: "Uydu Devlet" },
  { pattern: word("kuklalarına"), replacement: "uydu devletlerine" },
  { pattern: word("kuklaları"), replacement: "uydu devletleri" },
  { pattern: word("Kuklaları"), replacement: "Uydu devletleri" },
  { pattern: word("Kuklalarımız"), replacement: "Uydu devletlerimiz" },
  { pattern: word("Kuklalar"), replacement: "Uydu devletler" },
  { pattern: word("kuklalar"), replacement: "uydu devletler" },
  { pattern: word("kuklanız"), replacement: "uydu devletiniz" },
  { pattern: word("kuklanın"), replacement: "uydu devletin" },
  { pattern: word("kuklası"), replacement: "uydusu" },
  { pattern: word("Kuklası"), replacement: "Uydusu" },
  { pattern: word("Kuklayı"), replacement: "Uydu devleti" },
  { pattern: word("kuklayı"), replacement: "uydu devleti" },
  { pattern: word("kukla"), replacement: "uydu devlet" },
  { pattern: word("Kukla"), replacement: "Uydu devlet" },
  // Protectorate → himaye altındaki devlet
  { pattern: word("Protektoralar"), replacement: "Himaye altındaki devletler" },
  { pattern: word("protektoramız olur"), replacement: "himayemize girer" },
  { pattern: word("protektorası"), replacement: "himayesindeki devlet" },
  { pattern: word("Protektora"), replacement: "Himaye altındaki devlet" },
  { pattern: word("protektora"), replacement: "himaye altındaki devlet" },
  { pattern: word("koruması"), replacement: "himayesindeki devlet", whenKey: /protectorate/i },
  // Overlord → hâmi devlet (a spy's "masters" stay as they are)
  { pattern: word("Efendi devlet"), replacement: "Hâmi devlet", whenKey: /overlord/i },
  { pattern: word("efendisine"), replacement: "hâmi devletine", whenKey: /overlord/i },
  { pattern: word("efendisi"), replacement: "hâmi devleti", whenKey: /overlord/i },
  { pattern: word("Efendisi"), replacement: "Hâmi devleti", whenKey: /puppet of/i },
  { pattern: word("Efendiyi"), replacement: "Hâmi devleti", whenKey: /overlord/i },
  { pattern: word("efendi"), replacement: "hâmi devlet", whenKey: /overlord|subordination/i },
  { pattern: word("Efendi"), replacement: "Hâmi devlet", whenKey: /overlord/i },
  { pattern: word("üst akurunuz"), replacement: "hâmi devletiniz" },
  { pattern: word("üst akura"), replacement: "hâmi devlete" },
  { pattern: word("üst akur"), replacement: "hâmi devlet" },
  // Vassal → tâbi devlet
  { pattern: word("vasallarında"), replacement: "tâbi devletlerinde" },
  { pattern: word("vasallar"), replacement: "tâbi devletler" },
  { pattern: word("vasalın"), replacement: "tâbi devletin" },
  { pattern: word("vasalı"), replacement: "tâbi devleti" },
  // Client state, as a machine read it
  { pattern: word("istemci durumu"), replacement: "bağımlı devlet", whenKey: /client state/i },
  // Treaty → antlaşma (an "anlaşma" between people stays an anlaşma)
  { pattern: word("anlaşmaların"), replacement: "antlaşmaların", whenKey: /\btreat(y|ies)\b/i },
  { pattern: word("anlaşmalar"), replacement: "antlaşmalar", whenKey: /\btreat(y|ies)\b/i },
  { pattern: word("anlaşmanın"), replacement: "antlaşmanın", whenKey: /\btreat(y|ies)\b/i },
  { pattern: word("anlaşma"), replacement: "antlaşma", whenKey: /\btreat(y|ies)\b/i },
  { pattern: word("Anlaşma"), replacement: "Antlaşma", whenKey: /\btreat(y|ies)\b/i },
  // Event → olay (only where the English says event: "etkinlik" is also "activity")
  { pattern: word("Etkinlikleri"), replacement: "Olayları", whenKey: /\bevents?\b/i },
  { pattern: word("etkinlikleri"), replacement: "olayları", whenKey: /\bevents?\b/i },
  { pattern: word("Etkinlikler"), replacement: "Olaylar", whenKey: /\bevents?\b/i },
  { pattern: word("etkinlikler"), replacement: "olaylar", whenKey: /\bevents?\b/i },
  { pattern: word("etkinlikte"), replacement: "olayda", whenKey: /\bevents?\b/i },
  { pattern: word("etkinlikle"), replacement: "olayla", whenKey: /\bevents?\b/i },
  { pattern: word("Etkinlik"), replacement: "Olay", whenKey: /\bevents?\b/i },
  { pattern: word("etkinlik"), replacement: "olay", whenKey: /\bevents?\b/i },
  { pattern: word("Komut Dosyalı Olaylar"), replacement: "Senaryolu Olaylar" },
  { pattern: word("Senaryolaştırılmış olaylar"), replacement: "Senaryolu olaylar" },
  { pattern: word("senaryolaştırılmış olaylar"), replacement: "senaryolu olaylar" },
]);

// Sentences a word swap cannot mend: the whole Turkish line, written by hand,
// for the English line it translates.
export const TR_UI_OVERRIDES = Object.freeze({
  "A country can direct another as a protectorate, puppet state or client state, without the puppet leaving the map.":
    "Bir devlet, bir başka devleti himayesine alabilir, uydu devlet ya da bağımlı devlet hâline getirebilir; bu devlet haritadan silinmez.",
  "Only the overlord sees a puppet's loyalty; collapsed loyalty can end in revolt, and annexing a puppet costs reputation.":
    "Uydu devletin sadakatini yalnızca hâmi devlet görür; çöken sadakat isyana yol açabilir ve bir uydu devleti ilhak etmek itibar kaybettirir.",
  "When an event or your action makes a country another's puppet, vassal or protectorate, it now becomes one, and freeing, annexing or a revolt is recorded too.":
    "Bir olay ya da sizin kararınız bir ülkeyi başka bir devletin uydusu, tâbi devleti veya himayesindeki devlet hâline getirdiğinde bu bağ artık gerçekten kurulur; bağımsızlığa kavuşma, ilhak ve isyan da kayda geçer.",
  "Openly directed by a foreign overlord ({{value}}).":
    "Yabancı bir hâmi devletin açık yönlendirmesi altında ({{value}}).",
  "A city renamed by an event is renamed on the map more reliably.":
    "Bir olayla adı değişen şehir, haritada da artık daha güvenilir biçimde yeniden adlandırılır.",
});

// The translation as the glossary has it.
export const applyTrRewrites = (englishKey, translation, rewrites = TR_UI_REWRITES) => {
  if (rewrites === TR_UI_REWRITES && Object.hasOwn(TR_UI_OVERRIDES, String(englishKey ?? ""))) {
    return TR_UI_OVERRIDES[englishKey];
  }
  let text = String(translation ?? "");
  for (const rule of rewrites) {
    if (rule.whenKey && !rule.whenKey.test(String(englishKey ?? ""))) continue;
    text = text.replace(rule.pattern, rule.replacement);
  }
  return text;
};

// ---- JSON keys a model wrote in Turkish ------------------------------------------------

// Folded (lowercase, no diacritics, no separators) Turkish key → the schema's
// English key. Applied only where the English key is one the schema has at
// that place and the answer does not already carry (jsonKeyRepair.js).
export const TR_KEY_ALIASES = Object.freeze({
  olaylar: "events",
  tarih: "date",
  baslik: "title",
  manset: "title",
  aciklama: "description",
  ozet: "summary",
  durmatarihi: "stopDate",
  bitistarihi: "stopDate",
  etkiler: "impacts",
  etki: "impacts",
  onem: "importance",
  tur: "kind",
  etiketler: "tags",
  yerler: "places",
  mekanlar: "places",
  alinti: "quote",
  kisaozet: "digest",
  ozetcumle: "digest",
  mesaj: "message",
  icerik: "content",
  metin: "text",
  ad: "name",
  isim: "name",
  sebep: "reason",
  neden: "reason",
  yanit: "reply",
  cevap: "reply",
  oneriler: "suggestions",
  eylemler: "actions",
  bolgedevirleri: "regionTransfers",
  birlikislemleri: "unitOps",
  ulkedegisiklikleri: "polityChanges",
  devletdegisiklikleri: "polityChanges",
  cepheemirleri: "frontOrders",
  savasrakamlari: "warFigures",
  hikayeguncellemeleri: "storylineUpdates",
  savasguncellemeleri: "warUpdates",
  iliskiguncellemeleri: "relationUpdates",
  antlasmaguncellemeleri: "agreementUpdates",
});
