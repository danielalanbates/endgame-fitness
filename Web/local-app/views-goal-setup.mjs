// views-goal-setup.mjs — goal first. The goal is the first real question in onboarding; the questions that
// follow ask only for what that goal measures (the lifts it uses, the bodyweight skills it names), and the
// dashboard keeps asking until a goal is picked and its details are filled in. Existing players get the same questions
// as a pre-filled sheet right after they pick a goal on the Goals page. The tree widgets come from
// views-goals.mjs; what a goal needs comes from goals.mjs (goalNeeds / missingForGoal).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { icon as I } from "./icons.mjs";
import { thinking, STEPS } from "./thinking.mjs";
import { saveAnswersToAccount, ui, persist, T, G, esc, note, actions, render, unit, val, openSheet, closeSheet, bannerOff, bannerDismiss } from "./core.mjs";
import * as PM from "./program-model.mjs";
import * as PG from "./program-generator.mjs";
import * as GL from "./goals.mjs";
import { fromDisplay, toDisplay } from "./tools.mjs";
import { pathNodes, crumbs, nodeCards, raceField, readGoalTime, LEVEL_RULE, syncBuilderDraft } from "./views-goals.mjs";
import { priorityModeChoice, prioritiesStep, styleChips } from "./views-programming.mjs";

const currentGoal = t => PG.measuredGoal(PG.normalizeAnswers(t.programming || {}));
/** Onboarding keeps the three 5-rep maxes under short keys (they're typed in the player's own units). */
const OB_KEY = { squat5RM: "squat", deadlift5RM: "deadlift", benchPress5RM: "bench" };
const skillChips = (list, picked, act) => `<div class="weights skills" role="group" aria-label="Bodyweight skills">${list.map(s => `<button type="button" class="wchip ${picked.includes(s.id) ? "on" : ""}" data-act="${act}" data-id="${s.id}" aria-pressed="${picked.includes(s.id)}">${esc(s.label)}</button>`).join("")}</div>`;
const resetTree = () => { ui.goalPath = []; ui.goalLevel = null; ui.goalTime = undefined; };

