// nutrition-sync.mjs — keeps the food diary in the signed-in account (/api/endgame/nutrition).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org
// The stored document is split into items (a day's food, a weigh-in, the settings …). Each edit stamps its item;
// devices merge item by item and the newest edit wins. A device's first sync never overwrites what the account has:
// food, saved meals and own foods from both sides are kept.
import { defaultNutritionSettings, migrateSettings } from "./nutrition.mjs";

const SINGLE = { settings: "settings", health: "health", plan: "plan", foods: "customFoods", meals: "savedMeals" };
const BY_DAY = { log: "log", daily: "daily" };                             // { [date]: value }
const ROWS = { weight: "weights", sleep: "sleep", wear: "wearable" };      // [{ date, … }]
const OVERLAP = 60_000, BATCH_ITEMS = 100, BATCH_CHARS = 1_000_000;

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
export const syncOf = doc => (doc.sync ||= { account: null, since: 0, skew: 0, stamps: {}, pushed: {} });

/** The document as a map of item key → value. */
export function itemsOf(doc) {
  const out = new Map();
  if (!doc) return out;
  if (doc.settings) out.set("settings", migrateSettings(doc.settings));
  if (doc.health) out.set("health", doc.health);
  if (doc.plan?.block) out.set("plan", doc.plan);
  out.set("foods", doc.customFoods || []).set("meals", doc.savedMeals || []);
  for (const [p, field] of Object.entries(BY_DAY)) for (const [date, v] of Object.entries(doc[field] || {})) out.set(`${p}:${date}`, v);
  for (const [p, field] of Object.entries(ROWS)) for (const row of doc[field] || []) if (row?.date) out.set(`${p}:${row.date}`, row);
  return out;
}

/** Nothing the player ever entered: absent, empty, or untouched default settings. */
export function isBlank(k, v) {
  if (v == null) return true;
  if (k === "settings") return same(migrateSettings(v), migrateSettings(defaultNutritionSettings()));
  return typeof v === "object" && !Object.keys(v).length;
}

function setItem(doc, k, v) {
  const [p, date] = k.split(":");
  if (SINGLE[p] && !date) {
    doc[SINGLE[p]] = v == null ? (p === "settings" ? defaultNutritionSettings() : p === "health" ? null : p === "plan" ? {} : [])
      : p === "settings" ? migrateSettings(v) : v;
  } else if (BY_DAY[p]) {
    const next = { ...(doc[BY_DAY[p]] || {}) };
    if (v == null) delete next[date]; else next[date] = v;
    doc[BY_DAY[p]] = next;
  } else if (ROWS[p]) {
    const rest = (doc[ROWS[p]] || []).filter(r => r.date !== date);
    doc[ROWS[p]] = v == null ? rest : [...rest, v].sort((a, b) => a.date.localeCompare(b.date));
  }
}

/** Marks every item that differs between the stored document and the one about to be stored. */
export function stamp(prev, next, now) {
  const sync = syncOf(next), a = itemsOf(prev), b = itemsOf(next);
  for (const k of new Set([...a.keys(), ...b.keys()])) {
    const before = a.get(k), after = b.get(k);
    if (same(before, after) || (before === undefined && isBlank(k, after))) continue;
    sync.stamps[k] = now + (sync.skew || 0);
  }
  return next;
}

/** First sync: what both sides hold for one item, without losing either. */
function join(k, mine, theirs) {
  if (theirs == null) return theirs;
  if (k.startsWith("log:")) { const have = new Set(theirs.map(x => JSON.stringify(x))); return [...theirs, ...mine.filter(x => !have.has(JSON.stringify(x)))]; }
  if (k === "foods" || k === "meals") { const have = new Set(theirs.map(x => x.name)); return [...theirs, ...mine.filter(x => !have.has(x.name))]; }
  if (k.startsWith("daily:")) return { ...mine, ...theirs };
  return theirs;
}

/** Applies the account's rows to the document. Returns true when the document's contents changed. */
export function mergeRemote(doc, rows, first) {
  const sync = syncOf(doc), local = itemsOf(doc);
  let changed = false;
  for (const { k, v: raw, t } of rows) {
    const v = k === "settings" && raw ? migrateSettings(raw) : raw;
    const mine = local.get(k), at = sync.stamps[k] || 0;
    if (same(mine, v)) { sync.stamps[k] = sync.pushed[k] = t; continue; }
    let keep;                                                              // undefined: take the account's
    if (k === "health" && mine && v) { if (String(mine.answeredAt || "") > String(v.answeredAt || "")) keep = { value: mine }; }
    else if (first) { if (!isBlank(k, mine)) { const both = join(k, mine, v); if (!same(both, v)) keep = { value: both }; } }
    else if (k === "plan" && mine?.block && v?.block && mine.block.start !== v.block.start) { if (mine.block.start > v.block.start) keep = { value: mine }; }
    else if (at > t) keep = { value: mine };
    const value = keep ? keep.value : v;
    if (!same(mine, value)) { setItem(doc, k, value); local.set(k, value); changed = true; }
    if (keep) { sync.stamps[k] = Math.max(at, t + 1); delete sync.pushed[k]; }
    else sync.stamps[k] = sync.pushed[k] = t;
  }
  return changed;
}

/** Items the account does not have yet. */
export function pending(doc) {
  const sync = syncOf(doc), local = itemsOf(doc);
  // Entered before sync existed: upload it, but any dated edit made anywhere else is newer.
  for (const [k, v] of local) if (!(k in sync.stamps) && !isBlank(k, v)) sync.stamps[k] = 1;
  return Object.entries(sync.stamps).filter(([k, t]) => sync.pushed[k] !== t).map(([k, t]) => ({ k, v: local.get(k) ?? null, t }));
}

function batches(items) {
  const out = [[]];
  let size = 0;
  for (const it of items) {
    const n = JSON.stringify(it).length;
    if (out.at(-1).length && (out.at(-1).length >= BATCH_ITEMS || size + n > BATCH_CHARS)) { out.push([]); size = 0; }
    out.at(-1).push(it); size += n;
  }
  return out.filter(b => b.length);
}

/**
 * One round: pull, merge, push. `doc()` returns the live document, `write(doc)` stores it without stamping,
 * `alive()` is false once the player or account changed. A document belongs to the first account it syncs with.
 */
export async function syncNutrition({ doc, write, send, account, alive = () => true, now = Date.now }) {
  let sync = syncOf(doc());
  if (sync.account && sync.account !== account) return { state: "other-account", changed: false };
  const remote = await send(`nutrition?since=${Math.max(0, sync.since - OVERLAP)}`);
  if (!alive()) return { state: "stale", changed: false };
  const d = doc();                                                         // may have been edited while we waited
  sync = syncOf(d);
  const changed = mergeRemote(d, remote.items, !sync.since);
  Object.assign(sync, { account, since: remote.now, skew: remote.now - now() });
  const out = pending(d);
  write(d);
  for (const batch of batches(out)) {
    await send("nutrition", "PUT", { items: batch });
    if (!alive()) return { state: "stale", changed };
    const cur = doc(), s = syncOf(cur);
    for (const it of batch) if (s.stamps[it.k] === it.t) s.pushed[it.k] = it.t;
    write(cur);
  }
  return { state: "synced", changed };
}
