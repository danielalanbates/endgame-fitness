// recovery-and-pain-forms.test.mjs — what a player says about their body, through the real forms, and what the workout does with it.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Every workout test here goes through the same actions the buttons call: the check-in chips, the Log pain chips and
// Save, then reads the sets a player would see.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {};
globalThis.location = { hostname: "localhost", pathname: "/", hash: "" };
globalThis.document = { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, documentElement: { dataset: {}, style: {} }, activeElement: null, hidden: false,
  createElement: () => ({ style: {}, click() {}, classList: { add() {}, remove() {} }, append() {}, setAttribute() {} }), body: { append() {}, classList: { add() {}, remove() {}, toggle() {} } } };
const core = await import("../core.mjs"), L = await import("../local-game.mjs");
const PM = await import("../program-model.mjs"), PG = await import("../program-generator.mjs"), CK = await import("../checkins.mjs");
const PR = await import("../pain-rules.mjs"), PS = await import("../pain-skip.mjs"), SP = await import("../smart-planner.mjs");
const VT = await import("../views-train.mjs"); await import("../views-checkin.mjs");
const { store, T, G, ui, actions } = core;

const DAY = 864e5, NOW = Date.now();
const el = dataset => ({ dataset });
function player(answers = {}) {
  const p = L.addPlayer(store, { name: `Form tester ${store.players.length + 1}` });
  store.currentPlayerId = p?.id || p;
  const t = T(); G().onboarded = true;
  t.profile = { sex: "male", age: 35, weight: 190 };
  PM.buildFromAnswers(t, PG.normalizeAnswers({ ...PG.defaultAnswers(), priorities: ["muscle"], equipment: "Full Gym", daysPerWeek: 4, trainingYears: 3, age: 35, sex: "male", ...answers }), Date.now());
  return t;
}
/** Starts the first planned day that has a lift for every muscle in `muscles`. */
function startDayWith(t, muscles) {
  const i = t.customProgram.days.findIndex(d => muscles.every(m => d.items.some(x => x.kind === "lift" && SP.musclesOf(x.name).includes(m))));
  assert.ok(i >= 0, `the program has a day that trains ${muscles.join(" and ")}`);
  VT.startScheduled({ ...t.schedule.find(s => s.dayIndex === i) || t.schedule[0], dayIndex: i });
  return t.active;
}
const lifts = a => a.exercises.filter(e => e.kind === "lift" && !e.ramp);
const uses = (e, m) => SP.musclesOf(e.baseName || e.name).includes(m);
const snap = a => Object.fromEntries(lifts(a).map(e => [e.name, `${e.sets.length} sets at ${e.sets[0]?.weight} rir ${e.targetRir}${e.skipped ? " skipped" : ""}`]));
const hard = (daysAgo, name, pre = null) => ({ id: `h${daysAgo}-${name}`, date: new Date(NOW - daysAgo * DAY).toISOString(), programName: "Leg Day",
  exercises: [{ baseName: name, name, sets: [{ completed: true, reps: 8, weight: 100, rir: 1 }] }], ...(pre ? { checkin: { pre } } : {}) });

test("recovery time is learned from the player's own check-ins, never from training alone", () => {
  assert.deepEqual(CK.learnedRecovery([hard(4, "Leg Curls"), hard(2, "Leg Curls")], { now: NOW }), {}, "hard work two days apart with no soreness reported holds nothing back");
  const sore = [hard(4, "Leg Curls"), hard(2, "Back Squats", { sore: "muscles", areas: ["Hamstrings"] })];
  assert.deepEqual(CK.learnedRecovery(sore, { now: NOW }), { Hamstrings: 2 }, "sore two days after hard hamstring work: two days were not enough");
  assert.deepEqual(CK.learnedRecovery([hard(4, "Leg Curls"), hard(2, "Back Squats", { sore: "muscles" })], { now: NOW }), {}, "sore with no muscle named says nothing about any one muscle");
  assert.deepEqual(CK.learnedRecovery([hard(70, "Leg Curls"), hard(68, "Back Squats", { sore: "muscles", areas: ["Hamstrings"] })], { now: NOW }), {}, "a report older than eight weeks is forgotten");
  // Two later check-ins that found the hamstrings fine at two days bring it down to one day.
  const log = [hard(20, "Leg Curls"), hard(18, "Leg Curls", { sore: "muscles", areas: ["Hamstrings"] }), hard(16, "Leg Curls", { sore: "none" }), hard(14, "Leg Curls", { sore: "none" })];
  assert.deepEqual(CK.learnedRecovery(log, { now: NOW }), { Hamstrings: 1 });
  assert.deepEqual(CK.recoveringMuscles([...sore, hard(1, "Leg Curls")], { now: NOW }).map(x => x.muscle), ["Hamstrings"], "trained hard yesterday, known to need more than two days");
  assert.deepEqual(CK.recoveringMuscles(sore, { now: NOW + 4 * DAY }), [], "outside its recovery time nothing is held back");
});

