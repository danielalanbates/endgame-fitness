// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// Short on Time (short-on-time.mjs): one day cut to the minutes the player has, for today only. The main lifts stay, the ramp-up
// sets stay, everything fits, and the rest of the program is untouched.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as ST from "../short-on-time.mjs";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import * as SW from "../../../scripts/sweep-programs.mjs";

const build = (over = {}) => PG.generateProgram({ ...PG.defaultAnswers(), sessionLength: 60, ...over });
const liftDays = p => p.days.map((d, i) => i).filter(i => PG.dayForWeek(p, i, 1).items.some(it => it.kind === "lift" && it.essential));

test("which minutes are offered, and the suggested one", () => {
  assert.deepEqual(ST.choicesFor(60), [15, 20, 30, 45]);
  assert.deepEqual(ST.choicesFor(30), [15, 20]);
  assert.deepEqual(ST.choicesFor(20), [], "a 20-minute day has nothing worth cutting");
  assert.equal(ST.defaultChoice(60), 30);
  assert.equal(ST.defaultChoice(30), 15);
  assert.equal(ST.defaultChoice(10), null);
});

test("the pick is for today and this day of the plan only, and Undo removes it", () => {
  const t = {}, w = { dayIndex: 2, workoutType: "Upper A" }, now = Date.UTC(2026, 11, 24, 18);
  assert.equal(ST.pickFor(t, w, now), null);
  ST.setPick(t, w, 20, now);
  assert.equal(ST.pickFor(t, w, now), 20);
  assert.equal(ST.pickFor(t, { dayIndex: 3, workoutType: "Lower B" }, now), null, "another day of the plan stays full");
  assert.equal(ST.pickFor(t, w, now + 36 * 36e5), null, "tomorrow the same day is full again");
  ST.clearPick(t);
  assert.equal(ST.pickFor(t, w, now), null);
});

test("a lifting day keeps its main lifts and ramp-up sets, pairs lifts and fits the time", () => {
  const p = build();
  for (const di of liftDays(p)) {
    const d = PG.dayForWeek(p, di, 1), main = d.items.filter(it => it.kind === "lift" && it.essential).map(it => it.name);
    const ramps = d.items.filter(it => /ramp-?up sets for/i.test(it.name)).map(it => it.name);
    for (const m of ST.choicesFor(PG.minutesOf(d))) {
      const r = ST.shortenDay(d, m), names = r.items.map(it => it.name);
      assert.ok(r.short.after <= m + 1, `${d.label} at ${m} min runs ${r.short.after}`);
      assert.ok(main.every(n => names.includes(n)), `${d.label} at ${m} min keeps ${main.join(", ")}`);
      for (const rp of ramps) if (main.some(n => rp.includes(n))) assert.ok(names.includes(rp), `${d.label} at ${m} keeps the ramp-up for its main lift`);
      for (const it of r.items) if (it.kind === "lift") { assert.ok(it.sets >= 1); assert.ok(it.restSec > 0 || it.protocol === "myo" || it.protocol === "restpause", "every lift has today's rest"); }
      assert.ok(r.items.filter(it => it.kind === "mobility").length <= 1, "at most one cooldown stretch");
      assert.ok(r.short.lines.length >= 2 && /^Kept: /.test(r.short.lines[0]));
    }
  }
});

test("shorter rests on lifts done alone, 60 s inside a pair, and never more sets than planned", () => {
  const p = build(), di = liftDays(p)[0], d = PG.dayForWeek(p, di, 1), r = ST.shortenDay(d, 30);
  const planned = new Map(d.items.filter(it => it.kind === "lift").map(it => [it.name, it.sets]));
  for (const it of r.items.filter(x => x.kind === "lift")) {
    assert.ok(it.sets <= planned.get(it.name), `${it.name} ${it.sets} of ${planned.get(it.name)}`);
    if (it.superset) assert.equal(it.restSec, 60);
    else assert.ok(it.restSec <= PM.restFor({ ...it, superset: false }, d.intensity), `${it.name} rests less than usual`);
  }
  assert.ok(r.short.paired >= 1, "at least one pair of lifts in 30 minutes");
});

