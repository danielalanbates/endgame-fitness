// views-goal-setup.mjs — goal first. The goal is the first real question in onboarding; the questions that
// follow ask only for what that goal measures (the lifts it uses, the bodyweight skills it names), and the
// dashboard keeps asking until a goal is picked and its details are filled in. The tree widgets come from
// views-goals.mjs; what a goal needs comes from goals.mjs (goalNeeds / missingForGoal).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { saveAnswersToAccount, ui, persist, T, esc, note, actions, render, unit, val } from "./core.mjs";
import * as PM from "./program-model.mjs";
import * as PG from "./program-generator.mjs";
import * as GL from "./goals.mjs";
import { fromDisplay } from "./tools.mjs";
import { pathNodes, crumbs, nodeCards, levelCards, raceField, readGoalTime } from "./views-goals.mjs";

const currentGoal = t => PG.normalizeAnswers(t.programming || {}).pursuitGoal;
/** Onboarding keeps the three 5-rep maxes under short keys (they're typed in the player's own units). */
const OB_KEY = { squat5RM: "squat", deadlift5RM: "deadlift", benchPress5RM: "bench" };
const skillChips = (list, picked, act) => `<div class="weights skills" role="group" aria-label="Bodyweight skills">${list.map(s => `<button type="button" class="wchip ${picked.includes(s.id) ? "on" : ""}" data-act="${act}" data-id="${s.id}" aria-pressed="${picked.includes(s.id)}">${esc(s.label)}</button>`).join("")}</div>`;
const resetTree = () => { ui.goalPath = []; ui.goalLevel = null; ui.goalTime = undefined; };

// ---------- Onboarding: the goal ----------
function levelPanel(goal, level) {
  const lvl = GL.levelById(level), measured = GL.benchmarksFor(goal.id, level).filter(b => !b.informational);
  return `<section class="card"><h3>${esc(goal.icon)} ${esc(goal.name)} · ${esc(lvl.name)}</h3>
  <p class="muted">${esc(goal.blurb)}</p>${goal.levelNotes?.[level] ? `<p class="caption">${esc(goal.levelNotes[level])}</p>` : ""}
  ${goal.time ? raceField(goal, ui.goalTime ?? "") : ""}
  <p class="caption"><b>We'll measure:</b> ${measured.map(b => esc(b.label)).join(", ")}. The numbers to hit show on the Goals page once we know your bodyweight.</p>
  <button class="btn primary wide" data-act="obGoalPick" data-id="${goal.id}" data-level="${level}">Choose this goal</button></section>`;
}
/** Onboarding step: pick a goal and a level (or skip and pick later from the dashboard). */
export function onboardingGoalStep(o) {
  const head = `<h2>🎯 What's your goal?</h2><p class="muted">Your goal comes first and shapes everything after it. Pick what you want to get good at, then a level. We'll only ask for the details that goal needs.</p>`;
  if (o.pursuit) {
    const g = GL.goalById(o.pursuit.id), lvl = GL.levelById(o.pursuit.level);
    const where = GL.pathTo(g.id).slice(0, -1).map(n => esc(n.name)).join(" › ");
    return `${head}<section class="card soft"><h3>✓ ${esc(g.icon)} ${esc(g.name)} · ${esc(lvl.name)}</h3>
    <p class="caption">${where ? `${where} · ` : ""}${o.pursuit.goalTimeSecs ? `goal time ${GL.formatGoalTime(o.pursuit.goalTimeSecs)} · ` : ""}${esc(g.blurb)}</p>
    <div class="row-end"><button class="btn" data-act="obGoalChange">Change goal</button></div></section>`;
  }
  const nodes = pathNodes(), last = nodes[nodes.length - 1], crumb = nodes.length ? crumbs(nodes) : "";
  const body = !last ? nodeCards(null, null)
    : GL.isBranch(last) ? `${crumb}<h3>${esc(last.icon)} ${esc(last.name)}</h3><p class="muted">${esc(last.blurb)}</p>${nodeCards(last.id, null)}`
    : `${crumb}<h3>${esc(last.icon)} ${esc(last.name)}</h3><p class="muted">${esc(last.blurb)}</p><h3>Pick your level</h3>${levelCards(last, null, ui.goalLevel)}${ui.goalLevel ? levelPanel(last, ui.goalLevel) : ""}`;
  return `${head}${body}<p class="caption"><button class="btn link" data-act="obGoalSkip">Not sure yet? Skip this: you can pick a goal any time from the dashboard.</button></p>`;
}

