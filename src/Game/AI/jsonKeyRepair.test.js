import test from "node:test";
import assert from "node:assert/strict";
import { foldKey, restoreSchemaKeys } from "./jsonKeyRepair.js";
import { normalizeGameplayPayload, validateGameplayPayload } from "./gameplaySchemas.js";

const schema = {
  type: "object",
  properties: {
    events: { type: "array", items: { type: "object", properties: { title: { type: "string" }, date: { type: "string" } } } },
    stopDate: { type: "string" },
    summary: { type: "string" },
  },
};

test("foldKey drops case, Turkish letters' marks and separators", () => {
  assert.equal(foldKey("Başlık"), "baslik");
  assert.equal(foldKey("AÇIKLAMA"), "aciklama");
  assert.equal(foldKey("İlhak"), "ilhak");
  assert.equal(foldKey("stop_date"), "stopdate");
  assert.equal(foldKey("Durma Tarihi"), "durmatarihi");
});

test("Turkish and recased keys go back to the schema's English", () => {
  const { value, renamed } = restoreSchemaKeys({
    olaylar: [{ Başlık: "Ankara'da kabine krizi", tarih: "1923-10-29" }],
    "Durma tarihi": "1923-11-30",
    Summary: "Bir ay.",
  }, schema);
  assert.deepEqual(value, {
    events: [{ title: "Ankara'da kabine krizi", date: "1923-10-29" }],
    stopDate: "1923-11-30",
    summary: "Bir ay.",
  });
  assert.equal(renamed.length, 5);
});

test("a key the answer already has is never overwritten, and an unknown key is left alone", () => {
  const answer = { events: [], olaylar: [{ title: "x" }], gizem: 1 };
  const { value, renamed } = restoreSchemaKeys(answer, schema);
  assert.deepEqual(value, answer);
  assert.equal(value, answer, "nothing renamed: the same object comes back");
  assert.deepEqual(renamed, []);
});

test("values are never touched, only keys", () => {
  const { value } = restoreSchemaKeys({ ozet: "olaylar", events: [] }, schema);
  assert.deepEqual(value, { summary: "olaylar", events: [] });
});

test("a skip answered with Turkish keys passes the game's check after reading", () => {
  const answer = {
    olaylar: [{
      tarih: "1923-10-29",
      başlık: "Ankara'da Cumhuriyet ilan edildi",
      açıklama: "Büyük Millet Meclisi yeni devletin şeklini oy birliğiyle kabul etti.",
      digest: "Meclis Cumhuriyeti ilan etti.",
      etkiler: { regionTransfers: [], unitOps: [] },
    }],
    durmaTarihi: "1923-11-30",
    özet: "Rejim değişikliğiyle geçen bir ay.",
    frontOrders: "",
    warFigures: "",
  };
  const normalized = normalizeGameplayPayload("jumpForward", answer);
  assert.equal(normalized.events?.[0]?.title, "Ankara'da Cumhuriyet ilan edildi");
  const result = validateGameplayPayload("jumpForward", normalized);
  assert.equal(result.valid ?? result.ok ?? !result.errors?.length, true, JSON.stringify(result.errors ?? result).slice(0, 400));
});
