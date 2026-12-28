// checkins.test.mjs — quick check-ins before and after a workout.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as CK from "../checkins.mjs";
import { checkinsOn, askAbout } from "../views-checkin.mjs";
import * as AS from "../account-sync.mjs";
import * as L from "../local-game.mjs";

const NOW = 1_800_000_000_000, DAY = 864e5;
const ses = (daysAgo, checkin) => ({ id: "s" + daysAgo, date: new Date(NOW - daysAgo * DAY).toISOString(), programName: "W", exercises: [], checkin });

test("answers are whitelisted: junk is dropped, nothing answered means nothing saved", () => {
  assert.equal(CK.normalizePre({}), null);
  assert.equal(CK.normalizePre({ energy: 9, sleep: "lots", sore: "x" }), null);
  assert.deepEqual(CK.normalizePre({ energy: 4, sleep: "7-8", sore: "joints", areas: ["Knee", "Elbow", "Toe", "Knee"], stress: "low", evil: 1 }), { energy: 4, sleep: "7-8", sore: "joints", areas: ["Knee", "Elbow"], stress: "low" });
  assert.deepEqual(CK.normalizePre({ energy: 3, sore: "muscles", areas: ["Hamstrings", "Knee"] }), { energy: 3, sore: "muscles", areas: ["Hamstrings"] }, "muscle names count for sore muscles; joint names do not");
  assert.deepEqual(CK.normalizePre({ energy: 3, sore: "muscles", areas: ["Knee"] }), { energy: 3, sore: "muscles" }, "joint names alone save nothing for sore muscles");
  assert.deepEqual(CK.normalizePost({ effort: "hard", pain: "none", areas: ["Knee"], next: "same", note: "  ok  " + "x".repeat(300) }).note.length, 200);
  assert.deepEqual(CK.normalizePost({ pain: "none", areas: ["Knee"] }), { pain: "none" }, "no areas without pain");
  assert.equal(CK.normalizeCheckin({ pre: null, post: {} }), undefined);
  assert.deepEqual(CK.normalizeCheckin({ post: { effort: "easy" } }), { post: { effort: "easy" } });
});

test("readiness: from what was answered, energy counts most, and the advice never skips the workout", () => {
  assert.equal(CK.readiness(null), null);
  assert.equal(CK.readiness({ energy: 5, sleep: "7-8", sore: "none", stress: "low" }), 100);
  assert.equal(CK.readiness({ energy: 1, sleep: "lt5", sore: "joints", stress: "high" }) < 20, true);
  assert.equal(CK.readiness({ energy: 5 }), 100, "only one answer: scored on that alone");
  assert.equal(CK.adviceFor({ energy: 5, sleep: "7-8" }).factor, 1);
  const ok = CK.adviceFor({ energy: 3, sleep: "5-6", sore: "muscles", stress: "medium" });
  assert.equal(ok.level, "ok"); assert.equal(ok.factor, 0.95); assert.equal(ok.rirAdd, 1);
  const low = CK.adviceFor({ energy: 1, sleep: "lt5", sore: "joints", areas: ["Knee"], stress: "high" });
  assert.equal(low.level, "low"); assert.equal(low.factor, 0.9); assert.match(low.text, /sore knee/); assert.match(low.text, /Recovery Session/);
});

test("notes from recent check-ins: pain, repeated sore area, hard streak, easy streak, run-down streak", () => {
  assert.deepEqual(CK.flags([]), []);
  const sharp = CK.flags([ses(1, { post: { pain: "sharp", areas: ["Knee"] } }), ses(3, { post: { effort: "right" } })]);
  assert.equal(sharp[0].id, "sharp"); assert.match(sharp[0].text, /clinician/);
  const area = CK.flags([1, 2, 3, 4].map(d => ses(d, { pre: { sore: "joints", areas: ["Shoulder"] } })));
  assert.ok(area.some(f => f.id === "area" && /shoulder/.test(f.text)));
  assert.ok(CK.flags([1, 2, 3].map(d => ses(d, { post: { effort: d === 2 ? "brutal" : "hard" } }))).some(f => f.id === "hard"));
  const easy = CK.flags([1, 2, 3].map(d => ses(d, { post: { effort: "easy" } })));
  assert.ok(easy.some(f => f.id === "easy" && f.tone === "info"));
  assert.ok(!CK.flags([1, 2].map(d => ses(d, { post: { effort: "easy" } }))).some(f => f.id === "easy"), "needs 3 in a row");
  assert.ok(CK.flags([1, 2, 3].map(d => ses(d, { pre: { energy: 1, sleep: "lt5" } }))).some(f => f.id === "tired"));
});