test("the day passed in is not changed, and a day that already fits comes back whole", () => {
  const p = build(), di = liftDays(p)[0], d = PG.dayForWeek(p, di, 1), before = JSON.stringify(d);
  ST.shortenDay(d, 15);
  assert.equal(JSON.stringify(d), before);
  const fits = ST.shortenDay(d, 200);
  assert.equal(fits.short.fits, true);
  assert.equal(fits.items.length, d.items.length);
});

test("a cardio day keeps its cardio and shortens it", () => {
  const p = build();
  const di = p.days.findIndex((d, i) => { const x = PG.dayForWeek(p, i, 1); return !x.items.some(it => it.kind === "lift") && x.items.some(it => it.kind === "cardio"); });
  assert.ok(di >= 0, "the default program has a cardio day");
  const d = PG.dayForWeek(p, di, 1), r = ST.shortenDay(d, 15);
  const cardio = r.items.find(it => it.kind === "cardio");
  assert.ok(cardio && cardio.minutes < d.items.find(it => it.kind === "cardio").minutes);
  assert.ok(r.short.after <= 15);
});

test("an EMOM is cut by whole minutes and keeps its name in step", () => {
  const day = { items: [{ kind: "warmup", name: "Warm-up: Easy Cardio (Bike)", sets: 1, reps: "", minutes: 5, muscles: {}, perSet: 0 },
    { kind: "metcon", protocol: "emom", sets: 20, reps: "", minutes: 20, seconds: 60, restSecs: 60, rounds: 20, movements: [{ name: "Pushups", reps: 8 }, { name: "Bodyweight Squats", reps: 12 }], name: "EMOM 20: Pushups 8, Bodyweight Squats 12" }] };
  const r = ST.shortenDay(day, 15), m = r.items.find(it => it.kind === "metcon");
  assert.equal(m.rounds, 12); assert.equal(m.minutes, 12);
  assert.match(m.name, /^EMOM 12: /);
});

test("the program's own day plan: short only when asked, with pairs named and rests attached", () => {
  const p = build(), di = liftDays(p)[0];
  const full = PM.dayPlan(p, di, 1), short = PM.dayPlan(p, di, 1, { short: 20 });
  assert.equal(full.short, undefined);
  assert.ok(short.short && short.short.after <= 21);
  assert.ok(short.length < full.length);
  for (const x of short.filter(x => typeof x.superset === "string" && /^p\d+$/.test(x.superset))) assert.ok(x.pairWith?.length, `${x.name} names its partner`);
  assert.deepEqual(PM.dayPlan(p, di, 1).map(x => x.name), full.map(x => x.name), "the full day is unchanged after a short one");
});

test("sweep: random programs never lose the first main lift and stay within a minute or two", () => {
  SW.seed(19);
  let n = 0, over = 0;
  for (let k = 0; k < 150; k++) {
    const a = SW.randomAnswers(), p = PG.generateProgram(a);
    for (let di = 0; di < p.days.length; di++) {
      const d = PG.dayForWeek(p, di, 1), first = d.items.find(it => it.kind === "lift" && it.essential);
      for (const m of ST.choicesFor(PG.minutesOf(d))) {
        const r = ST.shortenDay(d, m, { age: a.age }); n++;
        if (first) assert.ok(r.items.some(it => it.name === first.name), `${d.label} at ${m} keeps ${first.name}`);
        assert.ok(r.short.after <= m + 2, `${d.label} at ${m} runs ${r.short.after}`);
        if (r.short.after > m) over++;
      }
    }
  }
  assert.ok(n > 500);
  assert.ok(over / n < 0.02, `${over} of ${n} run a little over`);
});
