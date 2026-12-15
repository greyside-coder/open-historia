#!/usr/bin/env node
// Brings the Turkish packs into line with the glossary (src/Game/AI/locales/trStyleGuide.js):
// public/lang/tr.json (the interface) and public/lang/prompts/tr.json (the
// prompts' guidance passages).
//
//   node scripts/i18n/apply-tr-glossary.mjs           rewrite the packs, and list what changed
//   node scripts/i18n/apply-tr-glossary.mjs --check   change nothing; exit 1 when a string has drifted
//
// The packs keep their own layout (the interface pack is one line, the
// passages' pack as it is) and their key order.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const { applyTrRewrites } = await import(pathToFileURL(path.join(root, "src/Game/AI/locales/trStyleGuide.js")).href);
const check = process.argv.includes("--check");

const PACKS = ["public/lang/tr.json", "public/lang/prompts/tr.json"];
let drifted = 0;
for (const relative of PACKS) {
  const file = path.join(root, relative);
  const source = fs.readFileSync(file, "utf8");
  const pack = JSON.parse(source);
  const changes = [];
  for (const [english, translation] of Object.entries(pack)) {
    const next = applyTrRewrites(english, translation);
    if (next !== translation) {
      changes.push({ english, before: translation, after: next });
      pack[english] = next;
    }
  }
  drifted += changes.length;
  for (const change of changes) {
    console.log(`${relative}: ${change.english.slice(0, 80)}\n  - ${change.before.slice(0, 160)}\n  + ${change.after.slice(0, 160)}`);
  }
  if (!check && changes.length) {
    const indented = /^\{\n/.test(source);
    const text = indented ? JSON.stringify(pack, null, 1) : JSON.stringify(pack);
    fs.writeFileSync(file, text + (source.endsWith("\n") ? "\n" : ""));
  }
  console.log(`${relative}: ${changes.length} string(s) ${check ? "differ from" : "brought into line with"} the glossary`);
}
if (check && drifted) process.exit(1);