test("progress summary averages the last 4 weeks only", () => {
  const list = [ses(1, { pre: { energy: 5 }, post: { effort: "hard", energy: 3, next: "harder" } }), ses(2, { pre: { energy: 3 }, post: { effort: "right", pain: "mild", areas: ["Knee"] } }), ses(40, { pre: { energy: 1 } })];
  const s = CK.summarize(list, { now: NOW });
  assert.equal(s.n, 2); assert.equal(s.readiness, 75); assert.equal(s.effortLabel, "Hard"); assert.equal(s.energyAfter, 3);
  assert.deepEqual(s.areas, [{ area: "Knee", n: 1 }]);
  assert.equal(CK.summarize([], { now: NOW }).n, 0);
});

test("describe: plain lines for the summary and the workout detail", () => {
  const lines = CK.describe({ pre: { energy: 2, sleep: "5-6", sore: "joints", areas: ["Knee"], stress: "high" }, post: { effort: "hard", pain: "mild", areas: ["Knee"], energy: 3, note: "knee twinged" } });
  assert.match(lines[0], /^Before: energy low, slept 5 to 6 h, joints sore \(knee\), high stress\. Readiness \d+\/100\.$/);
  assert.match(lines[1], /^After: felt hard, mild ache \(knee\), energy after: ok\. “knee twinged”$/);
  assert.deepEqual(CK.describe(undefined), []);
});

test("check-ins survive the cloud save: exported with the session, read back, junk dropped", () => {
  const store = L.makeStore ? L.makeStore() : null;
  const checkin = { pre: { energy: 4, sleep: "7-8" }, post: { effort: "right", next: "same" } };
  // the same mapping the cloud save uses
  const exported = { sessionsMeta: { s1: { clientRev: 2, updatedAt: new Date(NOW).toISOString(), programName: "Push", duration: 3000, checkin: { ...checkin, pre: { ...checkin.pre, hax: 1 } } } } };
  const cloud = { port: exported, sessions: [{ id: "s1", name: "Push", started: NOW, finished: NOW + 3e6, exercises: [{ id: "web:bench", sets: [{ reps: 5, weight: 100, done: true }] }] }] };
  const [back] = AS.mapLegacySessions(cloud);
  assert.deepEqual(back.checkin, { pre: checkin.pre, post: { effort: "right" } }, "the retired next-time answer is dropped on read: progression is the backend's call now");
  void store;
});

// ---------- Asked once a day (7.41.0) ----------
// Daniel: "it's asking me how i slept for my 2nd session of the day. past the first session, the answers should just be saved
// and it should not ask questions again before the session".
const at = (y, m, d, h, min = 0) => new Date(y, m - 1, d, h, min).getTime(); // local time, like the phone

test("once a day: no check-in yet today means ask; answers from earlier today are reused, without the first workout's trim", () => {
  const morning = at(2026, 12, 16, 6, 30), evening = at(2026, 12, 16, 18);
  assert.equal(CK.dayCheckin({}, { now: morning }), null, "nothing saved: ask");
  const t = { dayCheckin: CK.rememberDay({ energy: 2, sleep: "5-6", stress: "high", trim: 0.9 }, { now: morning }) };
  assert.equal(t.dayCheckin.day, "2026-12-16");
  assert.equal(t.dayCheckin.pre.trim, undefined, "the trim belongs to the workout, not the day");
  assert.deepEqual(CK.dayCheckin(t, { now: evening }), { pre: { energy: 2, sleep: "5-6", stress: "high" } }, "second session: reuse, don't ask");
  assert.equal(CK.dayCheckin(t, { now: at(2026, 12, 17, 0, 5) }), null, "just past midnight it's a new day: ask again");
});