// ---------- Onboarding: the goal ----------
/** Leaf panel for tracking (custom mode): no level choice — tracking starts at level 1 and levels up through benchmarks. */
function trackPanel(goal) {
  const lvl = GL.levelById(GL.LEVEL_IDS[0]), measured = GL.benchmarksFor(goal.id, lvl.id).filter(b => !b.informational);
  return `<section class="card"><h3>${esc(goal.icon)} ${esc(goal.name)} · tracked from level 1 (${esc(lvl.name)})</h3>
  <p class="muted">${esc(goal.blurb)}</p><p class="caption"><b>Level 1 measures:</b> ${measured.map(b => esc(b.label)).join(", ")}. Tracking only: your priorities set the program.</p>
  <button class="btn primary wide" data-act="obTrackPick" data-id="${goal.id}">Track this goal</button></section>`;
}
/** Goal tree browser for the custom step: same shared path state, leaf offers tracking instead of following. */
function trackBrowser() {
  const nodes = pathNodes(), last = nodes[nodes.length - 1], crumb = nodes.length ? crumbs(nodes) : "";
  const body = !last ? nodeCards(null, null)
    : GL.isBranch(last) ? `${crumb}<h3>${esc(last.icon)} ${esc(last.name)}</h3><p class="muted">${esc(last.blurb)}</p>${nodeCards(last.id, null)}`
    : `${crumb}${trackPanel(last)}`;
  return `${body}`;
}
function levelPanel(goal) {
  const level = GL.LEVEL_IDS[0], lvl = GL.levelById(level), measured = GL.benchmarksFor(goal.id, level).filter(b => !b.informational);
  return `<section class="card"><h3>${esc(goal.icon)} ${esc(goal.name)} · starts at level 1 (${esc(lvl.name)})</h3>
  <p class="muted">${esc(goal.blurb)}</p><p class="caption">${esc(LEVEL_RULE)}</p>
  ${goal.time ? raceField(goal, ui.goalTime ?? "") : ""}
  <p class="caption"><b>Level 1 measures:</b> ${measured.map(b => esc(b.label)).join(", ")}. </p>
  <button class="btn primary wide" data-act="obGoalPick" data-id="${goal.id}" data-level="${level}">Choose this goal</button></section>`;
}
/** Onboarding step: pick a goal and a level (or skip and pick later from the dashboard). */
export function onboardingGoalStep(o) {
  // 7.63.0: pick a goal (it sets your priorities) or set your own priorities. Daniel: "the user has to pick between a goal or
  // customizing it themselves? That way the goal programming can be accurate".
  const choice = priorityModeChoice(o.priorityMode === "custom" ? "custom" : "goal", { act: "obPriorityMode", goalName: o.pursuit ? GL.goalById(o.pursuit.id)?.name : "" });
  if (o.priorityMode === "custom") {
    const tracked = GL.normalizePursuitGoal(o.trackedGoal);
    const trackSec = tracked && GL.goalById(tracked.id) ? `<section class="card soft"><h3>${esc(GL.goalById(tracked.id).icon)} Tracking ${esc(GL.goalById(tracked.id).name)} for benchmarks</h3>
    <p class="caption">Tracking only: your ranking sets the program.</p>
    <div class="row-end"><button class="btn" data-act="obTrackBrowse">Change</button><button class="btn link" data-act="obTrackClear">Stop tracking</button></div></section>`
    : `<h3>Track a goal for benchmarks? (optional)</h3><p class="muted">Tracking only: your ranking sets the program.</p>${trackBrowser(tracked)}`;
    return `<h2>${I("sliders")} What matters most to you?</h2><p class="muted">Follow a goal, or dial exact percentages for your program.</p>${choice}${prioritiesStep(o)}${styleChips(o)}${trackSec}`;
  }
  const head = `<h2>${I("target")} What's your goal?</h2><p class="muted">What do you want to get good at?</p>${choice}`;
  if (o.pursuit) {
    const g = GL.goalById(o.pursuit.id), lvl = GL.levelById(o.pursuit.level);
    const where = GL.pathTo(g.id).slice(0, -1).map(n => esc(n.name)).join(" › ");
    return `${head}<section class="card soft"><h3>${I("check")} ${esc(g.icon)} ${esc(g.name)} · level 1 (${esc(lvl.name)})</h3>
    <p class="caption">${where ? `${where} · ` : ""}${o.pursuit.goalTimeSecs ? `goal time ${GL.formatGoalTime(o.pursuit.goalTimeSecs)} · ` : ""}${esc(g.blurb)}</p>
    <div class="row-end"><button class="btn" data-act="obGoalChange">Change goal</button></div></section>`;
  }
  const nodes = pathNodes(), last = nodes[nodes.length - 1], crumb = nodes.length ? crumbs(nodes) : "";
  const body = !last ? nodeCards(null, null)
    : GL.isBranch(last) ? `${crumb}<h3>${esc(last.icon)} ${esc(last.name)}</h3><p class="muted">${esc(last.blurb)}</p>${nodeCards(last.id, null)}`
    : `${crumb}${levelPanel(last)}`;
  return `${head}${body}<p class="caption"><button class="btn link" data-act="obGoalSkip">Skip for now</button></p>`;
}

