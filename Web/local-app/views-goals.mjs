// views-goals.mjs — the Goals section: a tree. Pick a category (Running), then a branch (Distance running,
// Short track running…), then a goal (Marathon), then one of four levels (Beginner, Intermediate, Advanced,
// Competitor). The app measures where you are now against what that goal at that level demands and trains
// you toward it. Picking re-derives the program and mesocycle from the goal (goals.mjs); the mesocycle week
// is kept — the new direction applies from today. No coach chat, no manual mesocycle controls. The
// assessment re-measures from logged data on every render. The tree itself lives in goal-catalog.mjs.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { icon as I } from "./icons.mjs";
import { thinking, STEPS } from "./thinking.mjs";
import { saveAnswersToAccount, ui, persist, T, esc, note, actions, render, unit, val } from "./core.mjs";
import * as PM from "./program-model.mjs";
import * as PG from "./program-generator.mjs";
import * as GL from "./goals.mjs";
import { STYLES } from "./goal-plan.mjs";
import { nutritionGoalSection, nutritionGoalCard } from "./views-nutrition.mjs";
import { toDisplay } from "./tools.mjs";

const title = t => `<h1 class="page-title">${esc(t)}</h1>`;
/** How levels work, in plain words (shown wherever a goal is started). */
export const LEVEL_RULE = "Everyone starts at level 1 (Beginner). Meet every benchmark for your level and you level up: a celebration pops up, and your program steps up at the end of your current mesocycle.";
const currentGoal = t => PG.measuredGoal(PG.normalizeAnswers(t.programming || {}));
/** The player's own mix in a line: "Build muscle 100%, Metcons, Olympic lifts". */
export function mixText(a) {
  const w = PG.priorityWeights(a.priorities, a.priorityPercents), off = new Set(a.pctOff || []);
  const parts = a.priorities.filter(id => !off.has(id) && Math.round((w[id] || 0) * 100) > 0).map(id => `${PG.PRIORITIES.find(x => x.id === id)?.label || id} ${Math.round(w[id] * 100)}%`);
  return [...parts.slice(0, 4), ...(a.styles || []).map(id => STYLES.find(x => x[0] === id)?.[1]).filter(Boolean)].join(", ");
}
const goalMode = t => PG.normalizeAnswers(t.programming || {}).priorityMode === "custom" ? "tracked" : "pursuit";
const fmtLb = lb => `${Math.round(toDisplay(lb, unit()))} ${unit()}`;
function fmtValue(b, v) {
  if (v == null) return "—";
  if (b.kind === "lift") return fmtLb(v);
  if (b.kind === "pace") return String(v);
  if (b.kind === "skill") return String(v);
  return `${v} ${b.unit}`;
}
function statusChip(b) {
  return b.informational ? `<span class="tag">Guide only</span>`
    : b.status === "met" ? `<span class="tag green">${I("check")} Met</span>`
    : b.status === "progress" ? `<span class="tag">In progress</span>` : `<span class="tag" title="Not measured yet">Not yet</span>`;
}
function assessmentHtml(a) {
  if (!a) return "";
  const met = a.scored.filter(b => b.status === "met").length;
  return `<section class="card"><h3>${I("pin")} Where you stand</h3>
  <p class="muted">${met} of ${a.scored.length} benchmarks met · ${Math.round(a.progress * 100)}% of the way on the ones we can measure.</p>
  <div class="table-wrap"><table class="meso-table"><thead><tr><th scope="col">Benchmark</th><th scope="col">Target</th><th scope="col">You</th><th scope="col"></th></tr></thead><tbody>
  ${a.benchmarks.map(b => `<tr><th scope="row">${esc(b.label)}</th><td>${b.target == null ? "—" : esc(b.targetText || fmtValue(b, b.target))}</td><td>${b.current == null ? "—" : esc(b.currentText ?? fmtValue(b, b.current))}</td><td>${statusChip(b)}</td></tr>${b.note ? `<tr><td colspan="4"><small class="muted">${esc(b.note)}</small></td></tr>` : ""}`).join("")}
  </tbody></table></div></section>
  <section class="card"><h3>${I("map")} The path</h3>
  ${a.milestones.map(m => `<p>${I(m.done ? "check" : "circle")} <b>${esc(m.name)}</b> — ${esc(m.blurb)}${!m.done && m.next ? `<br><small class="muted">${m.more} more to go, closest first: ${esc(m.next)}</small>` : ""}</p>`).join("")}
  </section>`;
}