test("once a day: skipping the questions counts as today's check-in, so later sessions don't ask either", () => {
  const t = { dayCheckin: CK.rememberDay(null, { now: at(2026, 12, 16, 7) }) };
  assert.deepEqual(t.dayCheckin, { day: "2026-12-16", skipped: true });
  assert.deepEqual(CK.rememberDay({ energy: 9 }, { now: at(2026, 12, 16, 7) }), { day: "2026-12-16", skipped: true }, "nothing valid answered counts as skipped");
  assert.equal(CK.dayCheckin(t, { now: at(2026, 12, 17, 7) }), null, "tomorrow asks again");
});

// Daniel: "I pressed skip and now it's not popping up when I go to start my workout. if the user had not done any
// exercises of a workout the questionnaire should come up again" (8.12.0).
test("skip re-asks until exercises are done: no exercises logged means the sheet comes up again", () => {
  const skipped = { day: "2026-12-16", skipped: true }, now = at(2026, 12, 16, 19);
  const doneSet = { exercises: [{ name: "Back Squats", sets: [{ reps: 5, weight: 225, completed: true }] }] };
  const openSet = { exercises: [{ name: "Back Squats", sets: [{ reps: 5, weight: 225, completed: false }] }] };
  assert.equal(CK.dayCheckin({ dayCheckin: skipped }, { now }), null, "skipped, nothing done: ask again at the next workout");
  assert.equal(CK.dayCheckin({ dayCheckin: skipped, sessions: [] }, { now }), null);
  assert.equal(CK.dayCheckin({ dayCheckin: skipped, active: openSet }, { now }), null, "workout open but no set finished: still ask");
  assert.equal(CK.dayCheckin({ dayCheckin: skipped, sessions: [{ id: "a", date: new Date(at(2026, 12, 16, 8)).toISOString(), ...openSet }] }, { now }), null, "a session today with nothing completed doesn't settle the skip");
  assert.deepEqual(CK.dayCheckin({ dayCheckin: skipped, active: doneSet }, { now }), { skipped: true }, "a set done in the open workout: skip sticks, don't ask again today");
  assert.deepEqual(CK.dayCheckin({ dayCheckin: skipped, sessions: [{ id: "a", date: new Date(at(2026, 12, 16, 8)).toISOString(), ...doneSet }] }, { now }), { skipped: true }, "exercises done earlier today: skip sticks");
  assert.equal(CK.dayCheckin({ dayCheckin: skipped, sessions: [{ id: "y", date: new Date(at(2026, 12, 15, 20)).toISOString(), ...doneSet }] }, { now }), null, "yesterday's training doesn't settle today's skip");
  // Answered still wins and is reused, exercises or not; answers synced from another device beat a local skip.
  const answered = { dayCheckin: CK.rememberDay({ energy: 3 }, { now: at(2026, 12, 16, 7) }) };
  assert.deepEqual(CK.dayCheckin(answered, { now }), { pre: { energy: 3 } }, "answered: reused as before");
  assert.deepEqual(CK.dayCheckin({ dayCheckin: skipped, sessions: [{ id: "a", date: new Date(at(2026, 12, 16, 8)).toISOString(), checkin: { pre: { energy: 4 } } }] }, { now }), { pre: { energy: 4 } }, "answers from another device beat the skip");
  assert.equal(CK.exercisesDoneToday({ active: doneSet }, { now }), true);
  assert.equal(CK.exercisesDoneToday({}, { now }), false);
});

test("opt-out and light sessions still never ask", () => {
  assert.equal(checkinsOn({ settings: { checkins: false } }), false, "Settings opt-out: never asked");
  assert.equal(checkinsOn({ settings: {} }), true);
  assert.equal(checkinsOn({}), true);
  assert.equal(askAbout({ workoutType: "Recovery Session" }), false, "light sessions are not asked about");
  assert.equal(askAbout({ workoutType: "Steps Walk" }), false);
  assert.equal(askAbout({ workoutType: "Strength", dayIndex: 0 }), true);
});