test("a fresh day trains as planned even when the same muscles were trained hard two days ago", () => {
  const t = player(); t.sessions.push(hard(2, "Back Squats"), hard(2, "Barbell Bench Press"), hard(2, "Leg Curls"));
  const a = startDayWith(t, ["Quads"]), before = snap(a);
  ui.sheet = { name: "preCheck", d: {} };
  actions.ckPick(el({ k: "energy", v: "5" })); actions.ckPick(el({ k: "sleep", v: "7-8" })); actions.ckSore(el({ v: "none" })); actions.ckPreSave();
  assert.deepEqual(snap(t.active), before, "no lift lost a set, a step or a rep in reserve");
  assert.equal(t.active.dayNote || "", "");
});

test("a muscle the player reported sore after the same gap is eased without being asked, and only its lifts", () => {
  const t = player();
  t.sessions.push(hard(6, "Leg Curls"), hard(4, "Leg Curls", { sore: "muscles", areas: ["Hamstrings"] }), hard(1, "Leg Curls"));
  const plain = player(); plain.sessions.push(hard(1, "Leg Curls"));
  const planned = snap(startDayWith(plain, ["Hamstrings", "Quads"]));
  store.currentPlayerId = store.players.at(-2).id;
  const a = startDayWith(t, ["Hamstrings", "Quads"]), now = snap(a);
  const ham = lifts(a).filter(e => uses(e, "Hamstrings")), other = lifts(a).filter(e => !uses(e, "Hamstrings"));
  assert.ok(ham.length && other.length);
  for (const e of ham) assert.notEqual(now[e.name], planned[e.name], `${e.name} is eased: ${planned[e.name]} -> ${now[e.name]}`);
  for (const e of other) assert.equal(now[e.name], planned[e.name], `${e.name} uses no hamstring and is trained as planned`);
  assert.match(a.dayNote, /^Lighter on \d+ lifts? today: your hamstrings have still been sore 2 days after hard work\. Everything else is trained as planned\. Two check-ins that say fresh at that gap turn this off\.$/);
  // "Feeling fresh" today is the newer answer: the hamstring lifts go back to what was planned.
  ui.sheet = { name: "preCheck", d: {} }; actions.ckSore(el({ v: "none" })); actions.ckPreSave();
  assert.deepEqual(snap(t.active), planned);
});

