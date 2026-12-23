// workouts-day-groups.test.mjs — the Workouts page shows one "Day X" header per training day, with all of that day's sessions under it.
// Daniel (2026-12-16): "under workouts, i want all of a day's sessions to be combined under 'day x'. i don't want different headers for
// each session". Until 7.44.0 every session had its own page, its own header and its own day pill ("Day 1: Full Body…", "Day 1:
// Afternoon · Zone 2…"), and the extra sessions showed again in a second "Today's Extra Sessions" card.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as PM from "../program-model.mjs";
import * as PG from "../program-generator.mjs";
import * as RL from "../rolling.mjs";
import * as AF from "../auto-finish.mjs";
import * as L from "../local-game.mjs";

const src = f => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const player = answers => {
  const store = L.freshStore(), p = L.addPlayer(store, { name: "Daniel" }), t = L.training(store, p.id);
  PM.buildFromAnswers(t, { ...PG.defaultAnswers(), ...answers }, Date.now() - 2 * 864e5);
  return t;
};

test("two sessions a day, days on / off: one group per day, Day 1..4, the main session first", () => {
  const t = player({ scheduleMode: "rolling", daysOn: 4, daysOff: 1, sessionsPerDay: 2 });
  const g = RL.dayGroups(t);
  assert.ok(t.schedule.length > g.length, "the schedule has more sessions than days");
  assert.deepEqual(g.map(x => x.key), ["Day 1", "Day 2", "Day 3", "Day 4"]);
  for (const day of g) {
    assert.ok(RL.isMainEntry(t, day.w), `${day.key}: its page is led by the main session`);
    assert.equal(day.entries[0].w, day.w);
    for (const e of day.entries) assert.equal(t.schedule[e.idx], e.w, "idx is the place in t.schedule (Start uses it)");
    for (const e of day.entries.slice(1)) assert.ok(!RL.isMainEntry(t, e.w), "the rest are the day's extra sessions");
  }
  assert.equal(g.flatMap(x => x.entries).length, t.schedule.length, "every session is on exactly one day");
  assert.ok(g.some(x => x.entries.length > 1), "at least one day has two sessions");
});

test("weekly programs group by weekday; older saves with 'Monday · afternoon' join their day", () => {
  const t = player({ scheduleMode: "weekly", sessionsPerDay: 2, weekdays: ["Monday", "Tuesday", "Thursday", "Friday"] });
  assert.deepEqual(RL.dayGroups(t).map(x => x.key), ["Monday", "Tuesday", "Thursday", "Friday"]);
  const old = { schedule: [{ dayOfWeek: "Monday", workoutType: "Lower" }, { dayOfWeek: "Monday · afternoon", workoutType: "Zone 2" }, { dayOfWeek: "Wednesday", workoutType: "Upper" }] };
  assert.deepEqual(RL.dayGroups(old).map(x => x.entries.map(e => e.w.workoutType)), [["Lower", "Zone 2"], ["Upper"]]);
  const plain = { schedule: [{ workoutType: "A" }, { workoutType: "B" }] }; // hand-made workouts with no day: each stays its own page
  assert.equal(RL.dayGroups(plain).length, 2);
  assert.deepEqual(RL.dayGroups({}), []);
});

test("after a workout the page opens on the day that holds the next one", () => {
  const t = player({ scheduleMode: "rolling", daysOn: 4, daysOff: 1, sessionsPerDay: 2 });
  const g = RL.dayGroups(t), day1 = g[0].w;
  t.sessions.push({ id: "d1", date: new Date().toISOString(), programName: day1.workoutType, dayIndex: day1.dayIndex, rollDay: 1, completed: true, exercises: [] });
  const next = AF.nextWorkout(t, t.sessions[0]);
  assert.ok(next, "there is a next workout");
  assert.equal(RL.groupIndexOf(g, next.index), g.findIndex(x => x.entries.some(e => e.idx === next.index)));
  assert.equal(RL.groupIndexOf(g, 999), -1);
});

test("the Workouts page is wired to days: one header, one pill per day, every session's Start inside the day card", () => {
  const v = src("views-train.mjs");
  assert.match(v, /function schedulePages\(t\) \{\s*return RL\.dayGroups\(t\);/, "pages are days");
  assert.doesNotMatch(v, /Today's Extra Sessions/, "no second card repeating the extra sessions");
  assert.match(v, /\$\{esc\(shortDay\)\}\$\{isDone \? ` \$\{I\("check", \{ cls: "ico-sm" \}\)\}` : mark === CAL\.STATUS\.partly \? ` \$\{I\("half", [^`]+\)\}` : ""\}<\/button>/, "a pill is the day alone (Day 3 ✓, or a half disc when partly done), not one per session");
  assert.match(v, /<b>\$\{esc\(dayTitle\(page, i\)\)\}<\/b>/, "the card header is the day");
  assert.match(v, /page\.entries\.map\(sessionBlock\)/, "each session is a block inside the day card");
  assert.match(v, /data-act="startPage" data-i="\$\{e\.idx\}"/, "Start starts that session's schedule entry");
  assert.match(v, /\n {2}browse\(el\) \{[^\n]*\n {4}const t = T\(\), r = RL\.stepDay\(\{ cycle: ui\.browseCycle \|\| 0, idx: ui\.browseIdx \|\| 0 \}, Number\(el\.dataset\.d\), schedulePages\(t\)\.length/, "◀ ▶ step through days (and on into the next microcycle, 7.47.0)");
  assert.match(v, /\n {2}jumpPage\(el\) \{ ui\.browseIdx = Math\.max\(0, Math\.min\(schedulePages\(T\(\)\)\.length - 1/);
  assert.match(v, /RL\.groupIndexOf\(schedulePages\(t\), next\.index\)/, "after finishing, the next workout's day opens");
});