// ---------- The tree: breadcrumb, branch cards, level cards ----------
export const pathNodes = () => (ui.goalPath || []).map(GL.nodeById).filter(Boolean);
export function crumbs(nodes) {
  const parts = [`<button class="btn link" data-act="goalGo" data-i="-1">All goals</button>`];
  nodes.forEach((n, i) => parts.push(i === nodes.length - 1 ? `<b>${esc(n.icon)} ${esc(n.name)}</b>` : `<button class="btn link" data-act="goalGo" data-i="${i}">${esc(n.icon)} ${esc(n.name)}</button>`));
  return `<nav class="caption" aria-label="Goal path">${parts.join(" › ")}</nav>`;
}
export function nodeCards(parentId, current) {
  return `<div class="cards2">${GL.childrenOf(parentId).map(n => {
    const leaf = !GL.isBranch(n), isCurrent = leaf && current?.id === n.id;
    const meta = leaf ? "Choose a level" : `${GL.goalCount(n.id)} goals`;
    return `<button class="goal" style="--c:var(--amber)" data-act="goalOpen" data-id="${n.id}"><span>${esc(n.icon)}</span><b>${esc(n.name)}</b><small>${esc(n.blurb)}</small>${isCurrent ? `<small><b>Current goal · ${esc(GL.levelById(current.level)?.name || "")}</b></small>` : `<small class="muted">${meta} ${I("chevron", { cls: "ico-sm" })}</small>`}</button>`;
  }).join("")}</div>`;
}
export function levelCards(goal, current, chosen) {
  return `<div class="cards2">${GL.LEVELS.map(l => {
    const isCurrent = current?.id === goal.id && current.level === l.id;
    return `<button class="goal ${chosen === l.id ? "on" : ""}" style="--c:var(--amber)" data-act="goalLevel" data-level="${l.id}"><span>${l.icon}</span><b>${esc(l.name)}</b><small>${esc(l.blurb)}</small>${goal.levelNotes?.[l.id] ? `<small>${esc(goal.levelNotes[l.id])}</small>` : ""}<small class="muted">${GL.benchmarksFor(goal.id, l.id).filter(b => !b.informational).length} benchmarks</small>${isCurrent ? `<small><b>Current level</b></small>` : ""}</button>`;
  }).join("")}</div>`;
}
/** The goal-time field and its caption for a race goal. `time` is the text in the field. */
export function raceField(goal, time) {
  const race = GL.RACES[goal.time], secs = GL.parseGoalTime(time || "", race), pace = secs ? GL.paceFor(secs, race) : null;
  return `<label class="field">Goal time for the ${esc(race.label)} (optional)<input name="goalTime" value="${esc(time || "")}" placeholder="${esc(race.example)}" data-change="goalTime" inputmode="numeric" aria-label="${esc(race.label)} goal time"></label>
  <p class="caption">${race.parts === "ms" ? "Minutes:seconds, like 25:00." : "Hours:minutes:seconds, like 3:30:00."} Between ${GL.formatGoalTime(race.min)} and ${GL.formatGoalTime(race.max)}.${pace ? ` Required pace ${pace.perMileText} (${pace.perKmText}).` : " Leave it empty to train toward the level without a time."}${goal.time === "marathon" && secs ? ` Your weekly volume target comes from it: about ${GL.marathonWeeklyMinutes(secs)} running minutes a week.` : ""}</p>`;
}
/** Read the goal time the player typed for a race goal: { secs } (maybe none), or { error } if it isn't a valid time. */
export function readGoalTime(goal) {
  if (!goal.time) return {};
  const race = GL.RACES[goal.time], text = String(val("goalTime") || ui.goalTime || "").trim();
  if (!text) return {};
  const secs = GL.parseGoalTime(text, race);
  return secs ? { secs } : { error: `Enter a goal time like ${race.example} (between ${GL.formatGoalTime(race.min)} and ${GL.formatGoalTime(race.max)}), or leave it empty.` };
}
function pickPanel(t, goal, level) {
  const lvl = GL.levelById(level);
  if (!goal || !lvl) return "";
  const cur = currentGoal(t), race = goal.time ? GL.RACES[goal.time] : null;
  const time = race ? (ui.goalTime ?? (cur?.id === goal.id && cur.goalTimeSecs ? GL.formatGoalTime(cur.goalTimeSecs) : "")) : null;
  const secs = race ? GL.parseGoalTime(time || "", race) : null;
  const answers = PG.normalizeAnswers(t.programming || {});
  const a = GL.assessGoal(goal.id, { level, profile: t.profile, sessions: t.sessions, answers, goalTimeSecs: secs });
  const derived = GL.applyGoalToAnswers(PG.normalizeAnswers(t.programming || PM.answersFor(t, {}).answers), { id: goal.id, level, ...(secs ? { goalTimeSecs: secs } : {}) });
  const top = derived.priorities.slice(0, 3).map(p => PG.PRIORITIES.find(x => x.id === p)?.label || p);
  const same = cur?.id === goal.id && cur.level === level;
  const customMode = answers.priorityMode === "custom";
  return `<section class="card"><h3>${esc(goal.icon)} ${esc(goal.name)} · ${esc(lvl.name)}</h3>
  <p class="muted">${esc(goal.blurb)}</p>
  ${race ? raceField(goal, time) : ""}
  ${assessmentHtml(a)}
  ${customMode ? "" : `<p class="caption">Your program will focus on ${top.map(esc).join(", ")}. You keep your place in it.</p>`}
  ${customMode ? `<p class="caption">Your program is rebuilt for it and will focus on ${top.map(esc).join(", ")}. Your own mix (${esc(mixText(answers))}) is saved, and you can go back to it in Build Your Program.</p>
  <button class="btn primary wide" data-act="goalPick" data-id="${goal.id}" data-level="${level}">Make this my goal</button>
  <p class="caption">Or keep training by your own mix and only measure yourself against this goal. <button class="btn link" data-act="goalTrack" data-id="${goal.id}" data-level="${level}">Only track its benchmarks</button></p>` : `<button class="btn primary wide" data-act="goalPick" data-id="${goal.id}" data-level="${level}">${same ? "Keep this goal" : `Start this goal at level 1 (${esc(lvl.name)})`}</button>`}</section>`;
}
function browseHtml(t, current) {
  const nodes = pathNodes(), last = nodes[nodes.length - 1];
  const crumb = nodes.length ? crumbs(nodes) : "";
  if (!last) return `<section class="card"><h2>Choose a goal</h2><p class="muted">Start with what you want to get good at.</p>${nodeCards(null, current)}</section>`;
  if (GL.isBranch(last)) return `<section class="card">${crumb}<h2>${esc(last.icon)} ${esc(last.name)}</h2><p class="muted">${esc(last.blurb)}</p>${nodeCards(last.id, current)}</section>`;
  if (current?.id === last.id) return `<section class="card">${crumb}<h2>${esc(last.icon)} ${esc(last.name)}</h2><p class="muted">This is your current goal.</p><div class="row-end"><button class="btn" data-act="goalBrowseOff">Back to my goal</button></div></section>`;
  return `<section class="card">${crumb}<h2>${esc(last.icon)} ${esc(last.name)}</h2><p class="muted">${esc(last.blurb)}</p><p class="caption">${esc(LEVEL_RULE)}</p></section>${pickPanel(t, last, "beginner")}`;
}
function currentCard(goal, pos, mode) {
  const g = GL.goalById(goal.id), lvl = GL.levelById(goal.level);
  const where = GL.pathTo(goal.id).slice(0, -1).map(n => esc(n.name)).join(" › ");
  return `<section class="card"><div class="row-between"><div><h2>${esc(g.icon)} ${esc(g.name)} · ${esc(lvl.name)}</h2><small class="muted">${where ? `${where} · ` : ""}${mode === "tracked" ? "Tracking only" : "Your goal"}${goal.goalTimeSecs ? ` · goal time ${GL.formatGoalTime(goal.goalTimeSecs)}` : ""}${pos ? ` · mesocycle week ${pos.week} of ${pos.total}` : ""}</small></div></div>
  <p class="muted">${esc(g.blurb)}</p>${g.levelNotes?.[goal.level] ? `<p class="caption">${esc(g.levelNotes[goal.level])}</p>` : ""}
  <p class="caption"><b>Level ${GL.LEVEL_IDS.indexOf(goal.level) + 1} of ${GL.LEVELS.length}.</b> ${goal.level === "competitor" ? "That's the top level." : "Meet every benchmark below to level up."}${goal.programLevel ? ` Your program steps up to ${esc(lvl.name)} when this mesocycle ends.` : ""}</p>
  ${g.time ? `<p class="caption">Set a race date in Build Your Program to add a peak week.</p>` : ""}
  <div class="row-end"><button class="btn" data-act="goalSetupOpen">Review my details</button><button class="btn" data-act="goalBrowse" data-mode="all">Pick a different goal</button><button class="btn danger" data-act="goalClear">Clear goal</button></div></section>`;
}
/** `top` is extra html shown above the current goal (the "finish setting up" card from views-goal-setup.mjs). */
// 7.63.0: a player who sets their own priorities has no active goal; picking one here switches back to "Follow my goal".
function customNote(t) {
  const a = PG.normalizeAnswers(t.programming || {});
  if (a.priorityMode !== "custom") return "";
  if (a.trackedGoal && GL.goalById(a.trackedGoal.id)) {
    const g = GL.goalById(a.trackedGoal.id);
    return `<section class="card banner"><div><b>${I("grip")} Tracking ${esc(g.icon)} ${esc(g.name)} for benchmarks</b><small>Tracking only: your program is not built for ${esc(g.name)}. It follows your own mix: ${esc(mixText(a))}.</small></div><div class="row-end"><button class="btn primary" data-act="goalPick" data-id="${g.id}" data-level="${a.trackedGoal.level}">Build my program for ${esc(g.name)}</button><button class="btn" data-act="goalStopTrack">Stop tracking</button></div></section>`;
  }
  const parked = a.parkedGoal && GL.goalById(a.parkedGoal.id);
  return `<section class="card banner"><div><b>${I("grip")} You set your own priorities</b><small>Track a goal below to see its benchmarks and levels.</small></div>${parked ? `<div class="row-end"><button class="btn primary" data-act="goalFollowParked">Follow ${esc(parked.name)}</button></div>` : ""}</section>`;
}
export function goalsView(top = "") {
  const t = T(), goal = currentGoal(t), mode = goalMode(t);
  const pos = PM.mesoPosition(t);
  const browse = !goal || ui.goalBrowse;
  return `<div class="page">${title("Goals")}
  ${goal && !browse ? "" : `<p class="muted">Pick what you want to be able to do.</p>`}
  ${customNote(t)}
  ${goal && !browse ? `${currentCard(goal, pos, mode)}${top}
  ${assessmentHtml(GL.assessGoal(goal.id, { level: goal.level, profile: t.profile, sessions: t.sessions, answers: PG.normalizeAnswers(t.programming || {}), goalTimeSecs: goal.goalTimeSecs || null }))}
`
  : `${goal ? `<div class="row-end"><button class="btn" data-act="goalBrowseOff">Back to my goal</button></div>` : ""}${browseHtml(t, goal)}`}
  ${nutritionGoalCard()}
  ${nutritionGoalSection()}
  <p class="caption">${esc(GL.GOAL_HONESTY)}</p></div>`;
}
/** A goal change rebuilds the program; an open builder draft would still name the old goal and write it
 *  back on save, so the draft is re-cloned from the fresh answers whenever one is open. */