test("once a day: a workout finished earlier today with answers (another device, or before 7.41.0) also counts", () => {
  const first = { id: "a", date: new Date(at(2026, 12, 16, 6)).toISOString(), checkin: { pre: { energy: 4, sleep: "7-8", trim: 0.95 }, post: { effort: "hard" } } };
  const second = { id: "b", date: new Date(at(2026, 12, 16, 12)).toISOString(), checkin: { pre: { energy: 1 } } };
  const yesterday = { id: "y", date: new Date(at(2026, 12, 15, 20)).toISOString(), checkin: { pre: { energy: 5 } } };
  const now = at(2026, 12, 16, 18);
  assert.deepEqual(CK.dayCheckin({ sessions: [second, yesterday, first] }, { now }), { pre: { energy: 4, sleep: "7-8" } }, "the day's first answers win");
  assert.equal(CK.dayCheckin({ sessions: [yesterday] }, { now }), null, "yesterday's answers don't carry over");
  assert.equal(CK.dayCheckin({ sessions: [{ id: "p", date: new Date(at(2026, 12, 16, 6)).toISOString(), checkin: { post: { effort: "easy" } } }] }, { now }), null, "only 'before' answers count");
  // A stale day on the player falls back to today's sessions; today's saved answers win over a session's.
  assert.deepEqual(CK.dayCheckin({ dayCheckin: { day: "2026-12-15", pre: { energy: 5 } }, sessions: [first] }, { now }), { pre: { energy: 4, sleep: "7-8" } });
  assert.deepEqual(CK.dayCheckin({ dayCheckin: { day: "2026-12-16", pre: { energy: 3 } }, sessions: [first] }, { now }), { pre: { energy: 3 } });
  assert.equal(CK.dayCheckin({ dayCheckin: { day: "2026-12-16", pre: { energy: "junk" } } }, { now }), null, "junk is not an answer");
});

// ---------- Conditions: headache, migraine, dizzy, sleepy, sick… (7.65.0) ----------
// Daniel: "select headache migraine dizzy sleepy sick and a variety of sick conditions, to alter that days
// programming intelligently". Mild trims further, moderate makes the day light work only, severe recommends rest.

test("conditions are whitelisted: junk dropped, deduped, catalog order, and they count as an answer on their own", () => {
  assert.deepEqual(CK.normalizePre({ conditions: ["sick", "headache", "sick", "plague", 7] }), { conditions: ["headache", "sick"] });
  assert.deepEqual(CK.normalizePre({ energy: 4, conditions: [] }), { energy: 4 }, "none picked, nothing saved");
  assert.equal(CK.normalizePre({ conditions: ["plague"] }), null, "only junk means nothing answered");
  assert.deepEqual(CK.normalizeCheckin({ pre: { conditions: ["fever"] } }), { pre: { conditions: ["fever"] } });
  const t = { dayCheckin: CK.rememberDay({ conditions: ["migraine"] }, { now: at(2026, 12, 16, 7) }) };
  assert.deepEqual(t.dayCheckin, { day: "2026-12-16", pre: { conditions: ["migraine"] } }, "conditions alone are not a skip");
});

test("tiers: every condition maps, and the highest selected tier wins", () => {
  const tierOf = c => CK.conditionTier({ conditions: [c] });
  for (const c of ["headache", "sleepy", "congested", "sore-throat", "allergies"]) assert.equal(tierOf(c), "mild", c);
  for (const c of ["migraine", "sick", "nausea"]) assert.equal(tierOf(c), "moderate", c);
  for (const c of ["dizzy", "fever"]) assert.equal(tierOf(c), "severe", c);
  assert.equal(CK.conditionTier({ conditions: ["sleepy", "allergies"] }), "mild");
  assert.equal(CK.conditionTier({ conditions: ["sleepy", "sick"] }), "moderate");
  assert.equal(CK.conditionTier({ conditions: ["headache", "migraine", "fever"] }), "severe");
  assert.equal(CK.conditionTier({ conditions: [] }), null);
  assert.equal(CK.conditionTier({ energy: 3 }), null);
  assert.equal(CK.conditionTier(null), null);
});