test("the check-in takes sore muscles and sore joints together, each with its own places", async () => {
  const t = player(), a = startDayWith(t, ["Chest"]), planned = snap(a);
  ui.sheet = { name: "preCheck", d: {} };
  actions.ckSore(el({ v: "muscles" })); actions.ckArea(el({ k: "muscles", v: "Chest" })); actions.ckArea(el({ k: "muscles", v: "Calves" }));
  actions.ckSore(el({ v: "joints" })); actions.ckArea(el({ k: "joints", v: "Knee" })); actions.ckArea(el({ k: "joints", v: "Elbow" }));
  assert.deepEqual(ui.sheet.d.soreKinds, ["muscles", "joints"], "picking joints keeps muscles picked");
  assert.deepEqual(ui.sheet.d.muscles, ["Chest", "Calves"], "and keeps their places");
  const { checkinSheets } = await import("../views-checkin.mjs"), sheet = checkinSheets(ui.sheet);
  assert.match(sheet, /Which muscles\?/); assert.match(sheet, /Which joints\?/);
  assert.doesNotMatch(sheet, /data-k="joints" data-v="(Head|Abdomen|Chest|Ribs|Other)"/, "the joint list holds joints only");
  actions.ckPreSave();
  const pre = t.dayCheckin.pre;
  assert.equal(pre.sore, "joints"); assert.deepEqual(pre.areas, ["Knee", "Elbow"]);
  assert.equal(pre.soreMuscles, true); assert.deepEqual(pre.muscles, ["Chest", "Calves"]);
  assert.deepEqual(CK.soreMusclesOf(pre), ["Chest", "Calves"]); assert.deepEqual(CK.soreJointsOf(pre), ["Knee", "Elbow"]);
  const now = snap(t.active), chest = lifts(t.active).filter(e => uses(e, "Chest"));
  assert.ok(chest.length);
  for (const e of chest) assert.notEqual(now[e.name], planned[e.name], `${e.name} is eased for the sore chest`);
  assert.match(CK.describe({ pre })[0], /joints sore \(knee, elbow\), muscles sore \(chest, calves\)/);
  // "Feeling fresh" stands alone, and a saved check-in reads back the same.
  ui.sheet = { name: "preCheck", d: { soreKinds: ["muscles"], muscles: ["Quads"] } }; actions.ckSore(el({ v: "none" }));
  assert.deepEqual([ui.sheet.d.sore, ui.sheet.d.soreKinds, ui.sheet.d.muscles], ["none", [], undefined]);
  assert.deepEqual(CK.normalizePre(pre), pre, "a saved check-in keeps its shape");
  assert.deepEqual(CK.normalizePre({ sore: "muscles", areas: ["Quads", "Knee"] }), { sore: "muscles", areas: ["Quads"] }, "muscles only, as before");
  assert.deepEqual(CK.normalizePre({ sore: "joints", areas: ["Knee", "Quads"] }), { sore: "joints", areas: ["Knee"] }, "joints only, as before");
});

test("a sore joint on a good day changes only the lifts that load it, and the note says so", () => {
  const t = player(), a = startDayWith(t, ["Chest"]), planned = snap(a);
  ui.sheet = { name: "preCheck", d: {} };
  actions.ckPick(el({ k: "energy", v: "5" })); actions.ckPick(el({ k: "sleep", v: "7-8" }));
  actions.ckSore(el({ v: "joints" })); actions.ckArea(el({ k: "joints", v: "Ankle" })); actions.ckPreSave();
  const now = snap(t.active), loads = e => PG.injuryFlags(e.baseName || e.name).includes("Ankle");
  for (const e of lifts(t.active).filter(e => !loads(e))) assert.equal(now[e.name], planned[e.name], `${e.name} does not load the ankle`);
  assert.match(t.active.dayNote, lifts(t.active).some(loads) ? /^Eased around what is sore: .*Everything else is trained as planned\.$/ : /^Nothing in this workout loads what is sore, so it is trained as planned\.$/);
  assert.doesNotMatch(t.active.dayNote, /every set/);
});