// ---------- Onboarding: what the goal needs ----------
/** True when this goal has something to ask for (lifts or skills). Without a goal the step asks for experience and all three lifts. */
export function onboardingNeedsAnything(o) {
  const goal = GL.normalizePursuitGoal(o.pursuit);
  if (!goal) return true;
  if (!o.yearsAnswered) return true;
  const n = GL.goalNeeds(goal.id, goal.level);
  return n.lifts.length + n.skills.length > 0;
}
/** Onboarding step: the strength numbers and skills the chosen goal measures. */
export function onboardingNeedsStep(o, experienceOptions) {
  const goal = GL.normalizePursuitGoal(o.pursuit), metric = o.units === "metric";
  const lifts = goal ? GL.goalNeeds(goal.id, goal.level).lifts : [{ field: "benchPress5RM", label: "Bench press" }, { field: "squat5RM", label: "Squat" }, { field: "deadlift5RM", label: "Deadlift" }];
  const skills = goal ? GL.goalNeeds(goal.id, goal.level).skills : [];
  const e = { squat: [225, 102], bench: [185, 84], deadlift: [275, 125] };
  const fields = lifts.map(l => { const k = OB_KEY[l.field]; return `<label class="field">${l.label} (5-rep max)<input data-ob="${k}" inputmode="decimal" placeholder="${metric ? `Weight in kg (e.g., ${e[k][1]})` : `Weight in lbs (e.g., ${e[k][0]})`}" value="${esc(o[k])}"></label>`; }).join("");
  if (!goal) {
    return `<h2>${I("muscle")} A bit about your training</h2><p class="muted">How long have you trained consistently?</p>
    <div class="cards2">${experienceOptions.map(([v, yrs, years, i], k) => `<button class="goal ${o.trainingYears === yrs ? "on" : ""}" style="--c:${["var(--green)", "var(--blue)", "var(--purple)", "var(--orange)", "var(--red)"][k]}" data-act="obExperience" data-v="${yrs}"><span>${i}</span><b>${years}</b><small>training</small></button>`).join("")}</div>
    <p><b>What weight can you lift for 5 reps?</b> <small class="muted">Optional</small></p>${fields}
    <p class="hint">${I("bulb")} Not sure? Leave any empty: your first session of that lift sets the baseline.</p>`;
  }
  const g = GL.goalById(goal.id), lvl = GL.levelById(goal.level);
  const expCards = `<p><b>How long have you trained consistently?</b></p>
    <div class="cards2">${experienceOptions.map(([v, yrs, years, i], k) => `<button class="goal ${o.trainingYears === yrs && o.yearsAnswered ? "on" : ""}" style="--c:${["var(--green)", "var(--blue)", "var(--purple)", "var(--orange)", "var(--red)"][k]}" data-act="obExperience" data-v="${yrs}"><span>${i}</span><b>${years}</b><small>training</small></button>`).join("")}</div>`;
  return `<h2>${I("pin")} Details for your goal</h2><p class="muted">${esc(g.icon)} <b>${esc(g.name)} · ${esc(lvl.name)}</b> measures these.</p>
  ${expCards}
  ${lifts.length ? `<p><b>What weight can you lift for 5 reps?</b> <small class="muted">Optional</small></p>${fields}
  <p class="hint">${I("bulb")} Not sure? Leave any empty: your first session of that lift sets the baseline, and the goal measures it from what you log.</p>` : ""}
  ${skills.length ? `<h3 class="gear-group">Bodyweight skills: tick what you can do</h3>${skillChips(skills, o.skills || [], "obSkill")}
  <p class="caption">None yet? Leave them empty and your program works toward them.</p>` : ""}`;
}

