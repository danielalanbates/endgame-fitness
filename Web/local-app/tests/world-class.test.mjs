// world-class.test.mjs — 8.0.0: one streak number, honest starting loads, no made-up body numbers, readable colours.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as L from "../local-game.mjs";
import * as PM from "../program-model.mjs";
import * as GL from "../goals.mjs";

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const app = read("app.mjs"), css = read("style.css"), goalsView = read("views-goals.mjs"), coach = read("views-coach.mjs");
const DAY = 864e5, NOW = new Date(2026, 11, 21, 12);
const daysAgo = n => new Date(NOW.getTime() - n * DAY);
const key = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function player(streak, sessions = []) {
  const store = { players: [], games: {}, training: {}, household: { feed: [] } }, id = L.addPlayer(store, { name: "Ada" }).id;
  Object.assign(L.game(store, id).streak, streak);
  L.training(store, id).sessions = sessions;
  return [store, id];
}

test("a streak that ended last week reads 0, not the number it had", () => {
  const [store, id] = player({ current: 9, longest: 9, freezes: 0, lastDate: key(daysAgo(8)) });
  assert.equal(L.streakNow(store, id, NOW).days, 0);
});
test("a banked freeze still covers a missed day, and today's training is not needed yet", () => {
  const [store, id] = player({ current: 9, longest: 9, freezes: 1, lastDate: key(daysAgo(2)) });
  assert.equal(L.streakNow(store, id, NOW).days, 9);
  const [s2, id2] = player({ current: 4, longest: 4, freezes: 0, lastDate: key(daysAgo(1)) });
  assert.equal(L.streakNow(s2, id2, NOW).days, 4);
});
test("imported history with no game streak still counts its days", () => {
  const [store, id] = player({ current: 0, longest: 0, freezes: 0, lastDate: null }, [1, 2, 3].map(n => ({ id: `s${n}`, date: daysAgo(n).toISOString(), exercises: [] })));
  assert.equal(L.streakNow(store, id, NOW).days, 3);
});
test("no page prints the stored streak, which never runs down on its own", () => {
  for (const f of ["app.mjs", "views-game.mjs", "views-train.mjs", "views-social.mjs", "views-community.mjs"]) {
    let src = ""; try { src = read(f); } catch { continue; }
    assert.ok(!/streak\.current\}/.test(src), `${f} shows streak.current`);
  }
});

const answers = { sex: "male", age: 30, trainingYears: 3 };
test("a first-session load follows the body weight setup saved", () => {
  const at = weight => PM.estimateLoad("Barbell Bench Press", { weight }, answers, 8, 2, "lb");
  assert.ok(at(110) < at(180) && at(180) < at(260), `${at(110)} / ${at(180)} / ${at(260)}`);
});
test("the lifts someone gave us shape the ones they did not", () => {
  const blank = { weight: 180 }, strong = { weight: 180, squat5RM: 405, benchPress5RM: 275 }, light = { weight: 180, squat5RM: 95, benchPress5RM: 65 };
  const pull = p => PM.fiveRMFor("deadlift", p, answers);
  assert.ok(pull(light) < pull(blank) && pull(blank) < pull(strong), `${pull(light)} / ${pull(blank)} / ${pull(strong)}`);
  assert.ok(pull(strong) < 405 * 1.55 / 1.3, "a tenth lighter than reading the squat straight across");
  assert.equal(PM.fiveRMFor("deadlift", { ...strong, deadlift5RM: 315 }, answers), 315, "their own number always wins");
});

test("setup never fills in a body weight or a height", () => {
  const start = /const ob = \(\) => \(ui\.onboarding \|\|= \{([^\n]*)/.exec(app)[1];
  for (const k of ["weight", "ft", "inch", "cm"]) assert.match(start, new RegExp(`\\b${k}: ""`), k);
  assert.match(app, /case "about": .*obHeight\(o\) > 0/, "height is asked, not assumed");
  assert.match(app, /assumed\.push\("weight"\)/, "a skipped setup remembers what it made up");
});
test("real answers replace the guesses of a skipped setup", () => {
  const out = GL.applyGoalSetup({ profile: { age: 30, weight: 170, height: 67, assumed: ["age", "weight", "height"] }, answers: {} }, { weightLb: 182 });
  assert.deepEqual(out.profile.assumed, ["age", "height"]);
  assert.equal(GL.applyGoalSetup({ profile: out.profile, answers: {} }, { age: 41, heightIn: 70 }).profile.assumed, undefined);
});
test("public pages never name the owner or print undefined", () => {
  assert.ok(!/ask Daniel/i.test(coach));
  assert.ok(!goalsView.includes("pos.weeks"), "mesoPosition has total, not weeks");
});

// ---- colour: every meaning-carrying text colour reads on every surface it sits on, in both looks
const block = sel => { const i = css.indexOf(sel); return css.slice(i, css.indexOf("\n}", i)); };
const tokens = src => Object.fromEntries([...src.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\b/gi)].map(m => [m[1], m[2]]));
const dark = tokens(block(':root, :root[data-theme="dark"]')), light = { ...dark, ...tokens(block(':root[data-theme="light"] {')) };
const lum = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => (c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4)).reduce((n, c, i) => n + c * [.2126, .7152, .0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
test("the four job colours are readable in dark and light", () => {
  for (const [name, t] of [["dark", dark], ["light", light]]) {
    for (const fg of ["muted", "accent-text", "scale-text", "gold-text", "ice-text", "red"]) for (const bg of ["bg", "panel", "panel-2"])
      assert.ok(ratio(t[fg], t[bg]) >= 4.5, `${name}: ${fg} on ${bg} is ${ratio(t[fg], t[bg]).toFixed(2)}`);
    for (const c of ["accent", "scale", "gold", "ice"]) assert.ok(ratio(t[`on-${c}`], t[c]) >= (c === "accent" || c === "gold" ? 4.5 : 3), `${name}: text on ${c} is ${ratio(t[`on-${c}`], t[c]).toFixed(2)}`);
  }
});