test("no conditions: the advice is exactly what it was before conditions existed", () => {
  assert.equal(CK.adviceFor({}), null);
  assert.deepEqual(CK.adviceFor({ energy: 5, sleep: "7-8" }), { score: 100, level: "good", factor: 1, rirAdd: 0, text: "Readiness 100/100: you're good to go. Train as planned." });
  const ok = CK.adviceFor({ energy: 3, sleep: "5-6", sore: "muscles", stress: "medium", conditions: [] });
  assert.deepEqual(Object.keys(ok).sort(), ["factor", "level", "rirAdd", "score", "text"], "no new keys without conditions");
  assert.equal(ok.factor, 0.95); assert.equal(ok.rirAdd, 1);
  for (const kind of ["lift", "power", "metcon", "intervals", "cardio", "warmup", "walk", "mobility"])
    assert.equal(CK.exerciseVerdict({ kind, name: "Handstand Push-Up", mechanic: "compound" }, ok), "keep", kind);
  assert.equal(CK.exerciseVerdict({ kind: "lift", name: "Squat" }, null), "keep");
});

test("mild: trims further than readiness alone, caps intensity, extra conditions stack within reason", () => {
  const one = CK.adviceFor({ energy: 5, sleep: "7-8", conditions: ["sleepy"] });
  assert.equal(one.mode, "trim"); assert.equal(one.tier, "mild");
  assert.equal(one.factor, 0.9, "even on a good-readiness day");
  assert.equal(one.rirAdd, 2); assert.equal(one.rirFloor, 3);
  assert.match(one.text, /Sleepy today: loads are trimmed 10%/);
  assert.match(one.text, /at least 3 reps in reserve/);
  const two = CK.adviceFor({ conditions: ["sleepy", "congested"] });
  assert.ok(Math.abs(two.factor - 0.875) < 1e-9, "a second mild condition trims a little more");
  const all = CK.adviceFor({ conditions: ["headache", "sleepy", "congested", "sore-throat", "allergies"] });
  assert.equal(all.factor, 0.8, "stacking stops at 20%");
  const low = CK.adviceFor({ energy: 1, sleep: "lt5", sore: "joints", stress: "high", conditions: ["sleepy"] });
  assert.equal(low.factor, 0.9, "never looser than the readiness trim");
  assert.equal(low.rirAdd, 2, "more in reserve than readiness alone");
  assert.equal(CK.adviceFor({ conditions: ["sleepy"] }).score, null, "conditions alone still give advice");
});

test("moderate: the day becomes light work — no heavy compounds or max efforts, zone 2 and mobility stay", () => {
  const adv = CK.adviceFor({ energy: 4, conditions: ["sick"] });
  assert.equal(adv.mode, "light"); assert.equal(adv.factor, 0.6); assert.equal(adv.rirFloor, 4);
  assert.match(adv.text, /Sick today: today is light work only/);
  assert.match(adv.text, /not medical advice/);
  const v = e => CK.exerciseVerdict(e, adv);
  assert.equal(v({ kind: "lift", name: "Back Squat", mechanic: "compound" }), "skip", "heavy compound out");
  assert.equal(v({ kind: "lift", name: "Cable Lateral Raise", mechanic: "isolation" }), "keep", "easy technique stays, trimmed");
  assert.equal(v({ kind: "lift", name: "Mystery Move", mechanic: null }), "keep", "unknown mechanic is eased, not dropped");
  for (const kind of ["power", "metcon", "intervals"]) assert.equal(v({ kind, name: "Hard Thing" }), "skip", kind);
  for (const kind of ["cardio", "walk", "mobility", "balance", "stability"]) assert.equal(v({ kind, name: "Easy Thing" }), "keep", kind);
  assert.equal(v({ kind: "warmup", name: "Warm-up: Easy Cardio (Bike)" }), "keep");
  assert.equal(v({ kind: "warmup", name: "Warm-up: Ramp-up Sets for Back Squat (2-3 lighter sets)" }), "skip", "no ramp-up for a lift that is out");
});