// ---------- Dashboard / Goals page: pick a goal, then finish what it needs ----------
/** A goal whose answers the player hasn't confirmed yet (just picked): the sheet opens pre-filled from what we have. */
export const needsConfirm = t => { const a = PG.normalizeAnswers(t.programming || {}); return !!a.pursuitGoal && a.goalConfirmed !== a.pursuitGoal.id; };
function confirmCard(t, dismissable) {
  const goal = currentGoal(t), g = GL.goalById(goal.id), said = `${goal.id}:${goal.level}`;
  if (dismissable && bannerOff(t, "goalConfirm", said)) return "";
  return `<section class="card banner goal-confirm"><div><b>${I("check")} Confirm your details for ${esc(g.name)}</b><small>We filled in your earlier answers. Check them and confirm so the program fits you.</small></div><div class="row-end"><button class="btn primary sm" data-act="goalSetupOpen">Review and confirm</button>${dismissable ? bannerDismiss("goalConfirm", said, "Not now", "btn sm") : ""}</div></section>`;
}
function needsCard(t, { dismissable }) {
  const goal = currentGoal(t);
  if (!goal) return "";
  if (needsConfirm(t)) return confirmCard(t, dismissable);
  const answers = PG.normalizeAnswers(t.programming || {});
  const m = GL.missingForGoal(goal, { profile: t.profile, answers, sessions: t.sessions });
  if (!m.any || (dismissable && t.needsDismissed === `${goal.id}:${goal.level}`)) return "";
  const g = GL.goalById(goal.id), u = unit(), picked = ui.needSkills ?? answers.skills;
  return `<section class="card goal-needs"><h3>${I("pin")} Finish setting up for ${esc(g.name)}</h3>
  <p class="muted">Fill in what you know. The rest comes from your training.</p>
  ${m.lifts.map(l => `<label class="field">${esc(l.label)} 5-rep max (${u})<input name="need-${l.field}" data-input="needVal" data-field="${l.field}" inputmode="decimal" placeholder="Not sure" value="${esc(ui.needVals?.[l.field] ?? "")}"></label>`).join("")}
  ${m.skills.length ? `<h3 class="gear-group">Bodyweight skills: tick what you can do</h3>${skillChips(m.skills, picked, "needSkill")}` : ""}

  <div class="row-end">${dismissable ? `<button class="btn" data-act="needDismiss">Not now</button>` : ""}<button class="btn primary" data-act="needSave">Save</button></div></section>`;
}
/** Goals page: the follow-up for the current goal. */
export const goalNeedsCard = t => needsCard(t, { dismissable: false });
/** Dashboard: no goal yet → "Pick your goal"; a goal with missing details → the follow-up card. */
export function goalPromptCard() {
  const t = T();
  if (currentGoal(t)) return needsCard(t, { dismissable: true });
  if (PG.normalizeAnswers(t.programming || {}).priorityMode === "custom") return ""; // they chose their own priorities over a goal
  if (bannerOff(t, "pickGoal")) return "";                                             // "Not now": the Goals tab is still there
  return `<section class="card banner goal-prompt"><div><b>${I("target")} Pick your goal</b><small>Your goal comes first: it shapes your program and what we track. Running, strength, CrossFit, hiking, sport and more, each at four levels.</small></div><div class="row-end"><button class="btn primary" data-act="tab" data-tab="goals">Pick a goal</button>${bannerDismiss("pickGoal", "", "Not now")}</div></section>`;
}