test("Log pain: kind first, then the places that kind can be in; muscle pain names a muscle", () => {
  const t = player(), a = startDayWith(t, ["Hamstrings", "Quads"]);
  const ei = a.exercises.findIndex(e => e.kind === "lift" && !e.ramp && uses(e, "Hamstrings") && SP.musclesOf(e.baseName || e.name)[0] === "Hamstrings");
  assert.ok(ei >= 0, "a hamstring lift is in the workout");
  ui.sheet = { name: "logPain", exercise: a.exercises[ei].baseName || a.exercises[ei].name, ei };
  let f = VT.painForm(ui.sheet);
  assert.equal(f.kind, ""); assert.deepEqual(f.places, [...PR.PAIN_AREAS], "not sure: every area");
  actions.painPick(el({ k: "kind", v: "joint" })); f = VT.painForm(ui.sheet);
  assert.deepEqual(f.places, ["Shoulder", "Elbow", "Wrist", "Hip", "Knee", "Ankle", "Neck", "Low back"]);
  actions.painPick(el({ k: "kind", v: "bone" })); assert.ok(VT.painForm(ui.sheet).places.includes("Ribs"));
  actions.painPick(el({ k: "kind", v: "nerve" })); assert.ok(!VT.painForm(ui.sheet).places.includes("Abdomen"));
  actions.painPick(el({ k: "kind", v: "muscle" })); f = VT.painForm(ui.sheet);
  assert.deepEqual(f.places, [...PR.PAIN_MUSCLES], "muscle pain: a list of muscles, no joints");
  assert.equal(f.muscle, "Hamstrings", "the muscle the lift trains is picked to begin with");
  assert.equal(f.area, "");
  const html = VT.trainSheets(ui.sheet);
  assert.ok(html.indexOf("What kind of pain") < html.indexOf("Which muscle"), "kind is asked before where");
  assert.doesNotMatch(html, /<select/, "chips, like the check-in");
  assert.match(html, /data-act="painPick" data-k="muscle" data-v="Hamstrings" aria-pressed="true"/);
  assert.match(html, /Lifts that train your hamstrings are lighter for the next 3 days\./);
  actions.painPick(el({ k: "muscle", v: "Hamstrings" })); assert.equal(VT.painForm(ui.sheet).muscle, "", "a second tap clears it");
  actions.painPick(el({ k: "muscle", v: "Hamstrings" })); actions.painPick(el({ k: "sev", v: "5" }));
  assert.equal(VT.painForm(ui.sheet).today, "stop", "moderate pain: this exercise stops by default");
  ui.sheet.today = "route";
  globalThis.document.querySelector = q => (/painToday/.test(q) ? { value: "route" } : null);
  const later = a.exercises.map((e, i) => i).filter(i => i > ei && a.exercises[i].kind === "lift" && uses(a.exercises[i], "Hamstrings"));
  const other = a.exercises.map((e, i) => i).filter(i => i > ei && a.exercises[i].kind === "lift" && !uses(a.exercises[i], "Hamstrings"));
  actions.savePain();
  globalThis.document.querySelector = () => null;
  const ev = t.pain.at(-1);
  assert.deepEqual([ev.kind, ev.muscle, ev.area, ev.severity, ev.set], ["muscle", "Hamstrings", null, 5, 1], "what the form showed is what is stored, the set included");
  assert.ok(t.active.exercises[ei].skipped || t.active.exercises[ei].swappedFrom, "the lift it was logged on is out");
  for (const i of later) assert.ok(t.active.exercises[i].skipped || !uses(t.active.exercises[i], "Hamstrings"), `${a.exercises[i].name}: later hamstring work is skipped or swapped`);
  for (const i of other) assert.ok(!t.active.exercises[i].skipped, `${a.exercises[i].name} trains no hamstring and stays`);
});

test("Log pain on a pressing lift opens on a joint it loads, never on Chest; chest pressure shows the emergency note", () => {
  const t = player(), a = startDayWith(t, ["Chest"]);
  const ei = a.exercises.findIndex(e => e.kind === "lift" && !e.ramp && SP.musclesOf(e.baseName || e.name)[0] === "Chest");
  ui.sheet = { name: "logPain", exercise: a.exercises[ei].baseName || a.exercises[ei].name, ei };
  const f = VT.painForm(ui.sheet);
  assert.notEqual(f.area, "Chest"); assert.notEqual(f.area, "Head");
  assert.ok(f.area === "" || PG.injuryFlags(ui.sheet.exercise).includes(f.area), `opens on a joint the lift loads: ${f.area}`);
  assert.match(VT.trainSheets(ui.sheet), /Which set it came on/);
  for (const v of ["keep", "stop", "route"]) assert.match(VT.trainSheets(ui.sheet), new RegExp(`name="painToday" value="${v}"`));
  actions.painPick(el({ k: "area", v: "Chest" }));
  assert.match(VT.trainSheets(ui.sheet), /stop and call emergency services\. A sore rib or chest muscle that hurts when you press on it or twist belongs under Ribs or chest wall/);
  assert.equal(VT.painForm(ui.sheet).today, "route", "chest pressure never defaults to carrying on");
  actions.painPick(el({ k: "kind", v: "muscle" }));
  assert.equal(VT.painForm(ui.sheet).muscle, "Chest");
  assert.match(VT.trainSheets(ui.sheet), /This means a pull or ache in the chest muscle\./);
  actions.painSet(el({ v: "2" })); assert.equal(VT.painForm(ui.sheet).setNo, "2");
  actions.painSet(el({ v: "2" })); assert.equal(VT.painForm(ui.sheet).setNo, "", "a second tap clears the set");
  ui.sheet = null;
});

