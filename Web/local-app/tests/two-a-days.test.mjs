import test from "node:test";
import assert from "node:assert/strict";
import * as PG from "../program-generator.mjs";

const CARDIO = new Set(["zone2", "intervals", "conditioning"]);
test("multi-session days: every second is effort, never two cardio, never walks or bedtime breathing", () => {
  const a = PG.defaultAnswers();
  assert.equal(a.sessionsPerDay, 2);
  for (const n of [2, 3, 4]) for (const prio of [["conditioning"], ["fatloss", "conditioning"], ["mobility", "longevity"], ["muscle"]]) {
    const p = PG.generateProgram({ ...a, priorities: prio, sessionsPerDay: n });
    const main = p.days.filter(d => !d.session);
    assert.equal(main.length, a.daysPerWeek);
    for (const m of main) {
      const today = p.days.filter(d => d.weekday === m.weekday);
      // Extra sessions are training that takes effort (accessory or Zone 2); slots with nothing useful left stay empty.
      assert.ok(today.length <= n, `${prio} x${n}: ${today.length} sessions`);
      assert.equal(new Set(today.filter(d => d.session).map(d => d.label.split(" · ")[1])).size, today.length - 1, "no kind repeats in a day");
      assert.ok(today.every(d => !d.session || ["accessory", "zone2"].includes(d.kind)), "only effort counts as a session");
      assert.ok(!today.some(d => d.session && /walk|breathing|recovery/i.test(d.label)), "no walks or bedtime routines on training days");
      assert.ok(today.filter(d => d.items.some(it => it.kind === "lift")).length <= 2, "at most main + accessory strength");
      assert.ok(today.filter(d => CARDIO.has(d.kind)).length <= 1, `one cardio session a day (${prio} x${n})`);
      for (const d of today.filter(d => d.session)) assert.ok(!d.items.some(it => it.kind === "intervals"));
      for (const d of today.filter(d => d.session && d.kind === "accessory")) assert.ok(d.items.length && d.items.every(it => it.kind === "lift"), "accessory sessions are lifts");
    }
  }
  assert.ok(PG.generateProgram({ ...a, priorities: ["conditioning"] }).days.some(d => d.kind === "zone2" && d.session));
});
test("accessory seconds split the day's own work: weekly sets are identical to one session a day", () => {
  const base = { ...PG.defaultAnswers(), priorities: ["muscle", "strength", "longevity", "fatloss", "conditioning", "sport", "mobility"], sessionsPerDay: 2 };
  const one = PG.generateProgram({ ...base, sessionsPerDay: 1 });
  const two = PG.generateProgram(base);
  assert.deepEqual(PG.weeklySets(two), PG.weeklySets(one));
  const acc = two.days.filter(d => d.session && d.kind === "accessory");
  assert.ok(acc.length > 0, "lift days gain accessory sessions");
  for (const d of acc) {
    const main = two.days.find(m => !m.session && m.weekday === d.weekday);
    assert.ok(main && d.items.every(it => it.kind === "lift"), "accessory sessions are lifted, not walks");
    assert.ok(PG.minutesOf(d) >= 8, "accessory sessions are real sessions");
  }
});
test("empty quotas still yield lifting seconds: every lift day splits, compounds if it must", () => {
  const P = ["muscle", "strength", "longevity", "mobility", "fatloss", "conditioning", "sport"];
  const rankAt = (id, i) => { const o = P.filter(x => x !== id); o.splice(i, 0, id); return o; };
  const base = { ...PG.defaultAnswers(), priorities: rankAt("mobility", 6), sessionsPerDay: 2 };
  const two = PG.generateProgram(base);
  const mains = two.days.filter(d => !d.session);
  assert.ok(mains.length > 0);
  for (const m of mains) {
    const today = two.days.filter(d => d.weekday === m.weekday);
    const acc = today.find(d => d.session && d.kind === "accessory");
    assert.ok(acc, `${m.label} splits a second session`);
    assert.ok(acc.items.every(it => it.kind === "lift"), "the second session is lifting");
  }
  assert.deepEqual(PG.weeklySets(two), PG.weeklySets(PG.generateProgram({ ...base, sessionsPerDay: 1 })));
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

const P = ["muscle", "strength", "longevity", "mobility", "fatloss", "conditioning", "sport"];
const rankAt = (id, i) => { const o = P.filter(x => x !== id); o.splice(i, 0, id); return o; };
test("mobility lives inside sessions: mains carry more of it when ranked first, never standalone", () => {
  const mobMin = p => p.days.filter(d => !d.session).flatMap(d => d.items).filter(i => i.kind === "mobility").reduce((s, i) => s + (i.minutes || 0), 0);
  for (const d of [3, 4, 5, 6]) for (const n of [2, 3, 4]) {
    const base = { ...PG.defaultAnswers(), daysPerWeek: d, sessionsPerDay: n, age: 35, injuries: [] };
    const first = mobMin(PG.generateProgram({ ...base, priorities: rankAt("mobility", 0) }));
    const last = mobMin(PG.generateProgram({ ...base, priorities: rankAt("mobility", 6) }));
    assert.ok(first > last, `${d}d x${n}: mobility first (${first} min) beats mobility last (${last} min)`);
    assert.ok(!PG.generateProgram({ ...base, priorities: rankAt("mobility", 0) }).days.some(x => x.session && x.kind === "mobility"), "no standalone mobility sessions");
  }
  // Sore spots or 55+ keep joint-care repeat limits and ROM-steered drills instead of forced minutes:
  // ranked priorities win, and the weekly set floors are never traded away for them.
  assert.equal(PG.generateProgram({ ...PG.defaultAnswers(), priorities: rankAt("mobility", 6), injuries: ["Knee"] }).config.jointCare, true);
  assert.equal(PG.generateProgram({ ...PG.defaultAnswers(), priorities: rankAt("mobility", 6), age: 60 }).config.jointCare, true);
});
test("max daily workout time: every day of every mesocycle week fits inside it, all sessions included", () => {
  let n = 0;
  for (const cap of [30, 45, 60, 75, 90, 120]) for (const spd of [1, 2, 3, 4]) for (const top of P) for (const d of [3, 5])
    for (const extra of [{}, { scheduleMode: "rolling", daysOn: 2, daysOff: 1 }, { age: 62, injuries: ["Shoulder"] }, { equipment: "Bodyweight", trainingYears: 0 }]) {
      const p = PG.generateProgram({ ...PG.defaultAnswers(), priorities: rankAt(top, 0), dailyMinutes: cap, sessionsPerDay: spd, daysPerWeek: d, ...extra }); n++;
      for (const wk of p.meso.weeks) {
        const days = PG.weekForMeso(p, wk.week), byDay = new Map();
        for (const x of days) byDay.set(x.weekday, (byDay.get(x.weekday) || 0) + PG.minutesOf(x));
        for (const [day, m] of byDay) assert.ok(m <= cap + 1e-6, `${top} cap ${cap} x${spd} ${d}d ${JSON.stringify(extra)} week ${wk.week} ${day}: ${m.toFixed(1)} min`);
      }
    }
  assert.ok(n > 1000);
});
test("max daily workout time: training keeps most of the day; extras shrink or drop first", () => {
  const p = PG.generateProgram({ ...PG.defaultAnswers(), priorities: rankAt("muscle", 0), dailyMinutes: 60, sessionsPerDay: 2 });
  for (const d of p.days.filter(x => !x.session)) {
    const training = PG.minutesOf(d) + p.days.filter(x => x.session && x.weekday === d.weekday && x.kind === "accessory").reduce((s, x) => s + PG.minutesOf(x), 0);
    assert.ok(training >= 40, `${d.label} ${training}`);
  }
  // No limit: sessions sized to the work; a limit never makes the main session longer.
  const free = PG.generateProgram({ ...PG.defaultAnswers(), priorities: rankAt("muscle", 0), sessionsPerDay: 1 });
  const capped = PG.generateProgram({ ...PG.defaultAnswers(), priorities: rankAt("muscle", 0), sessionsPerDay: 1, dailyMinutes: 45 });
  assert.ok(capped.answers.sessionLength <= 45 && capped.answers.sessionLength <= free.answers.sessionLength);
});
test("no daily limit: muscle-first sessions grow until the week reaches its weekly set floors", () => {
  let short = 0, n = 0;
  for (const sec of P.slice(1)) for (const age of [25, 45, 62]) for (const d of [3, 4, 5, 6]) for (const eq of ["Full Gym", "Home Gym", "Minimal"]) {
    const p = PG.generateProgram({ ...PG.defaultAnswers(), priorities: ["muscle", sec], age, daysPerWeek: d, equipment: eq, trainingYears: 2, sessionsPerDay: 1 }); n++;
    const v = PG.weeklySets(p), t = PG.volumeTargets(p.answers, p.weights);
    const gap = Object.keys(t).reduce((s, g) => s + Math.max(0, t[g].lo - v[g]), 0);
    if (gap > 1.01) short++;
  }
  assert.ok(short <= n * 0.05, `${short}/${n} muscle-first programs more than a set short of their floors`);
});
test("old saves with a fixed main-session length keep it; a daily limit replaces it", () => {
  assert.equal(PG.normalizeAnswers({ priorities: [], sessionLength: 75 }).sessionLength, 75);
  assert.equal(PG.normalizeAnswers({ priorities: [], sessionLength: 75 }).dailyMinutes, 0);
  const n = PG.normalizeAnswers({ ...PG.defaultAnswers(), sessionLengthAuto: false, sessionLength: 75, dailyMinutes: 50, sessionsPerDay: 1 });
  assert.equal(n.sessionLengthAuto, true); assert.ok(n.sessionLength <= 50);
});

test("every session has an effort core: mobility, breathing and steps never stand alone", () => {
  const effort = it => it.kind === "lift" || it.kind === "intervals" || it.kind === "metcon" ||
    (it.kind === "cardio" && (it.minutes || 0) >= 10) || (it.kind === "stability" && (it.sets || 0) >= 1);
  const P = ["muscle", "strength", "longevity", "mobility", "fatloss", "conditioning", "sport"];
  const rankAt = (id, i) => { const o = P.filter(x => x !== id); o.splice(i, 0, id); return o; };
  for (const top of P) for (const n of [1, 2, 3]) {
    const p = PG.generateProgram({ ...PG.defaultAnswers(), priorities: rankAt(top, 0), sessionsPerDay: n });
    for (const d of p.days) assert.ok(d.items.some(effort), `${top} x${n}: ${d.label} has training that takes effort`);
  }
});