// ---------- Onboarding: what the goal needs ----------
/** True when this goal has something to ask for (lifts or skills). Without a goal the step asks for experience and all three lifts. */
export function onboardingNeedsAnything(o) {
  const goal = GL.normalizePursuitGoal(o.pursuit);
  if (!goal) return true;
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
    return `<h2>💪 A bit about your training</h2><p class="muted">No goal yet, so we'll build a balanced program. How long have you trained consistently? This sets exercise count, sets per exercise and how hard the program pushes.</p>
    <div class="cards2">${experienceOptions.map(([v, , years, i], k) => `<button class="goal ${o.experience === v ? "on" : ""}" style="--c:${["var(--green)", "var(--blue)", "var(--purple)", "var(--orange)"][k]}" data-act="obExperience" data-v="${v}"><span>${i}</span><b>${v}</b><small>${years}</small></button>`).join("")}</div>
    <p><b>What weight can you lift for 5 reps?</b> <small class="muted">Optional</small></p>${fields}
    <p class="hint">💡 Not sure? Leave any empty: your first session of that lift sets the baseline.</p>`;
  }
  const g = GL.goalById(goal.id), lvl = GL.levelById(goal.level);
  return `<h2>📍 Details for your goal</h2><p class="muted">${esc(g.icon)} <b>${esc(g.name)} · ${esc(lvl.name)}</b> measures the items below, so these are the only strength questions we'll ask.</p>
  ${lifts.length ? `<p><b>What weight can you lift for 5 reps?</b> <small class="muted">Optional</small></p>${fields}
  <p class="hint">💡 Not sure? Leave any empty: your first session of that lift sets the baseline, and the goal measures it from what you log.</p>` : ""}
  ${skills.length ? `<h3 class="gear-group">Bodyweight skills: tick what you can do</h3>${skillChips(skills, o.skills || [], "obSkill")}
  <p class="caption">Leave them all empty if you can't do any yet. Your program practises the next step toward each one.</p>` : ""}`;
}

// ---------- Dashboard / Goals page: pick a goal, then finish what it needs ----------
function needsCard(t, { dismissable }) {
  const goal = currentGoal(t);
  if (!goal) return "";
  const answers = PG.normalizeAnswers(t.programming || {});
  const m = GL.missingForGoal(goal, { profile: t.profile, answers, sessions: t.sessions });
  if (!m.any || (dismissable && t.needsDismissed === `${goal.id}:${goal.level}`)) return "";
  const g = GL.goalById(goal.id), u = unit(), picked = ui.needSkills ?? answers.skills;
  return `<section class="card goal-needs"><h3>📍 Finish setting up for ${esc(g.name)}</h3>
  <p class="muted">Your goal measures these, and we don't have them yet. Fill in what you know; leave the rest empty and your logged training will fill it in.</p>
  ${m.lifts.map(l => `<label class="field">${esc(l.label)} 5-rep max (${u})<input name="need-${l.field}" data-input="needVal" data-field="${l.field}" inputmode="decimal" placeholder="Not sure" value="${esc(ui.needVals?.[l.field] ?? "")}"></label>`).join("")}
  ${m.skills.length ? `<h3 class="gear-group">Bodyweight skills: tick what you can do</h3>${skillChips(m.skills, picked, "needSkill")}` : ""}
  <p class="caption">Saving rebuilds your program with these, keeping your mesocycle week.</p>
  <div class="row-end">${dismissable ? `<button class="btn" data-act="needDismiss">Not now</button>` : ""}<button class="btn primary" data-act="needSave">Save</button></div></section>`;
}
/** Goals page: the follow-up for the current goal. */
export const goalNeedsCard = t => needsCard(t, { dismissable: false });
/** Dashboard: no goal yet → "Pick your goal"; a goal with missing details → the follow-up card. */
export function goalPromptCard() {
  const t = T();
  if (currentGoal(t)) return needsCard(t, { dismissable: true });
  return `<section class="card banner goal-prompt"><div><b>🎯 Pick your goal</b><small>Your goal comes first: it shapes your program and what we track. Running, strength, CrossFit, hiking, sport and more, each at four levels.</small></div><button class="btn primary" data-act="tab" data-tab="goals">Pick a goal</button></section>`;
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
  },
  obGoalChange() { const o = ui.onboarding; if (!o) return; o.pursuit = null; resetTree(); render(); },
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
    note("Saved. Your program now uses these.");
  },
});
globalThis.__inputs = Object.assign(globalThis.__inputs || {}, {
  needVal(el) { (ui.needVals ||= {})[el.dataset.field] = el.value; },
});
