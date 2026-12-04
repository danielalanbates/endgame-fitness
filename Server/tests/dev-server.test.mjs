// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Two signed-in players over real HTTP: the flows a Google/Apple login would otherwise gate.
import test from "node:test";
import assert from "node:assert/strict";
import { startDevServer } from "../../scripts/dev-server.mjs";

test("dev server: sign in two players and play together", async (t) => {
  const server = await startDevServer({ port: 0 });
  t.after(server.close);
  const signIn = async (name) => {
    const r = await fetch(`${server.url}/dev/login?as=${name}`, { redirect: "manual" });
    assert.equal(r.status, 302);
    const cookie = r.headers.get("set-cookie").split(";")[0];
    return async (path, method = "GET", body, origin = server.url) => {
      const res = await fetch(`${server.url}/api/endgame/${path}`, {
        method, headers: { Cookie: cookie, Origin: origin, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
      return { status: res.status, body: await res.json() };
    };
  };
  const ada = await signIn("ada"), bea = await signIn("bea");
  const me = (await ada("me")).body.user, her = (await bea("me")).body.user;
  assert.equal(me.display_name, "Ada");

  assert.equal((await ada("friends", "POST", { code: her.friend_code }, "https://evil.example")).status, 403);
  assert.equal((await ada("friends", "POST", { code: her.friend_code })).status, 200);
  assert.equal((await bea("friends/respond", "POST", { id: me.id, accept: true })).status, 200);

  const now = Date.now();
  const workout = { id: "w1", name: "Leg day", day: new Date(now).toISOString().slice(0, 10), started: now - 3600000, finished: now - 60000,
    exercises: [{ id: "bsquat", sets: [{ weight: 100, reps: 5, rir: 2, done: true }] }] };
  const state = { version: 1, players: [{ id: her.id, name: "Bea", unit: "kg", sessions: [workout], claimed: [] }], selected: her.id, rivals: [] };
  const saved = await bea("state", "PUT", { revision: 0, state });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));

  const feed = (await ada("social/feed")).body.events;
  assert.equal(feed[0].id, her.id + ":w1");
  assert.equal((await ada("social/kudos", "POST", { eventId: feed[0].id, emoji: "💪" })).status, 200);
  assert.equal((await ada("social/leaderboard?scope=friends&metric=relVolume")).status, 200);
  assert.equal((await ada("social/challenges", "POST", { opponentId: her.id, metric: "relVolume" })).status, 200);

  const page = await fetch(server.url + "/endgamefitness/");
  assert.match(await page.text(), /app\.mjs/);
  assert.equal((await fetch(server.url + "/endgamefitness/..%2F..%2Fpackage.json")).status, 404);
  const oauth = await fetch(server.url + "/api/auth/oauth/google?return_to=https%3A%2F%2Fevil.example", { redirect: "manual" });
  assert.equal(oauth.headers.get("location"), "/dev?return_to=%2Fendgamefitness%2F");
});
