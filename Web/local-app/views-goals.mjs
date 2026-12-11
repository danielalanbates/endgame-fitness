// views-goals.mjs — the Goals section: pick a pursuit goal and the app guides you from where you are
// now to that goal. Picking a goal re-derives the program and mesocycle from the goal (goals.mjs);
// the mesocycle week is kept — the new direction applies from today. No coach chat, no manual
// mesocycle controls. Assessment re-measures from logged data on every render.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { saveAnswersToAccount, ui, persist, T, esc, note, actions, render, unit, val } from "./core.mjs";
import * as PM from "./program-model.mjs";
import * as PG from "./program-generator.mjs";
import * as GL from "./goals.mjs";
import { toDisplay } from "./tools.mjs";

const title = t => `<h1 class="page-title">${esc(t)}</h1>`;
const currentGoal = t => PG.normalizeAnswers(t.programming || {}).pursuitGoal;
const fmtLb = lb => `${Math.round(toDisplay(lb, unit()))} ${unit()}`;
function fmtValue(b, v) {
  if (v == null) return "—";
  if (b.kind === "lift") return fmtLb(v);
  if (b.kind === "pace") return String(v);
  if (b.kind === "skill") return String(v);
  return `${v} ${b.unit}`;
}
function statusChip(b) {
  return b.status === "met" ? `<span class="tag green">✓ Met</span>`
    : b.status === "progress" ? `<span class="tag">In progress</span>` : `<span class="tag">Not measured yet</span>`;
}
function assessmentHtml(a) {
  if (!a) return "";
  const met = a.benchmarks.filter(b => b.status === "met").length;
  return `<section class="card"><h3>📍 Where you stand</h3>
  <p class="muted">${met} of ${a.benchmarks.length} benchmarks met · ${Math.round(a.progress * 100)}% of the way on the ones we can measure.</p>
  <div class="table-wrap"><table class="meso-table"><thead><tr><th scope="col">Benchmark</th><th scope="col">Target</th><th scope="col">You</th><th scope="col"></th></tr></thead><tbody>
  ${a.benchmarks.map(b => `<tr><th scope="row">${esc(b.label)}</th><td>${b.target == null ? "—" : esc(b.targetText || fmtValue(b, b.target))}</td><td>${b.current == null ? "—" : esc(b.currentText ?? fmtValue(b, b.current))}</td><td>${statusChip(b)}</td></tr>${b.note ? `<tr><td colspan="4"><small class="muted">${esc(b.note)}</small></td></tr>` : ""}`).join("")}
  </tbody></table></div></section>
  <section class="card"><h3>🗺️ The path</h3>
  ${a.milestones.map(m => `<p>${m.done ? "✅" : "○"} <b>${esc(m.name)}</b> — ${esc(m.blurb)}${!m.done && m.next ? `<br><small class="muted">Next: ${esc(m.next)}</small>` : ""}</p>`).join("")}
  <p class="caption">Milestones re-measure every time you log training. Hit a benchmark and the next one lights up; the program keeps adapting as you do.</p></section>`;
}
function goalCards(currentId, previewId) {
  return `<div class="cards2">${GL.PURSUIT_GOALS.map(g => `<button class="goal ${previewId === g.id ? "on" : ""}" style="--c:var(--amber)" data-act="goalPreview" data-id="${g.id}"><span>${g.icon}</span><b>${g.name}</b><small>${esc(g.blurb)}</small>${currentId === g.id ? `<small><b>Current goal</b></small>` : ""}</button>`).join("")}</div>`;
}
function pickPanel(t, id) {
  const g = GL.goalById(id);
  if (!g) return "";
  const time = g.needsTime ? (ui.goalTime ?? (currentGoal(t)?.id === id ? GL.formatGoalTime(currentGoal(t).marathonTimeSecs) : "")) : null;
  const secs = g.needsTime ? GL.parseGoalTime(time || "") : null;
  const a = GL.assessGoal(id, { profile: t.profile, sessions: t.sessions, answers: PG.normalizeAnswers(t.programming || {}), goalTimeSecs: secs });
  const derived = GL.applyGoalToAnswers(PG.normalizeAnswers(t.programming || PM.answersFor(t, {}).answers), { id, ...(secs ? { marathonTimeSecs: secs } : {}) });
  const top = derived.priorities.slice(0, 3).map(p => PG.PRIORITIES.find(x => x.id === p)?.label || p);
  return `<section class="card"><div class="row-between"><h3>${g.icon} ${esc(g.name)}</h3><button class="btn sm" data-act="goalBrowseOff">Close</button></div>
  <p class="muted">${esc(g.blurb)}</p>
  ${g.needsTime ? `<label class="field">Goal time (h:mm:ss)<input name="goalTime" value="${esc(time || "")}" placeholder="3:30:00" data-change="goalTime" inputmode="numeric" aria-label="Marathon goal time"></label>
  <p class="caption">Between 2:00:00 and 6:00:00. The required pace and weekly volume are worked out from it${secs ? `: ${GL.marathonPace(secs).perMileText} (${GL.marathonPace(secs).perKmText}), about ${GL.marathonWeeklyMinutes(secs)} running minutes a week.` : "."}</p>` : ""}
  ${assessmentHtml(a)}
  <p class="card soft caption"><b>What picking this changes:</b> your program leads with ${top.map(esc).join(" > ")} and the mesocycle follows that direction. Your schedule, equipment and injuries stay as they are. The mesocycle week is kept — the new direction applies from today.</p>
  <button class="btn primary wide" data-act="goalPick" data-id="${g.id}">${currentGoal(t)?.id === id ? "Keep this goal" : "Pick this goal"}</button></section>`;
}
export function goalsView() {
  const t = T(), goal = currentGoal(t);
  const pos = PM.mesoPosition(t);
  const browse = !goal || ui.goalBrowse;
  return `<div class="page">${title("Goals")}
  <p class="muted">Pick a goal to pursue. The app measures where you are now against what it demands, then trains you toward it — the program and mesocycle re-derive automatically, and re-measure as you log training.</p>
  <p class="caption">${esc(GL.GOAL_HONESTY)}</p>
  ${goal && !browse ? `<section class="card"><div class="row-between"><div><h2>${esc(GL.goalById(goal.id)?.icon || "🎯")} ${esc(GL.goalName(goal.id))}</h2><small class="muted">Your pursuit goal${goal.marathonTimeSecs ? ` · goal time ${GL.formatGoalTime(goal.marathonTimeSecs)}` : ""}${pos ? ` · mesocycle week ${pos.week} of ${pos.total}` : ""}</small></div></div>
  <p class="muted">${esc(GL.goalById(goal.id)?.blurb || "")}</p>
  ${goal.id.startsWith("marathon") ? `<p class="caption">Set a race date in Build Your Program and the mesocycle adds a peak week for it.</p>` : ""}
  <div class="row-end"><button class="btn" data-act="goalBrowse">Pick a different goal</button><button class="btn danger" data-act="goalClear">Clear goal</button></div></section>
  ${assessmentHtml(GL.assessGoal(goal.id, { profile: t.profile, sessions: t.sessions, answers: PG.normalizeAnswers(t.programming || {}), goalTimeSecs: goal.marathonTimeSecs || null }))}
  <section class="card"><h3>🧭 What your goal changed</h3><p>${esc(GL.goalDirectionText(goal))}</p></section>`
  : `<section class="card"><h2>Choose a goal</h2>${goalCards(goal?.id, ui.goalPreview)}</section>
  ${ui.goalPreview ? pickPanel(t, ui.goalPreview) : `<p class="muted">Tap a goal to see where you stand against it, and what picking it would change.</p>`}`}
  </div>`;
}
function applyGoal(t, goal) {
  const before = t.customProgram;
  const a = PG.normalizeAnswers(t.programming || PM.answersFor(t, {}).answers);
  const program = PM.buildFromAnswers(t, GL.applyGoalToAnswers(a, goal), Date.now(), { continueMeso: true });
  t.lastRebuild = { at: Date.now(), changes: PM.explainChanges(before, program) };
  ui.goalBrowse = false; ui.goalPreview = null; ui.goalTime = "";
  persist(); saveAnswersToAccount(); ui.tab = "goals"; render();
  const pos = PM.mesoPosition(t);
  return pos;
}
Object.assign(actions, {
  goalPreview(el) { ui.goalPreview = el.dataset.id; if (ui.goalPreview === "marathon-time" && !ui.goalTime) { const g = currentGoal(T()); if (g?.id === "marathon-time") ui.goalTime = GL.formatGoalTime(g.marathonTimeSecs); } render(); },
  goalBrowse() { ui.goalBrowse = true; render(); },
  goalBrowseOff() { ui.goalPreview = null; render(); },
  goalPick(el) {
    const t = T(), g = GL.goalById(el.dataset.id);
    if (!g) return;
    const goal = { id: g.id };
    if (g.needsTime) {
      const secs = GL.parseGoalTime(val("goalTime") || ui.goalTime || "");
      if (!secs) return note("Enter a goal time like 3:30:00 (between 2:00:00 and 6:00:00).");
      goal.marathonTimeSecs = secs;
    }
    const pos = applyGoal(t, goal);
    note(`Goal set: ${g.name}. Your program now trains toward it; mesocycle continues at week ${pos?.week ?? 1}.`);
  },
  goalClear() {
    const t = T();
    const pos = applyGoal(t, null);
    note(`Pursuit goal cleared. Your program keeps its current priorities; mesocycle continues at week ${pos?.week ?? 1}.`);
  },
});
globalThis.__changes = Object.assign(globalThis.__changes || {}, {
  goalTime(el) { ui.goalTime = el.value; render(); },
});
