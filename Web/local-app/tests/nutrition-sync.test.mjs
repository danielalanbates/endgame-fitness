// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// The food diary follows the account: two devices talking to the real API on an in-memory database.
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { onRequest, hash } from "../../../Server/functions/api/endgame/[[path]].js";
import { syncNutrition, stamp, itemsOf } from "../nutrition-sync.mjs";
import { defaultNutritionSettings } from "../nutrition.mjs";

function db() {
  const raw = new DatabaseSync(":memory:");
  raw.exec("PRAGMA foreign_keys=ON");
  const dir = new URL("../../../Server/migrations/", import.meta.url);
  for (const f of readdirSync(dir).filter(f => f.endsWith(".sql")).sort()) raw.exec(readFileSync(new URL(f, dir), "utf8"));
  raw.exec("CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT NOT NULL,name TEXT); CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,token_hash TEXT NOT NULL,expires_at INTEGER NOT NULL);");
  const bound = (sql, a) => { const s = raw.prepare(sql); return {
    first: async () => s.get(...a) || null, all: async () => ({ results: s.all(...a) }),
    run: async () => ({ meta: { changes: Number(s.run(...a).changes) } }) }; };
  const prepare = sql => ({ ...bound(sql, []), bind: (...a) => bound(sql, a) });
  return { raw, prepare, async batch(st) { const out = []; for (const s of st) out.push(await s.run()); return out; } };
}
let n = 0;
async function member(DB) {
  const id = "u" + ++n, m = "m" + n, token = "tok" + n;
  DB.raw.prepare("INSERT INTO users(id,email,name) VALUES(?,?,?)").run(m, `p${n}@x.test`, "P");
  DB.raw.prepare("INSERT INTO ef_accounts(id,facebook_id,display_name,friend_code,created_at) VALUES(?,?,?,?,?)").run(id, "batesai:" + m, "P", String(n).padStart(16, "0"), 0);
  DB.raw.prepare("INSERT INTO ef_membership_links(membership_user_id,user_id) VALUES(?,?)").run(m, id);
  DB.raw.prepare("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)").run("s" + n, m, await hash(token), Math.floor(Date.now() / 1000) + 9999);
  return { id, token, account: m };
}
const request = (DB, who) => async (path, method = "GET", body) => {
  const r = await onRequest({ env: { DB }, params: { path: path.split("?")[0].split("/") }, request: new Request("https://batesai.org/api/endgame/" + path, {
    method, headers: { ...(who ? { Authorization: "Bearer " + who.token } : {}), ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }) });
  const data = await r.json();
  if (!r.ok) throw Object.assign(Error(data.error), { status: r.status });
  return data;
};

const blank = () => ({ settings: defaultNutritionSettings(), log: {}, weights: [], wearable: [], customFoods: [], savedMeals: [], sleep: [], daily: {}, health: null, plan: {} });
const food = (name, grams = 100) => ({ meal: "Lunch", name, grams, kcal: grams });
/** One device: its stored document, an edit (stamped, as saveNutrition does) and a sync. */
function device(DB, who, start = blank()) {
  let stored = start;
  return {
    get doc() { return stored; },
    edit(change, at = Date.now()) { const next = structuredClone(stored); change(next); stored = stamp(stored, next, at); },
    sync(account = who.account) { return syncNutrition({ doc: () => stored, write: d => { stored = d; }, send: request(DB, who), account }); },
  };
}

test("a new device gets the whole diary, and defaults never overwrite it", async () => {
  const DB = db(), who = await member(DB);
  const phone = device(DB, who);
  phone.edit(d => {
    d.settings.presetIds = ["nuts"]; d.settings.bodyFatPct = 22;
    d.log["2026-12-19"] = [food("Oats")]; d.weights = [{ date: "2026-12-19", kg: 90 }];
    d.health = { answeredAt: "2026-12-19T10:00:00Z", pregnant: true };
    d.customFoods = [{ id: "c1", name: "My bar" }]; d.savedMeals = [{ name: "Usual", items: [food("Eggs")] }];
  });
  await phone.sync();
  const laptop = device(DB, who);
  laptop.edit(d => { d.plan = { block: { kind: "baseline", start: "2026-12-19" }, history: [] }; }); // computed before the first pull
  phone.edit(d => { d.plan = { block: { kind: "lose", start: "2026-12-01" }, history: [] }; });
  await phone.sync();
  await laptop.sync();
  for (const k of ["settings", "health", "foods", "meals", "plan", "log:2026-12-19", "weight:2026-12-19"])
    assert.deepEqual(itemsOf(laptop.doc).get(k), itemsOf(phone.doc).get(k), k);
  await phone.sync();
  assert.deepEqual(phone.doc.settings.presetIds, ["nuts"]);
});

test("edits and removals travel both ways; the newest wins", async () => {
  const DB = db(), who = await member(DB), a = device(DB, who), b = device(DB, who);
  a.edit(d => { d.log["2026-12-19"] = [food("Oats"), food("Rice")]; }, Date.now() - 5000);
  await a.sync(); await b.sync();
  b.edit(d => { d.log["2026-12-19"].splice(0, 1); d.settings.waterMl = 3000; });
  await b.sync(); await a.sync();
  assert.deepEqual(a.doc.log["2026-12-19"].map(x => x.name), ["Rice"]);
  assert.equal(a.doc.settings.waterMl, 3000);
  a.edit(d => { d.settings.waterMl = 2000; }, Date.now() - 60_000); // an older edit, synced late
  b.edit(d => { d.settings.waterMl = 4000; });
  await b.sync(); await a.sync();
  assert.equal(a.doc.settings.waterMl, 4000);
});

test("a deleted entry stays deleted across later sync rounds on both devices", async () => {
  const DB = db(), who = await member(DB), a = device(DB, who), b = device(DB, who);
  a.edit(d => { d.log["2026-12-19"] = [food("Oats"), food("Rice")]; });
  await a.sync(); await b.sync();
  b.edit(d => { d.log["2026-12-19"].splice(0, 1); }); // delete Oats on b
  await b.sync(); // the delete goes up
  await b.sync(); // the ~1 s-later round: pull, merge, push again — Oats must not come back
  await a.sync();
  assert.deepEqual(a.doc.log["2026-12-19"].map(x => x.name), ["Rice"]);
  assert.deepEqual(b.doc.log["2026-12-19"].map(x => x.name), ["Rice"]);
  await b.sync(); await a.sync();
  assert.deepEqual(a.doc.log["2026-12-19"].map(x => x.name), ["Rice"], "still gone after another round");
});

test("food logged on two devices before either synced is all kept", async () => {
  const DB = db(), who = await member(DB);
  const a = device(DB, who, { ...blank(), log: { "2026-12-18": [food("Oats")] } });
  const b = device(DB, who, { ...blank(), log: { "2026-12-18": [food("Rice")] }, customFoods: [{ name: "Bar" }] });
  await a.sync(); await b.sync(); await a.sync();
  assert.deepEqual(a.doc.log["2026-12-18"].map(x => x.name).sort(), ["Oats", "Rice"]);
  assert.deepEqual(a.doc.customFoods.map(x => x.name), ["Bar"]);
});

test("one account never sees another's diary, a diary stays with its account, and deletion removes it", async () => {
  const DB = db(), mine = await member(DB), other = await member(DB);
  const a = device(DB, mine);
  a.edit(d => { d.log["2026-12-19"] = [food("Oats")]; });
  await a.sync();
  assert.deepEqual((await request(DB, other)("nutrition")).items, []);
  await assert.rejects(request(DB, null)("nutrition"), { status: 401 });
  assert.equal((await a.sync(other.account)).state, "other-account");
  await assert.rejects(request(DB, mine)("nutrition", "PUT", { items: [{ k: "nonsense", v: 1, t: 1 }] }), { status: 400 });
  await request(DB, mine)("account", "DELETE", { confirm: "DELETE" });
  assert.equal(DB.raw.prepare("SELECT COUNT(*) AS n FROM ef_nutrition_items").get().n, 0);
});
