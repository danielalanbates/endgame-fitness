import test from "node:test";
import assert from "node:assert/strict";
import * as PG from "../program-generator.mjs";

test("two-a-days: new answers default to 2 sessions; PM sessions add no lifts and respect their time cap", () => {
  const a = PG.defaultAnswers();
  assert.equal(a.sessionsPerDay, 2);
  for (const [prio, len] of [[["conditioning"], 30], [["mobility", "longevity"], 20], [["muscle"], 45]]) {
    const p = PG.generateProgram({ ...a, priorities: prio, secondSessionLength: len });
    const main = p.days.filter(d => d.session !== 2), pm = p.days.filter(d => d.session === 2);
    assert.equal(main.length, a.daysPerWeek);
    assert.equal(pm.length, a.daysPerWeek);
    for (const d of pm) {
      assert.ok(!d.items.some(it => it.kind === "lift"), "PM session has no lifting");
      assert.ok(PG.minutesOf(d) <= len + 1, `PM ${PG.minutesOf(d)} <= ${len}`);
      assert.ok(main.some(m => m.weekday === d.weekday), "PM follows a main session day");
    }
  }
  assert.ok(PG.generateProgram({ ...a, priorities: ["conditioning"] }).days.some(d => d.kind === "zone2" && d.session === 2));
  assert.ok(PG.generateProgram({ ...a, priorities: ["mobility", "longevity"] }).days.some(d => d.kind === "mobility" && d.session === 2));
});
test("two-a-days: choosing 1 session, or old saves without the field, keep one session a day", () => {
  assert.equal(PG.generateProgram({ ...PG.defaultAnswers(), sessionsPerDay: 1 }).days.length, 4);
  const { sessionsPerDay, ...old } = PG.defaultAnswers();
  assert.equal(PG.generateProgram(old).days.length, 4);
});