test("muscle pain holds that muscle's lifts back on the following days, then lets go", () => {
  const t = player(), plain = player();
  const planned = snap(startDayWith(plain, ["Hamstrings", "Quads"]));
  store.currentPlayerId = store.players.at(-2).id;
  L.logPain(store, store.currentPlayerId, { exercise: "Leg Curls", severity: 5, kind: "muscle", muscle: "Hamstrings", at: Math.floor(NOW / 1000) - 2 * 86400 });
  assert.deepEqual(PR.recentPainMuscles(t.pain, Math.floor(NOW / 1000)), ["Hamstrings"]);
  const a = startDayWith(t, ["Hamstrings", "Quads"]), now = snap(a);
  for (const e of lifts(a)) {
    if (uses(e, "Hamstrings")) assert.ok(e.skipped || now[e.name] !== planned[e.name], `${e.name} is held back: ${planned[e.name]} -> ${now[e.name]}`);
    else assert.equal(now[e.name], planned[e.name], `${e.name} is trained as planned`);
  }
  assert.match(a.dayNote, /pain was logged in your hamstrings in the last days/);
  assert.equal(PR.musclePainDays(2), 3); assert.equal(PR.musclePainDays(5), 7); assert.equal(PR.musclePainDays(8), 14);
  assert.deepEqual(PR.recentPainMuscles(t.pain, Math.floor(NOW / 1000) + 6 * 86400), [], "moderate pain lets go after a week");
  assert.throws(() => PR.validatePainEvent({ id: "pain-test-0001", exercise: "Row", severity: 2, muscle: "Elbow", at: 1e9 }, 1e9), /Invalid pain event: muscle/);
  assert.equal(PR.validatePainEvent({ id: "pain-test-0002", exercise: "Row", severity: 2, at: 1e9 }, 1e9).muscle, null, "entries without a muscle still work");
});

test("pain routing by muscle: later lifts that train it are skipped, others are left alone", () => {
  const ex = n => ({ name: n, kind: "lift", sets: [{ completed: false }] });
  const plan = PS.planPainChanges([ex("Leg Curls"), ex("Barbell Bench Press"), ex("Romanian Deadlifts")], 0, null, { muscle: "Hamstrings", musclesOf: n => SP.musclesOf(n) });
  assert.deepEqual(plan.map(p => [p.ei, p.action]), [[0, "skip"], [2, "skip"]]);
  assert.match(PS.painNote(plan, [ex("Leg Curls"), ex("Barbell Bench Press"), ex("Romanian Deadlifts")], null, "Hamstrings"), /they train your hamstrings/);
});

test("soreness names upper vs lower back, and either eases back lifts", () => {
  assert.ok(CK.MUSCLES.includes("Upper back") && CK.MUSCLES.includes("Lower back"), `got ${CK.MUSCLES}`);
  assert.ok(!CK.MUSCLES.includes("Back"), "no single Back choice");
  // legacy saves naming Back still protect the back
  const legacy = CK.normalizePre({ soreKinds: ["muscles"], muscles: ["Back"], energy: 3 });
  assert.deepEqual([...(legacy.muscles || legacy.areas || [])].sort(), ["Lower back", "Upper back"]);
  assert.equal(CK.soreGroup("Lower back"), "Back");
  assert.ok(CK.soreCovers("Back", ["Upper back"]));
  assert.ok(!CK.soreCovers("Chest", ["Upper back"]));
});
