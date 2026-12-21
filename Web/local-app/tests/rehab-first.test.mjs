// rehab-first.test.mjs — coming back from an injury, gentle rehab drills open every lifting day, ahead of the
// day's programming and never trimmed for goal fit.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import * as L from "../local-game.mjs";

const build = (t, a) => PM.buildFromAnswers(t, a, 1_800_000_000_000);
const fresh = () => { const store = L.freshStore(), id = "hero"; return { store, id, t: L.training(store, id), answers: { ...PG.defaultAnswers(), daysPerWeek: 4, equipment: "Full Gym" } }; };
const rehabOf = day => day.items.filter(i => (i.why || "").startsWith("Rehab first"));

test("a Low back injury opens lifting days with gentle rehab, ahead of the lifts", () => {
  const { t, answers } = fresh();
  const p = build(t, { ...answers, priorities: ["strength", "muscle", "sport"], injuries: ["Low back"] });
  // Accessory sessions split off the main day after rehab is placed: the main session carries it.
  const lifting = p.days.filter(d => d.kind !== "accessory" && d.items.some(i => i.kind === "lift"));
  assert.ok(lifting.length > 0);
  for (const d of lifting) {
    const rehab = rehabOf(d);
    assert.ok(rehab.length > 0 && rehab.length <= 3, "1-3 rehab drills");
    assert.deepEqual(d.items.slice(0, rehab.length).map(i => i.kind), rehab.map(() => "mobility"), "rehab first");
    for (const r of rehab) assert.ok(!PG.injuryFlags(r.name).includes("Low back"), `${r.name} is gentle on the low back`);
  }
});

test("no injury means no rehab block, and chest pain gets walks instead of drills", () => {
  const { t, answers } = fresh();
  const plain = build(t, { ...answers, priorities: ["strength", "muscle", "sport"] });
  assert.deepEqual(plain.days.flatMap(d => rehabOf(d)), [], "nothing to come back from");
  const chest = build(t, { ...answers, priorities: ["strength", "muscle", "sport"], injuries: ["Chest"] });
  assert.deepEqual(chest.days.flatMap(d => rehabOf(d)), [], "chest pain: easy walks, no drills");
});
