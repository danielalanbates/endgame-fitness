import test from "node:test";
import assert from "node:assert/strict";
import * as PG from "../program-generator.mjs";

const CARDIO = new Set(["zone2", "intervals", "conditioning"]);
test("multi-session days: up to 4, never two strength or two cardio sessions in one day", () => {
  const a = PG.defaultAnswers();
  assert.equal(a.sessionsPerDay, 2);
  for (const n of [2, 3, 4]) for (const prio of [["conditioning"], ["fatloss", "conditioning"], ["mobility", "longevity"], ["muscle"]]) {
    const p = PG.generateProgram({ ...a, priorities: prio, sessionsPerDay: n });
    const main = p.days.filter(d => !d.session);
    assert.equal(main.length, a.daysPerWeek);
    assert.equal(p.days.length, a.daysPerWeek * n);
    for (const m of main) {
      const today = p.days.filter(d => d.weekday === m.weekday);
      assert.equal(today.length, n);
      assert.ok(today.filter(d => d.items.some(it => it.kind === "lift")).length <= 1, "one strength session a day");
      assert.ok(today.filter(d => CARDIO.has(d.kind)).length <= 1, `one cardio session a day (${prio} x${n})`);
      for (const d of today.filter(d => d.session)) assert.ok(!d.items.some(it => it.kind === "lift" || it.kind === "intervals"));
    }
  }
  assert.ok(PG.generateProgram({ ...a, priorities: ["conditioning"] }).days.some(d => d.kind === "zone2" && d.session));
  assert.ok(PG.generateProgram({ ...a, priorities: ["mobility", "longevity"] }).days.some(d => d.kind === "mobility" && d.session));
});
test("session length is automatic by default and follows experience/days; old saves keep their number", () => {
  const a = PG.defaultAnswers();
  assert.equal(PG.normalizeAnswers(a).sessionLengthAuto, true);
  assert.ok(PG.normalizeAnswers({ ...a, trainingYears: 0 }).sessionLength < PG.normalizeAnswers({ ...a, trainingYears: 8 }).sessionLength);
  assert.equal(PG.normalizeAnswers({ priorities: [], sessionLength: 90 }).sessionLength, 90);
  assert.equal(PG.normalizeAnswers({ ...a, sessionLengthAuto: false, sessionLength: 45 }).sessionLength, 45);
});
test("one session, or old saves without the field, keep one session a day", () => {
  assert.equal(PG.generateProgram({ ...PG.defaultAnswers(), sessionsPerDay: 1 }).days.length, 4);
  const { sessionsPerDay, ...old } = PG.defaultAnswers();
  assert.equal(PG.generateProgram(old).days.length, 4);
});
test("days on / days off: one cycle of Day 1..N, weekly volume from the average days per week", () => {
  const a = PG.normalizeAnswers({ ...PG.defaultAnswers(), scheduleMode: "rolling", daysOn: 3, daysOff: 1, sessionsPerDay: 1 });
  assert.equal(a.daysPerWeek, 5); assert.deepEqual(a.weekdays, []);
  const p = PG.generateProgram(a);
  assert.deepEqual(p.days.map(d => d.weekday), ["Day 1", "Day 2", "Day 3"]);
});