export function syncBuilderDraft(t) {
  if (ui.sheet && (ui.sheet.name === "builder" || ui.sheet.name === "reprogramMix") && ui.sheet.a) {
    ui.sheet.a = structuredClone(PG.normalizeAnswers(t.programming || {}));
  }
}
function applyGoal(t, goal) {
  const before = t.customProgram;
  const a = PG.normalizeAnswers(t.programming || PM.answersFor(t, {}).answers);
  const program = PM.buildFromAnswers(t, GL.applyGoalToAnswers(a, goal), Date.now(), { continueMeso: true });
  t.lastRebuild = { at: Date.now(), changes: PM.explainChanges(before, program) };
  ui.goalBrowse = false; ui.goalPath = []; ui.goalLevel = null; ui.goalTime = undefined; ui.needVals = null; ui.needSkills = undefined;
  syncBuilderDraft(t);
  persist(); saveAnswersToAccount(); ui.tab = "goals"; render();
  thinking(goal ? `Programming for ${GL.goalById(goal.id).name}` : "Building your program", { steps: goal ? STEPS.goal : STEPS.build });
  const pos = PM.mesoPosition(t);
  return pos;
}
/** Open a node: the browse path becomes the path to it. Opening your current goal shows its level and time. */
function open(id) {
  const n = GL.nodeById(id);
  if (!n) return;
  ui.goalPath = GL.pathTo(id).map(x => x.id);
  ui.goalLevel = null; ui.goalTime = undefined;
  const cur = currentGoal(T());
  if (!GL.isBranch(n) && cur?.id === id) ui.goalTime = cur.goalTimeSecs ? GL.formatGoalTime(cur.goalTimeSecs) : undefined;
}
Object.assign(actions, {
  goalOpen(el) { open(el.dataset.id); render(); },
  goalGo(el) { const i = Number(el.dataset.i); ui.goalPath = i < 0 ? [] : (ui.goalPath || []).slice(0, i + 1); ui.goalLevel = null; ui.goalTime = undefined; render(); },
  goalLevel(el) { ui.goalLevel = GL.levelById(el.dataset.level)?.id || null; render(); },
  goalBrowse(el) {
    const cur = currentGoal(T());
    ui.goalBrowse = true;
    if (el?.dataset?.mode === "level" && cur) open(cur.id); else { ui.goalPath = []; ui.goalLevel = null; ui.goalTime = undefined; }
    render();
  },
  goalBrowseOff() { ui.goalBrowse = false; ui.goalPath = []; ui.goalLevel = null; ui.goalTime = undefined; render(); },
  goalPick(el) {
    const t = T(), g = GL.goalById(el.dataset.id);
    // Every new goal starts at level 1 (the button says so): switching goals never silently does nothing.
    const lvl = currentGoal(t)?.id !== el.dataset.id ? GL.levelById(GL.LEVEL_IDS[0]) : GL.levelById(el.dataset.level);
    if (!g || !lvl) return;
    clearTimeout(goalTimer);
    const goal = { id: g.id, level: lvl.id }, tm = readGoalTime(g);
    if (tm.error) return note(tm.error);
    if (tm.secs) goal.goalTimeSecs = tm.secs;
    const pos = applyGoal(t, goal);
    // The follow-up questions (views-goal-setup.mjs) open pre-filled with what we already know; they say the goal is set.
    if (actions.goalSetupOpen) actions.goalSetupOpen();
    else note(`Goal set: ${g.name}, ${lvl.name}. Your program now trains toward it; mesocycle continues at week ${pos?.week ?? 1}.`);
  },
  // The Program page banners (views-programming.mjs): drop one level, or choose another goal. Your saved answers are untouched.
  goalStepDown() {
    const t = T(), cur = currentGoal(t), prev = cur && GL.LEVEL_IDS[GL.LEVEL_IDS.indexOf(cur.level) - 1];
    if (!cur || !prev) return;
    const goal = { id: cur.id, level: prev };
    if (cur.goalTimeSecs) goal.goalTimeSecs = cur.goalTimeSecs;
    const pos = applyGoal(t, goal);
    ui.tab = "programs";
    note(`Stepped down to ${GL.levelById(prev).name}. Mesocycle continues at week ${pos?.week ?? 1}.`);
    render();
  },
  goalTrack(el) {
    const t = T(), g = GL.goalById(el.dataset.id), lvl = GL.levelById(el.dataset.level);
    if (!g || !lvl) return;
    if (lvl.id !== GL.LEVEL_IDS[0]) return; // tracking a goal starts at level 1, like following one
    const tm = readGoalTime(g);
    if (tm.error) return note(tm.error);
    const goal = { id: g.id, level: lvl.id };
    if (tm.secs) goal.goalTimeSecs = tm.secs;
    const before = t.customProgram;
    const a = GL.trackGoalInAnswers(PG.normalizeAnswers(t.programming || PM.answersFor(t, {}).answers), goal);
    const program = PM.buildFromAnswers(t, a, Date.now(), { continueMeso: true });
    t.lastRebuild = { at: Date.now(), changes: PM.explainChanges(before, program) };
    ui.goalBrowse = false; ui.goalPath = []; ui.goalLevel = null; ui.goalTime = undefined;
    syncBuilderDraft(t);
    persist(); saveAnswersToAccount(); ui.tab = "goals"; render();
    note(`Tracking ${g.name} for benchmarks. Your own mix still sets the program.`);
    thinking(`Setting your goal: ${g.name}`, { steps: STEPS.goal });
  },
  goalStopTrack() {
    const t = T(), a = PG.normalizeAnswers(t.programming || {});
    if (a.priorityMode !== "custom" || !a.trackedGoal) return;
    a.trackedGoal = null;
    const before = t.customProgram;
    const program = PM.buildFromAnswers(t, a, Date.now(), { continueMeso: true });
    t.lastRebuild = { at: Date.now(), changes: PM.explainChanges(before, program) };
    syncBuilderDraft(t);
    persist(); saveAnswersToAccount(); render();
    note("Stopped tracking. Your priorities are untouched.");
    thinking("Updating your program");
  },
  goalFollowParked() {
    const t = T(), a = GL.setPriorityMode(PG.normalizeAnswers(t.programming || PM.answersFor(t, {}).answers), "goal");
    if (!a.pursuitGoal) return;
    PM.buildFromAnswers(t, a, Date.now(), { continueMeso: true });
    syncBuilderDraft(t);
    persist(); saveAnswersToAccount(); render(); note(`Following ${GL.goalById(a.pursuitGoal.id).name} again: your program was rebuilt and the mesocycle continues.`);
    thinking(`Programming for ${GL.goalById(a.pursuitGoal.id).name}`, { steps: STEPS.goal });
  },
  goalChange() { ui.tab = "goals"; if (actions.goalBrowse) actions.goalBrowse({ dataset: { mode: "all" } }); else render(); },
  goalClear() {
    const t = T();
    const a = PG.normalizeAnswers(t.programming || {});
    if (a.priorityMode === "custom") { a.trackedGoal = null; t.programming = a; }
    const pos = applyGoal(t, null);
    note(`Pursuit goal cleared. Your program keeps its current priorities; mesocycle continues at week ${pos?.week ?? 1}.`);
  },
});
// Committing the goal-time field (blur) must not re-render at once: if the player went straight from the field
// to "Pick this goal", the re-render would replace the button before the tap lands and the tap would be lost.
let goalTimer = 0;
globalThis.__changes = Object.assign(globalThis.__changes || {}, {
  goalTime(el) { ui.goalTime = el.value; clearTimeout(goalTimer); goalTimer = setTimeout(render, 400); },
});

