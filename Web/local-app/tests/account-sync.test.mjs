// Returning users never redo onboarding: legacy mapping, migration, cloud payload.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as AS from "../account-sync.mjs";
import * as L from "../local-game.mjs";
import { validateState } from "../../../Server/functions/_lib/endgame-engine.mjs";

const mem = (init = {}) => { const m = new Map(Object.entries(init)); return { get length() { return m.size; }, key: i => [...m.keys()][i] ?? null,
  getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), _m: m }; };
const oldPlayer = (o = {}) => ({ id: "acc1", name: "Daniel", goal: "strength", equipment: "gym", days: 4, minutes: 60, unit: "lb", created: 1, sessions: [],
  active: null, plan: null, claimed: [], recovery: 3, assessment: { experience: "intermediate", age: 41, weight: 200, height: 70, bench: 185, squat: 225, deadlift: 275, accepted: true }, ...o });
const oldState = p => ({ version: 1, selected: p.id, players: [p], rivals: [] });

test("maps old answers to the port profile with derived defaults and a review flag", () => {
  const m = AS.mapLegacyPlayer(oldPlayer());
  assert.equal(m.profile.name, "Daniel");
  assert.deepEqual(m.profile.primaryGoals, ["Get Stronger"]);
  assert.equal(m.profile.availableEquipment, "Full Gym");
  assert.equal(m.profile.experienceLevel, "Intermediate");
  assert.equal(m.profile.weight, 200); assert.equal(m.profile.benchPress5RM, 185);
  assert.equal(m.programming.priorities[0], "strength");
  assert.equal(m.programming.daysPerWeek, 4); assert.equal(m.programming.sessionLength, 60);
  assert.equal(m.programming.age, 41); assert.equal(m.programming.trainingYears, 1); assert.equal(m.programming.sex, "unspecified");
  assert.deepEqual(m.programming.injuries, []);
  assert.equal(m.needsReview, true);
  assert.equal(AS.mapLegacyPlayer({ name: "x" }), null);
  const bw = AS.mapLegacyPlayer(oldPlayer({ goal: "balanced", equipment: "dumbbells", minutes: 20, assessment: undefined }));
  assert.equal(bw.profile.availableEquipment, "Home Gym"); assert.equal(bw.programming.sessionLength, 30); assert.equal(bw.profile.experienceLevel, "Beginner");
});

test("migration: legacy device + per-account keys → onboarded port players; legacy keys untouched; one-time", () => {
  const raw1 = JSON.stringify(oldState(oldPlayer()));
  const raw2 = JSON.stringify({ state: oldState(oldPlayer({ id: "acc2", name: "Jo", goal: "muscle" })), revision: 3, dirty: false });
  const s = mem({ "endgamefitness.local.v1": raw1, "endgamefitness.local.v1.acc2": raw2, "endgamefitness.local.v1.acc2.recovery": raw2,
    "endgamefitness.local.v1.last": JSON.stringify({ user: {} }) });
  const store = L.freshStore();
  assert.equal(AS.migrateLegacy(store, s), 2);
  assert.equal(store.players.length, 2);
  const jo = store.players.find(p => p.name === "Jo");
  assert.equal(jo.legacyAccountId, "acc2");
  assert.equal(L.game(store, jo.id).onboarded, true);
  assert.equal(L.training(store, jo.id).programmingReview, "pending");
  assert.equal(s.getItem("endgamefitness.local.v1"), raw1);
  assert.equal(s.getItem("endgamefitness.local.v1.acc2"), raw2);
  assert.equal(AS.migrateLegacy(store, s), 0);
  assert.equal(store.players.length, 2);
});

test("migration never overwrites an already onboarded port player and selects a lone player", () => {
  const store = L.freshStore();
  const p = L.addPlayer(store, { name: "Daniel" });
  L.game(store, p.id).onboarded = true; L.training(store, p.id).profile = { name: "Daniel", primaryGoals: ["Longevity"] };
  AS.migrateLegacy(store, mem({ "endgamefitness.local.v1": JSON.stringify(oldState(oldPlayer())) }));
  assert.deepEqual(L.training(store, p.id).profile.primaryGoals, ["Longevity"]);
  assert.equal(store.currentPlayerId, p.id);
});

test("cloud payload passes the server validator, keeps old data and round-trips the port answers", () => {
  const user = { id: "acc1", display_name: "Daniel B" };
  const store = L.freshStore();
  const p = L.addPlayer(store, { name: "Daniel" });
  AS.applyMapped(store, p.id, AS.mapLegacyPlayer(oldPlayer()));
  L.training(store, p.id).programming.injuries = ["Knee"];
  const old = oldState(oldPlayer({ claimed: ["q1"] }));
  const state = validateState(JSON.parse(JSON.stringify(AS.cloudPayload(old, user, store, p.id))));
  assert.deepEqual(state.players[0].claimed, ["q1"]);
  assert.equal(state.players[0].port.programming.injuries[0], "Knee");
  const fresh = validateState(AS.cloudPayload(null, user, store, p.id));
  assert.equal(fresh.players[0].id, "acc1");
  // another device restores the exact answers
  const other = L.freshStore(), q = L.addPlayer(other, { name: "Daniel" });
  assert.ok(AS.applyMapped(other, q.id, AS.mapLegacyPlayer(state.players[0])));
  assert.deepEqual(L.training(other, q.id).programming.injuries, ["Knee"]);
  assert.equal(L.game(other, q.id).onboarded, true);
  assert.equal(AS.cloudPayload(null, user, L.freshStore(), "nobody"), null);
});
