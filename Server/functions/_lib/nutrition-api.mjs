// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// D1 handlers for /api/endgame/nutrition: the signed-in player's own food diary. Items are opaque JSON to the server
// (it computes nothing from them and no other account can read them). Newest edit of each item wins.
const KEY = /^(settings|health|plan|foods|meals|(log|daily|weight|sleep|wear):\d{4}-\d{2}-\d{2})$/;
const MAX_ITEMS = 200, MAX_VALUE = 500_000, MAX_ROWS = 25_000, MAX_BYTES = 8_000_000;
const q = (db, sql, ...args) => db.prepare(sql).bind(...args);

export async function getNutrition(db, user, since, nowMs) {
  const from = Number.isSafeInteger(since) && since > 0 ? since : 0;
  const { results } = await q(db, "SELECT k,v,t FROM ef_nutrition_items WHERE user_id=? AND seq>=? ORDER BY seq,k", user, from).all();
  return { items: results.map(r => ({ k: r.k, v: JSON.parse(r.v), t: r.t })), now: nowMs };
}

export async function putNutrition(db, user, body, nowMs) {
  const items = body?.items;
  if (!Array.isArray(items) || !items.length || items.length > MAX_ITEMS) throw Error("Invalid nutrition items");
  const rows = items.map(it => {
    if (!it || typeof it.k !== "string" || !KEY.test(it.k) || !Number.isSafeInteger(it.t) || it.t < 0) throw Error("Invalid nutrition item");
    const v = JSON.stringify(it.v ?? null);
    if (v.length > MAX_VALUE) throw Error("Payload too large");
    return { k: it.k, v, t: Math.min(it.t, nowMs) }; // a device with a fast clock cannot lock an item
  });
  const used = await q(db, "SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(v)),0) AS bytes FROM ef_nutrition_items WHERE user_id=?", user).first();
  if (used.n >= MAX_ROWS || used.bytes >= MAX_BYTES) {
    // A full store still takes a save that makes it no bigger (an item replaced by something no larger), so a player can
    // clear space instead of being locked out for good.
    const { results } = await q(db, "SELECT k,LENGTH(v) AS n FROM ef_nutrition_items WHERE user_id=? AND k IN (SELECT value FROM json_each(?))", user, JSON.stringify(rows.map(r => r.k))).all();
    const have = new Map(results.map(r => [r.k, r.n]));
    if (!rows.every(r => have.has(r.k) && r.v.length <= have.get(r.k))) throw Error("Payload too large: nutrition storage is full");
  }
  await db.batch(rows.map(r => q(db,
    "INSERT INTO ef_nutrition_items(user_id,k,v,t,seq) VALUES(?,?,?,?,?) ON CONFLICT(user_id,k) DO UPDATE SET v=excluded.v,t=excluded.t,seq=excluded.seq WHERE excluded.t>ef_nutrition_items.t",
    user, r.k, r.v, r.t, nowMs)));
  return { saved: rows.length, now: nowMs };
}