test("headache or migraine: nothing head-below-heart, at any tier", () => {
  const mild = CK.adviceFor({ conditions: ["headache"] });
  assert.equal(mild.headBelowHeart, true);
  assert.match(mild.text, /head below your heart is skipped/);
  assert.equal(CK.exerciseVerdict({ kind: "lift", name: "Pike Push-Up", mechanic: "compound" }, mild), "skip");
  assert.equal(CK.exerciseVerdict({ kind: "lift", name: "Downward Dog", mechanic: "isolation" }, mild), "skip");
  assert.equal(CK.exerciseVerdict({ kind: "lift", name: "Goblet Squat", mechanic: "compound" }, mild), "keep", "the rest of a mild day stays, trimmed");
  const mig = CK.adviceFor({ conditions: ["migraine"] });
  assert.equal(mig.mode, "light"); assert.equal(mig.headBelowHeart, true);
  assert.match(mig.text, /head below your heart/);
  assert.equal(CK.exerciseVerdict({ kind: "mobility", name: "Toe Touch Stretch" }, mig), "skip");
  const sick = CK.adviceFor({ conditions: ["sick"] });
  assert.equal(sick.headBelowHeart, false);
  assert.equal(CK.exerciseVerdict({ kind: "lift", name: "Pike Push-Up", mechanic: "isolation" }, sick), "keep", "no head rule without headache or migraine");
});

test("severe: rest is the recommendation, and only very light movement stays in", () => {
  for (const c of ["fever", "dizzy"]) {
    const adv = CK.adviceFor({ energy: 5, sleep: "7-8", conditions: [c] });
    assert.equal(adv.mode, "rest", c); assert.equal(adv.tier, "severe");
    assert.match(adv.text, /rest is the workout/);
    assert.match(adv.text, /not medical advice/);
    assert.match(adv.text, /clinician/);
    const v = e => CK.exerciseVerdict(e, adv);
    for (const kind of ["walk", "mobility", "balance", "stability"]) assert.equal(v({ kind, name: "Gentle" }), "keep", `${c} keeps ${kind}`);
    for (const kind of ["lift", "power", "metcon", "intervals", "cardio", "warmup"]) assert.equal(v({ kind, name: "Work", mechanic: "isolation" }), "skip", `${c} skips ${kind}`);
  }
  const both = CK.adviceFor({ conditions: ["sleepy", "fever"] });
  assert.equal(both.mode, "rest", "severe wins over mild");
  assert.match(both.text, /Sleepy and fever today/);
});

test("conditions reuse across the day's sessions and clear tomorrow", () => {
  const morning = at(2026, 12, 16, 6, 30), evening = at(2026, 12, 16, 18);
  const t = { dayCheckin: CK.rememberDay({ energy: 2, conditions: ["migraine", "sleepy"], trim: 0.6 }, { now: morning }) };
  assert.deepEqual(CK.dayCheckin(t, { now: evening }), { pre: { energy: 2, conditions: ["migraine", "sleepy"] } }, "second session: same conditions, no new questions");
  assert.equal(CK.dayCheckin(t, { now: at(2026, 12, 17, 7) }), null, "tomorrow asks again and the program is normal");
  const done = { sessions: [{ id: "a", date: new Date(morning).toISOString(), checkin: { pre: { conditions: ["sick"], trim: 0.6 } } }] };
  assert.deepEqual(CK.dayCheckin(done, { now: evening }), { pre: { conditions: ["sick"] } }, "a synced session carries the day's conditions too");
});

test("conditions show in the summary lines, the rough-day count, and survive the cloud save", () => {
  const lines = CK.describe({ pre: { energy: 2, conditions: ["headache", "sleepy"] } });
  assert.match(lines[0], /feeling headache, sleepy/);
  const list = [ses(1, { pre: { conditions: ["sick"] } }), ses(2, { pre: { energy: 4 } }), ses(40, { pre: { conditions: ["fever"] } })];
  assert.equal(CK.summarize(list, { now: NOW }).rough, 1, "last 4 weeks only");
  const exported = { sessionsMeta: { s1: { clientRev: 2, updatedAt: new Date(NOW).toISOString(), programName: "Push", duration: 3000, checkin: { pre: { conditions: ["migraine", "plague"] } } } } };
  const cloud = { port: exported, sessions: [{ id: "s1", name: "Push", started: NOW, finished: NOW + 3e6, exercises: [{ id: "web:bench", sets: [{ reps: 5, weight: 100, done: true }] }] }] };
  assert.deepEqual(AS.mapLegacySessions(cloud)[0].checkin, { pre: { conditions: ["migraine"] } });
});
