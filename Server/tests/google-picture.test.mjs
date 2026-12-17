// Copyright (c) 2026 Daniel Bates / Bates LLC. All rights reserved.
// Daniel, 2026-12-17: "can we integrate the google user's profile pic when they're logged in?"
// /me returns the member's own Google picture (users.avatar_url, saved by BatesAI sign-in); nothing else does.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { memoryD1 } from "../dev/d1-sqlite.mjs";
import { onRequest, hash, accountPicture } from "../functions/api/endgame/[[path]].js";

const PIC = "https://lh3.googleusercontent.com/a/EXAMPLE-picture=s96-c";
async function setup(avatar) {
  const DB = memoryD1();
  for (const f of ["0001_endgame.sql", "0002_batesai_membership.sql", "0003_guilds.sql", "0004_weekly_raids.sql", "0005_social.sql", "0006_gym_party.sql"])
    DB.raw.exec(readFileSync(new URL("../migrations/" + f, import.meta.url), "utf8"));
  DB.raw.prepare("INSERT INTO users(id,email,name,avatar_url) VALUES(?,?,?,?)").run("m1", "a@example.com", "Ada", avatar);
  DB.raw.prepare("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)").run("s1", "m1", await hash("tok"), Math.floor(Date.now() / 1000) + 1000);
  return DB;
}
const me = async DB => (await (await onRequest({ env: { DB }, params: { path: ["me"] },
  request: new Request("https://batesai.org/api/endgame/me", { headers: { Authorization: "Bearer tok" } }) })).json()).user;

test("/me includes the signed-in member's Google picture", async () => {
  assert.equal((await me(await setup(PIC))).avatar_url, PIC);
});
test("/me gives no picture when there is none or it isn't a Google-hosted https address", async () => {
  for (const bad of [null, "", "http://lh3.googleusercontent.com/a/x", "https://evil.example/a.png", 'https://lh3.googleusercontent.com/a/x"onerror="1', "javascript:alert(1)"])
    assert.equal((await me(await setup(bad))).avatar_url, null, String(bad));
});
test("a users table without avatar_url (or any read error) just means no picture, never a failed sign-in", async () => {
  const broken = { prepare: () => ({ bind: () => ({ first: async () => { throw Error("no such column: avatar_url"); } }) }) };
  assert.equal(await accountPicture(broken, "m1"), null);
});
test("the picture is only on /me: never saved into ef_ tables", async () => {
  const DB = await setup(PIC);
  await me(DB);
  const tables = DB.raw.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'ef_%'").all().map(r => r.name);
  for (const t of tables) assert.ok(!JSON.stringify(DB.raw.prepare(`SELECT * FROM ${t}`).all()).includes("googleusercontent"), t);
});