// ---------- Actions ----------
Object.assign(actions, {
  obGoalPick(el) {
    const o = ui.onboarding, g = GL.goalById(el.dataset.id), lvl = GL.levelById(el.dataset.level);
    if (!o || !g || !lvl) return;
    const tm = readGoalTime(g);
    if (tm.error) return note(tm.error);
    o.pursuit = { id: g.id, level: lvl.id, ...(tm.secs ? { goalTimeSecs: tm.secs } : {}) };
    o.goalSkipped = false; resetTree();
    if (!o.medicalShown) { o.medicalShown = true; ui.sheet = { name: "medical" }; }
    render();
    thinking(`Setting your goal: ${g.name}`, { steps: STEPS.goal });
  },
  obTrackPick(el) {
    const o = ui.onboarding; if (!o) return;
    const g = GL.goalById(el.dataset.id); if (!g) return;
    o.trackedGoal = { id: g.id, level: GL.LEVEL_IDS[0] }; resetTree(); render();
    thinking(`Setting your goal: ${g.name}`, { steps: STEPS.goal });
  },
  obTrackClear() { const o = ui.onboarding; if (!o) return; o.trackedGoal = null; resetTree(); render(); },
  obTrackBrowse() { const o = ui.onboarding; if (!o) return; resetTree(); render(); },
  obPriorityMode(el) {
    const o = ui.onboarding; if (!o) return;
    o.priorityMode = el.dataset.v === "custom" ? "custom" : "goal";
    if (o.priorityMode === "custom") {
      o.priorities ||= [...PG.PRIORITY_IDS]; o.styles ||= [];
      o.pursuit = null; o.goalSkipped = false; resetTree(); // the questions after this ask for what a goal needs, so no goal rides along
      if (!o.medicalShown) { o.medicalShown = true; ui.sheet = { name: "medical" }; }
    }
    render();
  },
  obGoalChange() { const o = ui.onboarding; if (!o) return; o.changeGoal = true; o.pursuit = null; resetTree(); render(); },
  obGoalSkip() {
    const o = ui.onboarding; if (!o) return;
    o.pursuit = null; o.goalSkipped = true; resetTree();
    if (!o.medicalShown) { o.medicalShown = true; ui.sheet = { name: "medical" }; }
    o.step++; render();
  },
  obSkill(el) { const o = ui.onboarding, s = new Set(o.skills || []); s.has(el.dataset.id) ? s.delete(el.dataset.id) : s.add(el.dataset.id); o.skills = [...s]; render(); },
  needSkill(el) {
    const t = T(), s = new Set(ui.needSkills ?? PG.normalizeAnswers(t.programming || {}).skills);
    s.has(el.dataset.id) ? s.delete(el.dataset.id) : s.add(el.dataset.id); ui.needSkills = [...s]; render();
  },
  needDismiss() { const t = T(), goal = currentGoal(t); if (!goal) return; t.needsDismissed = `${goal.id}:${goal.level}`; persist(); render(); },
  needSave() {
    const t = T(), goal = currentGoal(t); if (!goal) return;
    const answers = PG.normalizeAnswers(t.programming || {});
    const m = GL.missingForGoal(goal, { profile: t.profile, answers, sessions: t.sessions });
    if (!m.any) return;
    const lifts = {};
    for (const l of m.lifts) {
      const raw = String(ui.needVals?.[l.field] ?? val(`need-${l.field}`)).trim();
      if (!raw) continue;
      const v = Number(raw);
      if (!(v > 0 && v < 2000)) return note(`Enter a weight for ${l.label}, or leave it empty.`);
      lifts[l.field] = Math.round(fromDisplay(v, unit()));
    }
    const skillsAnswered = m.skills.length > 0;
    if (!Object.keys(lifts).length && !skillsAnswered) return note("Type at least one weight, or tick the skills you have.");
    t.profile = { ...(t.profile || {}), ...lifts };
    if (skillsAnswered) { answers.skills = ui.needSkills ?? answers.skills; answers.skillsAnswered = true; }
    const before = t.customProgram;
    const program = PM.buildFromAnswers(t, answers, Date.now(), { continueMeso: true });
    t.lastRebuild = { at: Date.now(), changes: PM.explainChanges(before, program) };
    ui.needVals = null; ui.needSkills = undefined;
    persist(); saveAnswersToAccount(); render();
    note("Saved. Your program uses these.");
    thinking("Updating your program");
    goalProgressCheck();
  },
});
globalThis.__inputs = Object.assign(globalThis.__inputs || {}, {
  needVal(el) { (ui.needVals ||= {})[el.dataset.field] = el.value; },
});

