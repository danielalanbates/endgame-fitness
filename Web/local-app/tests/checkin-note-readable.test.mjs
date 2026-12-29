// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// What the quick check-in before a workout says has to be readable: the pop-up stays long enough for its words, a tap
// puts it away, the same words stay at the top of the workout, and the workout opens at its top (a player reported
// the note gone before it could be read, and the workout opening scrolled halfway down).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");

const scrolls = [];
const classes = new Set();
const notice = {
  textContent: "", dataset: {},
  classList: { add: (...c) => c.forEach(x => classes.add(x)), remove: (...c) => c.forEach(x => classes.delete(x)), toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)), contains: c => classes.has(c) },
  insertAdjacentHTML() {}, replaceChildren() {},
};
const content = { scrollTo: (x, y) => scrolls.push(["content", x, y]) };
globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {};
globalThis.location = { hostname: "localhost", pathname: "/", hash: "" };
globalThis.window = { scrollTo: (x, y) => scrolls.push(["window", x, y]), addEventListener() {}, removeEventListener() {} };
globalThis.document = { querySelector: () => null, querySelectorAll: () => [], getElementById: id => (id === "notice" ? notice : id === "content" ? content : null), addEventListener() {}, documentElement: { dataset: {}, style: {} }, activeElement: null, hidden: false,
  createElement: () => ({ style: {}, dataset: {}, click() {}, classList: { add() {}, remove() {} }, append() {}, setAttribute() {} }), body: { append() {}, classList: { add() {}, remove() {}, toggle() {} } } };
const core = await import("../core.mjs"), L = await import("../local-game.mjs");
const PM = await import("../program-model.mjs"), PG = await import("../program-generator.mjs");
const VT = await import("../views-train.mjs"), CKV = await import("../views-checkin.mjs");
const { store, T, G, ui, actions } = core;
const el = dataset => ({ dataset });
const atTop = () => scrolls.some(s => s[0] === "content" && s[2] === 0) && scrolls.some(s => s[0] === "window" && s[2] === 0);

function player() {
  const p = L.addPlayer(store, { name: `Reader ${store.players.length + 1}` });
  store.currentPlayerId = p?.id || p;
  const t = T(); G().onboarded = true;
  t.profile = { sex: "male", age: 35, weight: 190 };
  PM.buildFromAnswers(t, PG.normalizeAnswers({ ...PG.defaultAnswers(), priorities: ["muscle"], equipment: "Full Gym", daysPerWeek: 4, trainingYears: 3, age: 35, sex: "male" }), Date.now());
  return t;
}
const start = t => { VT.startScheduled({ ...t.schedule[0], dayIndex: t.schedule[0].dayIndex ?? 0 }); return t.active; };

test("a message stays up long enough to read: five seconds at least, longer for more words, never past fourteen", () => {
  assert.equal(core.noticeMs("Saved."), 5000);
  assert.equal(core.noticeMs("Marked Beach week: the deload week moved to cover it."), 5000 + 2 * 330);
  const long = "Readiness 41/100: you're running low. Loads are trimmed 10%. Keep it smooth, stop sets early, or swap in a Recovery Session. Go easy on the sore knee and ankle; skip anything that hurts.";
  assert.ok(core.noticeMs(long) >= 11000, `a 33-word note gets ${core.noticeMs(long)} ms`);
  assert.equal(core.noticeMs(`${long} ${long} ${long}`), 14000);
  assert.equal(core.noticeMs(""), 5000);
});

test("the pop-up is still there after five seconds when it is long, goes at its time, and a tap puts it away", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const long = "Readiness 41/100: you're running low. Loads are trimmed 10%. Keep it smooth, stop sets early, or swap in a Recovery Session.";
  core.note(long);
  assert.ok(classes.has("show") && notice.textContent === long);
  assert.equal(notice.dataset.act, "noticeClose", "the message itself is the button that closes it");
  t.mock.timers.tick(5200);
  assert.ok(classes.has("show"), "a long note outlives the old five seconds");
  t.mock.timers.tick(core.noticeMs(long));
  assert.ok(!classes.has("show") && notice.textContent === "", "and goes when its time is up");
  core.note(long);
  actions.noticeClose();
  assert.ok(!classes.has("show") && notice.textContent === "" && !notice.dataset.act, "a tap closes it at once");
  t.mock.timers.tick(20000);
  assert.ok(!classes.has("show"), "and its timer does nothing later");
  core.noteUndo("Set deleted.", () => {});
  assert.equal(notice.dataset.act, undefined, "a tap on an Undo message does not throw the undo away");
  assert.equal(core.runUndo(), true);
});

test("what the check-in said stays at the top of the workout, and can be put away", () => {
  const t = player(), a0 = start(t);
  assert.equal(ui.sheet?.name, "preCheck", "the questions come up before the first workout of the day");
  actions.ckPick(el({ k: "energy", v: "2" })); actions.ckPick(el({ k: "sleep", v: "<5" })); actions.ckPick(el({ k: "stress", v: "high" }));
  actions.ckPreSave();
  const a = T().active;
  assert.equal(a.id, a0.id);
  assert.ok(a.preNote && a.preNote.length > 20, `the note is kept: ${a.preNote}`);
  const html = CKV.activeNote(a);
  assert.ok(html.includes(core.esc(a.dayNote || a.preNote)), "the same words are on the page");
  assert.match(html, /class="checkin-note" role="note"/);
  assert.match(html, /data-act="bannerDismiss" data-k="dayNote"/, "with a way to put it away");
  const k = /data-k="dayNote" data-v="([^"]+)"/.exec(html);
  actions.bannerDismiss(el({ k: "dayNote", v: k[1] }));
  assert.equal(CKV.activeNote(T().active), "", "dismissed: the line is gone");
  assert.ok(T().active.pre, "and the workout keeps its adjustment");
});

test("a good day keeps its note too: nothing trimmed, the readiness line still stays on the page", () => {
  const t = player(); t.dayCheckin = null;
  start(t);
  actions.ckPick(el({ k: "energy", v: "5" })); actions.ckPick(el({ k: "sleep", v: "7-8" })); actions.ckSore(el({ v: "none" })); actions.ckPick(el({ k: "stress", v: "low" }));
  actions.ckPreSave();
  const a = T().active;
  assert.match(a.preNote || "", /Readiness \d+\/100/);
  assert.match(CKV.activeNote(a), /Readiness \d+\/100/);
});

test("a workout opens at its top: when it starts, and again when the questions close", () => {
  const t = player(); t.dayCheckin = null;
  scrolls.length = 0;
  start(t);
  assert.ok(atTop(), "started: the page behind the questions is at its top");
  scrolls.length = 0;
  actions.ckPreSave();
  assert.ok(atTop(), "Start pressed: still at the top, where the note is");
  const t2 = player(); t2.dayCheckin = null;
  start(t2); scrolls.length = 0;
  actions.ckPreSkip();
  assert.ok(atTop(), "skipped: at the top as well");
  const t3 = player(); t3.settings.checkins = false;
  scrolls.length = 0; start(t3);
  assert.ok(atTop(), "with the questions switched off the workout still opens at its top");
});

test("the page behind an open sheet cannot be scrolled by a swipe that runs off the end of the sheet", () => {
  const css = read("style.css");
  assert.match(css, /html:has\(\.sheet-wrap\), html:has\(\.alert-wrap\) \{ overflow: hidden; \}/);
  assert.match(css, /\.sheet-wrap, \.alert-wrap, \.sheet, \.alert \{ overscroll-behavior: contain; \}/);
  assert.match(css, /#notice\.show \{ pointer-events: auto; cursor: pointer; \}/);
});