/** Level status for every goal the player has pursued (profile sheet, and the public card via `cardGoalLevels`). */
export function goalLevelsSection(answers, isPublic) {
  const list = GL.goalLevelList(answers);
  if (!list.length) return `<section class="form"><h3>Goal levels</h3><p class="caption">No goal yet. Pick one on the Goals tab and your level in it shows here.</p></section>`;
  return `<section class="form" data-goal-levels><h3>Goal levels</h3>
  ${list.map(g => `<div class="row-between"><span>${esc(g.icon)} <b>${esc(g.name)}</b>${g.current ? " <small>(current)</small>" : ""}</span><span>Level ${g.levelNumber} of 4 · ${esc(g.levelName)}</span></div>`).join("")}
  <p class="caption">${isPublic ? "Shown on your public profile." : "Hidden: your profile is private."} Change that under Privacy below.</p></section>`;
}
/** [[goalId, level 1-4], ...] for the public player card, or undefined when the profile is private. */
export function cardGoalLevels(answers, isPublic) {
  if (!isPublic) return undefined;
  const list = GL.goalLevelList(answers);
  return list.length ? list.map(g => [g.id, g.levelNumber]) : undefined;
}
/** Goals from someone else's card: "Marathon L2 · Back squat L1". Unknown ids are skipped. */
export function cardGoalChips(gl) {
  return (Array.isArray(gl) ? gl.filter(Array.isArray).slice(0, 40) : []).map(([id, n]) => { const g = GL.goalById(id), lv = GL.LEVELS?.[Number(n) - 1]; return g && lv ? `${esc(g.icon)} ${esc(g.name)} L${Number(n)} (${esc(lv.name)})` : ""; }).filter(Boolean);
}