// ---------- After picking a goal: the follow-up, pre-filled ----------
// Existing players already gave most of these answers, so nothing is asked from scratch: the sheet opens right after
// a goal is picked with what we know filled in, and asks them to confirm or fix it. New players meet the same
// questions inside onboarding. Reopen it any time from "Review my details" on the Goals page.
const round1 = v => Math.round(v * 10) / 10;
function setupDraft(t, u) {
  const goal = currentGoal(t), answers = PG.normalizeAnswers(t.programming || {}), p = t.profile || {};
  const need = GL.goalNeeds(goal.id, goal.level), inches = Number(p.height) || 0, metric = u === "kg";
  return { metric, age: String(p.age || answers.age || ""), weight: Number(p.weight || p.initialWeight) > 0 ? String(round1(toDisplay(Number(p.weight || p.initialWeight), u))) : "",
    cm: inches ? String(Math.round(inches * 2.54)) : "", ft: inches ? String(Math.floor(inches / 12)) : "", inch: inches ? String(Math.round(inches % 12)) : "",
    lifts: Object.fromEntries(need.lifts.map(l => [l.field, Number(p[l.field]) > 0 ? String(Math.round(toDisplay(Number(p[l.field]), u))) : ""])),
    skills: [...answers.skills], equipment: answers.equipment, days: String(answers.daysPerWeek), injuries: [...answers.injuries] };
}
export function goalSetupSheet(s) {
  const t = T(), goal = currentGoal(t);
  if (!goal) return "";
  const g = GL.goalById(goal.id), lvl = GL.levelById(goal.level), need = GL.goalNeeds(goal.id, goal.level), d = s.d, u = unit();
  const field = (k, label, extra = "") => `<label class="field">${label}<input data-input="gsVal" data-k="${k}" inputmode="decimal" value="${esc(d[k])}" ${extra}></label>`;
  return `<div class="sheet-wrap"><div class="sheet"><header><h2>${esc(g.icon)} Set up for ${esc(g.name)}</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>
  <p class="muted"><b>Check each answer and tap Confirm.</b></p>
  <h3>About you</h3>
  ${field("age", "Age", 'maxlength="3"')}
  ${field("weight", `Weight (${u})`)}
  ${d.metric ? field("cm", "Height (cm)") : `<div class="row2">${field("ft", "Height (ft)")}${field("inch", "(in)")}</div>`}
  ${need.lifts.length ? `<h3>Strength numbers</h3><p class="caption">Your heaviest 5 clean reps. Not sure? Leave it empty.</p>
  ${need.lifts.map(l => `<label class="field">${esc(l.label)} 5-rep max (${u})<input data-input="gsLift" data-k="${l.field}" inputmode="decimal" placeholder="Not sure" value="${esc(d.lifts[l.field])}"></label>`).join("")}` : ""}
  ${need.skills.length ? `<h3>Bodyweight skills</h3><p class="caption">Tick what you can do now.</p>${skillChips(need.skills, d.skills, "gsSkill")}` : ""}
  <h3>Training setup</h3>
  <p class="caption">Equipment you can use</p><div class="chips" role="group" aria-label="Equipment">${["Full Gym", "Home Gym", "Minimal", "Bodyweight"].map(e => `<button type="button" class="chip ${d.equipment === e ? "on" : ""}" data-act="gsEquip" data-v="${e}" aria-pressed="${d.equipment === e}">${e}</button>`).join("")}</div>
  <label class="field">Days per week you can train<select data-input="gsVal" data-k="days">${[2, 3, 4, 5, 6, 7].map(n => `<option value="${n}" ${String(n) === String(d.days) ? "selected" : ""}>${n}</option>`).join("")}</select></label>
  <h3>Injuries</h3><p class="caption">Any injury or sore spot? Your program works around it.</p><div class="chips" role="group" aria-label="Injuries">${PG.INJURY_AREAS.map(x => `<button type="button" class="chip ${d.injuries.includes(x) ? "on" : ""}" data-act="gsInjury" data-v="${x}" aria-pressed="${d.injuries.includes(x)}">${esc(x)}</button>`).join("")}</div>
  <p class="caption">Confirming rebuilds your program with these, keeping your mesocycle week. Until you confirm, a reminder stays on your dashboard.</p>
  <footer class="row-end"><button class="btn" data-act="closeSheet">Later</button><button class="btn primary" data-act="gsSave">Confirm</button></footer></div></div>`;
}
Object.assign(actions, {
  goalSetupOpen() { const t = T(); if (!currentGoal(t)) return; openSheet("goalSetup", { d: setupDraft(t, unit()) }); },
  gsSkill(el) { const d = ui.sheet.d, s = new Set(d.skills); s.has(el.dataset.id) ? s.delete(el.dataset.id) : s.add(el.dataset.id); d.skills = [...s]; render(); },
  gsEquip(el) { ui.sheet.d.equipment = el.dataset.v; render(); },
  gsInjury(el) { const d = ui.sheet.d, s = new Set(d.injuries); s.has(el.dataset.v) ? s.delete(el.dataset.v) : s.add(el.dataset.v); d.injuries = [...s]; render(); },
  gsSave() {
    const t = T(), g = G(), goal = currentGoal(t), d = ui.sheet?.d, u = unit();
    if (!goal || !d) return;
    const num = v => Number(String(v).trim());
    const age = num(d.age), weight = num(d.weight), height = d.metric ? num(d.cm) / 2.54 : num(d.ft) * 12 + (num(d.inch) || 0);
    if (!(age >= 13 && age <= 100)) return note("Enter your age (13 to 100).");
    if (!(weight > 0 && weight < 700)) return note("Enter your weight.");
    if (!(height >= 36 && height <= 96)) return note(d.metric ? "Enter your height in centimetres." : "Enter your height in feet and inches.");
    const lifts = {};
    for (const [f, raw] of Object.entries(d.lifts)) {
      if (!String(raw).trim()) continue;
      const v = num(raw);
      if (!(v > 0 && v < 2000)) return note("Enter a weight for each strength number, or leave it empty.");
      lifts[f] = fromDisplay(v, u);
    }
    const need = GL.goalNeeds(goal.id, goal.level);
    const out = GL.applyGoalSetup({ profile: t.profile, answers: t.programming }, { age, weightLb: fromDisplay(weight, u), heightIn: height, lifts, skills: need.skills.length ? d.skills : undefined, equipment: d.equipment, daysPerWeek: Number(d.days) || undefined, injuries: d.injuries });
    t.profile = out.profile;
    Object.assign(g, { bodyWeight: out.profile.weight, heightInches: out.profile.height });
    const before = t.customProgram;
    const program = PM.buildFromAnswers(t, out.answers, Date.now(), { continueMeso: true });
    t.lastRebuild = { at: Date.now(), changes: PM.explainChanges(before, program) };
    syncBuilderDraft(t);
    ui.needVals = null; ui.needSkills = undefined;
    persist(); saveAnswersToAccount(); closeSheet();
    note("Confirmed. Your program is rebuilt around your goal and your details.");
    thinking("Building your program");
    goalProgressCheck(); // new numbers may complete the level
  },
});
globalThis.__inputs = Object.assign(globalThis.__inputs || {}, {
  gsVal(el) { ui.sheet.d[el.dataset.k] = el.value; },
  gsLift(el) { ui.sheet.d.lifts[el.dataset.k] = el.value; },
});

