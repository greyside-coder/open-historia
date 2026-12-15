// Putting back the JSON keys a model translated.
//
// A small model asked to write Turkish sometimes writes the keys in Turkish
// too ("olaylar" for "events", "Başlık" for "title") or in another case
// ("Events"). The schema check then fails the whole answer over a word. This
// walks the answer beside its schema and renames such a key to the schema's
// own, only where:
//   - the schema at that place lists properties, and the key is not one of them;
//   - the key, folded (lowercase, diacritics and separators gone), is the
//     schema's key folded, or a known alias of it (locales/*StyleGuide.js);
//   - the answer does not already carry the schema's key there.
// Nothing else is touched: an unknown key that matches nothing is left for
// the schema check to name, as before. Pure; tested in jsonKeyRepair.test.js.

import { KEY_ALIASES } from "./locales/index.js";

export const foldKey = (key) => String(key ?? "")
  .replace(/İ/g, "i")
  .replace(/I/g, "i")
  .toLowerCase()
  .replace(/ı/g, "i")
  .normalize("NFD")
  .replace(/[̀-ͯ]/g, "")
  .replace(/[^a-z0-9]/g, "");

const isRecord = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

const repairAt = (value, schema, aliases, stats, depth) => {
  if (depth > 12 || !schema || typeof schema !== "object") return value;
  if (Array.isArray(value)) {
    return schema.items ? value.map((item) => repairAt(item, schema.items, aliases, stats, depth + 1)) : value;
  }
  if (!isRecord(value)) return value;
  const properties = isRecord(schema.properties) ? schema.properties : null;
  if (!properties) return value;
  const known = Object.keys(properties);
  const byFold = new Map(known.map((key) => [foldKey(key), key]));
  const out = {};
  const renamed = [];
  for (const [key, child] of Object.entries(value)) {
    let target = key;
    if (!properties[key]) {
      const folded = foldKey(key);
      const candidate = byFold.get(folded) ?? aliases[folded];
      if (candidate && properties[candidate] && value[candidate] === undefined && out[candidate] === undefined) {
        target = candidate;
        renamed.push(`${key} -> ${candidate}`);
      }
    }
    out[target] = repairAt(child, properties[target], aliases, stats, depth + 1);
  }
  if (renamed.length) stats.renamed.push(...renamed);
  return out;
};

// The answer with its translated keys put back, and what was renamed.
export const restoreSchemaKeys = (value, schema, { aliases = KEY_ALIASES } = {}) => {
  const stats = { renamed: [] };
  const repaired = repairAt(value, schema, aliases, stats, 0);
  return { value: stats.renamed.length ? repaired : value, renamed: stats.renamed };
};