// ---------- Levelling up: earned by meeting every benchmark, celebrated, applied to the program at the next mesocycle ----------
const LEVEL_NAME = id => GL.levelById(id)?.name || id;
/** Check the player's goal: (1) every benchmark of the current level met → level up now, with a celebration; (2) a level-up
 *  waiting for the program and a new mesocycle has started → rebuild the program at the new level. Runs when the app opens,
 *  after a workout is saved and after goal details are saved. Never during a workout in progress. */
export function goalProgressCheck() {
  const t = T();
  if (t.active || !t.programming) return;
  const a = PG.normalizeAnswers(t.programming), goal = PG.measuredGoal(a);
  if (!goal) return;
  const key = a.pursuitGoal ? "pursuitGoal" : "trackedGoal";
  let celebrate = null, advanced = false;
  // One level at a time: the next is earned only after the program has stepped up to the last one (the end of a mesocycle).
  const to = goal.programLevel ? null : GL.earnedLevel(goal, { profile: t.profile, sessions: t.sessions, answers: a, maxSteps: 1 });
  if (to) {
    a[key] = GL.normalizePursuitGoal({ ...goal, level: to, programLevel: goal.programLevel || goal.level });
    t.programming = a; t.goalLevelCycle = PM.mesoPosition(t)?.cycle ?? 0;
    celebrate = { goalId: goal.id, from: goal.level, to };
  }
  const g = a[key];
  if (g.programLevel) {
    const pos = PM.mesoPosition(t);
    if (!pos || pos.cycle > (t.goalLevelCycle ?? 0)) { // a new mesocycle has begun since the level-up
      a[key] = GL.normalizePursuitGoal({ ...g, programLevel: undefined });
      const before = t.customProgram, program = PM.buildFromAnswers(t, a, Date.now(), { continueMeso: true });
      t.lastRebuild = { at: Date.now(), changes: PM.explainChanges(before, program) };
      advanced = true;
    }
  }
  // The whole goal is done (top level, every benchmark met): celebrate once, advise rest, suggest what is next.
  let achieved = null;
  if (!celebrate) {
    const done = GL.goalAchieved(g, { profile: t.profile, sessions: t.sessions, answers: a });
    if (done && t.goalCelebrated !== g.id) { t.goalCelebrated = g.id; achieved = { goalId: g.id, next: GL.nextGoals(g.id) }; }
  }
  if (!celebrate && !advanced && !achieved) return;
  persist(); saveAnswersToAccount();
  if (achieved && !ui.sheet) openSheet("goalAchieved", achieved);
  else if (celebrate && !ui.sheet) openSheet("goalLevelUp", { ...celebrate, pending: !!a[key].programLevel, pos: PM.mesoPosition(T()) });
  else if (advanced) note(`New mesocycle: your program stepped up to ${LEVEL_NAME(a[key].level)}.`);
  else render();
}
export function goalAchievedSheet(s) {
  const g = GL.goalById(s.goalId);
  if (!g) return "";
  const lvl = GL.levelById(GL.LEVEL_IDS[0]);
  return `<div class="alert-wrap"><div class="alert levelup"><small>${I("trophy")} GOAL ACHIEVED</small><div class="lv word">${esc(g.name)}</div>
  <p>You met every ${esc(GL.levelById(GL.LEVEL_IDS[GL.LEVEL_IDS.length - 1]).name)} benchmark. Take an easy week first: light sessions, walks, sleep — the next goal starts fresh when this mesocycle ends.</p>
  <p class="caption">Your program keeps this week's plan until you pick what is next.</p>
  ${(s.next || []).map(n => `<button class="row-btn" data-act="goalPick" data-id="${esc(n.id)}" data-level="${lvl.id}"><div><b>${esc(n.icon)} ${esc(n.name)}</b><small>${esc(n.blurb)}</small></div></button>`).join("")}
  <button class="btn" data-act="goalAchievedBrowse">Browse all goals</button> <button class="btn primary" data-act="goalAchievedRest">Rest first</button></div></div>`;
}
export function goalLevelUpSheet(s) {
  const g = GL.goalById(s.goalId);
  if (!g) return "";
  const when = s.pending ? `Your program steps up to ${esc(LEVEL_NAME(s.to))} when this mesocycle ends${s.pos ? ` (week ${s.pos.week} of ${s.pos.total})` : ""}, so you finish this block as planned.` : "Your program has stepped up too.";
  return `<div class="alert-wrap"><div class="alert levelup"><small>${I("trophy")} LEVEL UP</small><div class="lv word">${esc(LEVEL_NAME(s.to))}</div>
  <p><b>${esc(g.icon)} ${esc(g.name)}</b>: you met every ${esc(LEVEL_NAME(s.from))} benchmark.</p><p class="caption">${when} Your new targets are on the Goals page.</p>
  <button class="btn primary" data-act="goalLevelUpDone">Let's go</button></div></div>`;
}
Object.assign(actions, {
  goalLevelUpDone() { closeSheet(); actions.tab?.({ dataset: { tab: "goals" } }); },
  goalAchievedBrowse() { closeSheet(); actions.tab?.({ dataset: { tab: "goals" } }); },
  goalAchievedRest() { closeSheet(); note("Rest week it is: keep sessions light, walk, sleep. Your program keeps this week until you pick the next goal."); },
  goalProgressCheck() { goalProgressCheck(); },
});
