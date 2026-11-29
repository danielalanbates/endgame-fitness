// views-train.mjs — Workouts, Programs (wizard, quick builder, custom builder), Progress, Mesocycle, Tools.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { store, ui, persist, cur, T, G, unit, now, esc, fmt, plural, note, actions, render, openSheet, closeSheet, val, makeExercise } from "./core.mjs";
import * as L from "./local-game.mjs";
import * as R from "./game-rules.mjs";
import * as P from "./programs.mjs";
import * as X from "./tools.mjs";
import { title, hero, stepper, segmented, volumeOf, setsOf, relTime } from "./app.mjs";

const disp = lb => Math.round(X.toDisplay(lb, unit()) * 10) / 10;
const RECOVERY = "Recovery Session";

// ================= Workouts =================
function schedulePages(t) {
  return t.schedule.map(w => ({ w }));
}
export function workoutsView() {
  const t = T();
  if (t.active) return activeWorkout(t.active);
  const pages = schedulePages(t);
  const today = P.todaysWorkout(t);
  if (ui.browseIdx == null) ui.browseIdx = Math.max(0, pages.findIndex(p => p.w === today));
  const i = Math.min(ui.browseIdx, Math.max(0, pages.length - 1)), page = pages[i];
  return `<div class="page">${title("Workouts")}
  ${!t.schedule.length ? `<section class="card center"><h3>No program yet</h3><p class="muted">Pick or build a program in the Programs tab, or just start logging.</p><button class="btn primary" data-act="tab" data-tab="programs">Browse Programs</button></section>`
    : `<section class="card"><div class="row-between"><button class="btn icon" data-act="browse" data-d="-1" aria-label="Previous workout">◀</button><div class="center"><b>${esc(page.w.workoutType)}</b><br><small>${esc(page.w.dayOfWeek)} ${page.w === today ? `<span class="tag">TODAY</span>` : ""} · ${i + 1} of ${pages.length}</small></div><button class="btn icon" data-act="browse" data-d="1" aria-label="Next workout">▶</button></div>
      <h4>Exercises</h4><ul class="list">${(page.w.plan || page.w.exercises.map(P.parseTarget)).map(p => `<li><span>${esc(p.name)}</span><small>${esc(P.schemeText(p))}</small></li>`).join("")}</ul>${page.w.notes ? `<p class="caption">${esc(page.w.notes)}</p>` : ""}
      <button class="btn primary wide" data-act="startPage" data-i="${i}">Start This Workout</button></section>`}
  <button class="btn big wide" data-act="startEmpty">Start Empty Workout</button>
  ${t.schedule.length ? `<button class="btn wide" data-act="startRecovery">🚶 Start Recovery Session</button>` : ""}</div>`;
}
export function startScheduled(w) {
  const t = T();
  const go = () => {
    const plans = w ? (w.plan || w.exercises.map(P.parseTarget)) : [];
    const exercises = plans.map(p => {
      const ex = makeExercise(p);
      ex.sets = X.plannedSets(ex, t.sessions);
      return ex;
    });
    t.active = { id: crypto.randomUUID(), name: w ? w.workoutType : "Workout", programName: w ? w.workoutType : null, startedAt: Date.now(), exercises, combo: 0, comboKey: null, xp: 0, vol: 0, reps: 0 };
    persist(); ui.tab = "workouts"; render();
  };
  if (t.active) {
    ui.pendingStart = go;
    return openSheet("replaceWorkout", { title: w?.workoutType || "an empty workout" });
  }
  go();
}
function activeWorkout(a) {
  const done = a.exercises.reduce((n, e) => n + e.sets.filter(s => s.completed).length, 0);
  const planned = a.exercises.reduce((n, e) => n + e.sets.length, 0);
  const u = unit();
  return `<div class="page workout"><header class="wk-head"><div><h1 class="page-title">${esc(a.name)}</h1><small>⏱ <span id="elapsed">${elapsed(a.startedAt)}</span> · ${done}/${planned} sets</small> <span class="chip">${fmt(a.xp)} XP est.${a.combo >= 2 ? ` x${a.combo}` : ""}</span></div>
  <div class="row-end"><details class="menu"><summary aria-label="Workout options">⋯</summary><div><button class="danger" data-act="discardWorkout">Discard Workout</button></div></details><button class="btn primary" data-act="finishWorkout">Finish</button></div></header>
  ${ui.rest ? `<div class="restbar"><b id="restLeft">${ui.rest.left}</b>s <span>Rest</span><button class="btn sm" data-act="rest" data-d="-15">−15</button><button class="btn sm" data-act="rest" data-d="15">+15</button><button class="btn sm" data-act="rest" data-d="0">Skip</button></div>` : ""}
  ${!a.exercises.length ? `<p class="muted center">Add your first exercise</p>` : ""}
  ${a.exercises.map((e, ei) => {
    const sug = X.suggestion(e, T().sessions, { unit: u, customRanges: T().customRanges });
    const last = X.lastPerformance(e.key, T().sessions)?.sets || [];
    const timed = e.tracking === "timed";
    return `<section class="card ex"><div class="row-between"><div><b>${esc(e.name)}</b><small>${esc(e.primaryMuscles.join(", "))}</small></div>
      <details class="menu"><summary aria-label="Exercise menu">⋯</summary><div><button data-act="howTo" data-ei="${ei}">How To</button><button data-act="repRange" data-ei="${ei}">Rep Range…</button><button data-act="moveEx" data-ei="${ei}" data-d="-1">Move Up</button><button data-act="moveEx" data-ei="${ei}" data-d="1">Move Down</button><button data-act="removeEx" data-ei="${ei}" class="danger">Remove Exercise</button></div></details></div>
      ${sug ? `<span class="chip hint">${sug.kind === "increaseLoad" ? `Next: ${disp(sug.weightLb)} ${u} × ${sug.targetReps}` : sug.kind === "addReps" ? `Aim for ${sug.targetReps} reps${sug.weightLb ? ` at ${disp(sug.weightLb)} ${u}` : ""}` : "Top of range: make it harder"}</span>` : ""}
      <div class="sets ${timed ? "timed" : ""}"><div class="sethead"><span>SET</span><span>PREVIOUS</span>${timed ? "<span>TIME</span>" : `<span>${e.tracking === "bodyweight" ? "+" + u.toUpperCase() : u.toUpperCase()}</span><span>REPS</span><span>RIR</span>`}<span></span></div>
      ${e.sets.map((s, si) => { const prev = last[si]; return `<div class="setrow ${s.completed ? "done" : ""}"><span>${si + 1}</span><button class="prev" data-act="usePrev" data-ei="${ei}" data-si="${si}">${prev ? (timed ? mmss(prev.durationSecs || 0) : `${disp(prev.weight)}×${prev.reps}`) : "—"}</button>
        ${timed ? `<input inputmode="numeric" value="${mmss(s.durationSecs || 0)}" data-change="setTime" data-ei="${ei}" data-si="${si}" aria-label="Time">`
        : `<input inputmode="decimal" value="${s.weight ? disp(s.weight) : ""}" placeholder="0" data-change="setWeight" data-ei="${ei}" data-si="${si}" aria-label="Weight"><input inputmode="numeric" value="${s.reps || ""}" placeholder="0" data-change="setReps" data-ei="${ei}" data-si="${si}" aria-label="Reps">
        <select data-change="setRir" data-ei="${ei}" data-si="${si}" aria-label="RIR"><option value="">–</option>${[0, 1, 2, 3, 4, 5].map(r => `<option value="${r}" ${s.rir === r ? "selected" : ""}>${r === 0 ? "0 (to failure)" : `${r} in reserve`}</option>`).join("")}</select>`}
        <button class="check" data-act="toggleSet" data-ei="${ei}" data-si="${si}" aria-label="Complete set">${s.completed ? "✓" : ""}</button><button class="del" data-act="deleteSet" data-ei="${ei}" data-si="${si}" aria-label="Delete set">×</button></div>`; }).join("")}</div>
      ${!timed && e.sets.at(-1)?.weight > 0 ? plateHint(e.sets.at(-1).weight) : ""}
      <button class="btn sm" data-act="addSet" data-ei="${ei}">+ Add Set</button></section>`;
  }).join("")}
  <button class="btn wide" data-act="openPicker">+ Add Exercise</button></div>`;
}
function plateHint(lb) {
  const u = unit(), bar = u === "kg" ? 20 : 45, r = X.plateMath(disp(lb), bar, u);
  if (r.underBar) return `<p class="caption">Lighter than the bar.</p>`;
  return `<p class="caption">${disp(lb)} ${u}: ${r.plates.length ? r.plates.join(" + ") + " per side" : "Empty bar."}${r.exact ? "" : " (inexact)"}</p>`;
}
const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const elapsed = t => mmss(Math.floor((Date.now() - t) / 1000));
setInterval(() => { const a = T().active, el = document.getElementById("elapsed"); if (a && el) el.textContent = elapsed(a.startedAt); }, 1000);
function startRest() {
  const s = T().settings; if (!s.autoRest || !s.restSeconds) return;
  clearInterval(ui.restTimer);
  ui.rest = { left: s.restSeconds };
  ui.restTimer = setInterval(() => {
    if (!ui.rest) return clearInterval(ui.restTimer);
    ui.rest.left--;
    const el = document.getElementById("restLeft"); if (el) el.textContent = ui.rest.left;
    if (ui.rest.left <= 0) {
      clearInterval(ui.restTimer); ui.rest = null;
      if (s.vibration) navigator.vibrate?.(200);
      if (s.restSound) try { const c = new AudioContext(), o = c.createOscillator(); o.connect(c.destination); o.start(); o.stop(c.currentTime + 0.2); } catch {}
      render();
    }
  }, 1000);
}
function exSet(el) { const a = T().active; const e = a.exercises[Number(el.dataset.ei)]; return [a, e, e.sets[Number(el.dataset.si)]]; }

function finishSession(a) {
  const t = T();
  const exercises = a.exercises.map(e => ({ ...e, sets: e.sets.filter(s => s.completed) })).filter(e => e.sets.length);
  const lastAt = Math.max(...exercises.flatMap(e => e.sets.map(s => s.completedAt || a.startedAt)));
  const duration = Math.min(6 * 3600, Math.max(60, Math.round((lastAt - a.startedAt) / 1000) + 60));
  const session = { id: a.id, date: new Date(a.startedAt).toISOString(), programName: a.programName || a.name, exercises, duration, completed: true, clientRev: 1, updatedAt: new Date().toISOString() };
  const res = L.applySession(store, cur().id, session);
  session.xpEarned = res.xpGained || 0;
  t.sessions.push(session); t.active = null; ui.rest = null;
  persist();
  openSheet("summary", { session, res });
}

Object.assign(actions, {
  browse(el) { ui.browseIdx = ((ui.browseIdx || 0) + Number(el.dataset.d) + T().schedule.length) % T().schedule.length; render(); },
  startPage(el) { startScheduled(T().schedule[Number(el.dataset.i)]); },
  startEmpty() { startScheduled(null); },
  startRecovery() { startScheduled({ workoutType: RECOVERY, exercises: ["Brisk Walk 20 min", "Mobility Flow 10 min", "Foam Rolling 5 min"], estimatedDuration: 35 }); },
  resumeCurrent() { ui.pendingStart = null; closeSheet(); ui.tab = "workouts"; render(); },
  discardAndStart() { T().active = null; const go = ui.pendingStart; ui.pendingStart = null; ui.sheet = null; go?.(); },
  toggleSet(el) {
    const [a, e, s] = exSet(el);
    s.completed = !s.completed;
    if (s.completed) {
      s.completedAt = Date.now();
      const target = e.sets.find(x => !x.completed)?.reps || e.targetRepMin || s.reps;
      if (s.reps >= target && s.reps > 0) { a.combo = a.comboKey === e.id || a.comboKey == null ? a.combo + 1 : 1; a.comboKey = e.id; } else { a.combo = 0; a.comboKey = null; }
      const gain = e.tracking === "timed" ? 0 : R.setXPEstimate(a.vol, a.reps, s.weight || 0, s.reps || 0);
      a.vol += (s.reps || 0) * (s.weight || 0); a.reps += s.reps || 0; a.xp += gain;
      if (T().settings.xpPopups && gain) note(`+${gain} XP${a.combo >= 2 ? ` · Combo x${a.combo}` : ""}`);
      if (T().settings.vibration) navigator.vibrate?.(30);
      ui.onSetLogged?.(s.weight || 0, s.reps || 0, e.name);
      startRest();
    }
    persist(); render();
  },
  usePrev(el) { const [, e, s] = exSet(el); const p = X.lastPerformance(e.key, T().sessions)?.sets[Number(el.dataset.si)]; if (p) Object.assign(s, { reps: p.reps, weight: p.weight, durationSecs: p.durationSecs }); persist(); render(); },
  deleteSet(el) { const [, e] = exSet(el); e.sets.splice(Number(el.dataset.si), 1); persist(); render(); },
  addSet(el) { const e = T().active.exercises[Number(el.dataset.ei)]; const last = e.sets.at(-1); e.sets.push(last ? { reps: last.reps, weight: last.weight, durationSecs: last.durationSecs, rir: last.rir, completed: false } : { reps: 0, weight: 0, completed: false }); persist(); render(); },
  moveEx(el) { const a = T().active, i = Number(el.dataset.ei), j = i + Number(el.dataset.d); if (j < 0 || j >= a.exercises.length) return; [a.exercises[i], a.exercises[j]] = [a.exercises[j], a.exercises[i]]; persist(); render(); },
  removeEx(el) { T().active.exercises.splice(Number(el.dataset.ei), 1); persist(); render(); },
  howTo(el) { openSheet("howTo", { ei: Number(el.dataset.ei) }); },
  repRange(el) { openSheet("repRange", { ei: Number(el.dataset.ei) }); },
  saveRepRange() { const e = T().active.exercises[ui.sheet.ei]; const lo = Number(val("lo")), hi = Number(val("hi")); T().customRanges[e.key] = [Math.min(lo, hi), Math.max(lo, hi)]; persist(); closeSheet(); },
  defaultRepRange() { const e = T().active.exercises[ui.sheet.ei]; delete T().customRanges[e.key]; persist(); closeSheet(); },
  rest(el) { const d = Number(el.dataset.d); if (!ui.rest) return; if (!d) { ui.rest = null; clearInterval(ui.restTimer); } else ui.rest.left = Math.max(0, ui.rest.left + d); render(); },
  openPicker() { openSheet("picker", { q: "", muscle: "", equipment: "" }); },
  pickExercise(el) {
    const entry = ui.libraryById.get(el.dataset.id);
    const ex = makeExercise(entry ? { name: entry.name, exerciseID: entry.id } : ui.sheet.q.trim());
    ex.sets = X.plannedSets(ex, T().sessions);
    T().active.exercises.push(ex); persist(); closeSheet();
  },
  discardWorkout() {
    const n = T().active.exercises.reduce((c, e) => c + e.sets.filter(s => s.completed).length, 0);
    if (confirm(`Discard this workout?\n\n${n ? `${n} completed set${n === 1 ? "" : "s"} will be deleted. This cannot be undone.` : "Nothing has been logged yet."}`)) { T().active = null; ui.rest = null; persist(); render(); }
  },
  finishWorkout() {
    const a = T().active;
    const done = a.exercises.reduce((n, e) => n + e.sets.filter(s => s.completed).length, 0);
    const open = a.exercises.reduce((n, e) => n + e.sets.filter(s => !s.completed).length, 0);
    if (!done) return alert("Nothing to save yet\n\nNo set is ticked off. Tap the check on each set you did to save it, or discard this workout.");
    if (open && !confirm(`Finish workout?\n\n${open} planned set${open === 1 ? " was" : "s were"} not ticked off and won't be saved.`)) return;
    finishSession(a);
  },
  summaryDone() { const lv = ui.sheet?.res?.levelUp; closeSheet(); if (lv) openSheet("levelup", { level: lv }); },
  sessionDetail(el) { openSheet("session", { id: el.dataset.id }); },
  editSession(el) { const ses = T().sessions.find(x => x.id === el.dataset.id); if (ses) openSheet("editSession", { draft: structuredClone(ses), original: JSON.stringify(ses) }); },
  edAddSet(el) { const d = syncDraft(), e = d.exercises[el.dataset.ei], last = e.sets[e.sets.length - 1]; e.sets.push({ ...(last || { weight: 0, reps: 0, durationSecs: 0 }), id: crypto.randomUUID(), completed: true }); render(); },
  edRemoveSet(el) { const d = syncDraft(); d.exercises[el.dataset.ei].sets.splice(Number(el.dataset.si), 1); render(); },
  edRemoveEx(el) { const d = syncDraft(); d.exercises.splice(Number(el.dataset.ei), 1); render(); },
  edAddEx() { const d = syncDraft(), name = val("edNewEx").trim(); if (!name) return note("Type an exercise name first."); const ex = makeExercise(name); ex.sets = [{ id: crypto.randomUUID(), weight: 0, reps: 0, durationSecs: 0, completed: true }]; d.exercises.push(ex); render(); },
  edSave() {
    const d = syncDraft();
    if (!d.exercises.some(e => e.sets.some(x => x.completed))) {
      if (confirm("No completed sets\n\nA workout needs at least one ticked set. Delete it instead?")) { const t = T(); t.sessions = t.sessions.filter(x => x.id !== d.id); persist(); closeSheet(); }
      return;
    }
    const t = T(), i = t.sessions.findIndex(x => x.id === d.id); if (i < 0) return closeSheet();
    t.sessions[i] = applySessionEdit(t.sessions[i], d); persist(); closeSheet(); note("Workout updated.");
  },
  deleteSession(el) {
    if (!confirm("Delete this workout?")) return;
    const t = T(); t.sessions = t.sessions.filter(s => s.id !== el.dataset.id); persist(); closeSheet();
  },
});
globalThis.__changes = Object.assign(globalThis.__changes || {}, {
  setWeight(el) { const [, , s] = exSet(el); s.weight = Math.max(0, X.fromDisplay(Number(el.value) || 0, unit())); persist(); },
  setReps(el) { const [, , s] = exSet(el); s.reps = Math.max(0, Math.min(100, Math.floor(Number(el.value) || 0))); persist(); },
  setRir(el) { const [, , s] = exSet(el); s.rir = el.value === "" ? undefined : Number(el.value); persist(); },
  setTime(el) { const [, , s] = exSet(el); const [m, sec] = el.value.includes(":") ? el.value.split(":").map(Number) : [0, Number(el.value)]; s.durationSecs = Math.max(0, (m || 0) * 60 + (sec || 0)); persist(); },
});
globalThis.__inputs = Object.assign(globalThis.__inputs || {}, {
  pickerQ(el) { ui.sheet.q = el.value; const list = document.getElementById("pickList"); if (list) list.innerHTML = pickerList(); },
});
function pickerList() {
  const s = ui.sheet, tokens = P.normalizeName(s.q).split(" ").filter(Boolean);
  const all = ui.library.filter(e => (!s.muscle || e.primary.includes(s.muscle)) && (!s.equipment || (e.equipment || "other") === s.equipment) && tokens.every(t => P.normalizeName(e.name).includes(t)));
  return `${s.q.trim() ? `<button class="row-btn" data-act="pickExercise" data-id="">Add “${esc(s.q.trim())}” as a custom exercise</button>` : ""}
  ${all.slice(0, 60).map(e => `<button class="row-btn" data-act="pickExercise" data-id="${esc(e.id)}"><span>${esc(e.name)}</span><small>${esc(e.primary.join(", "))} · ${esc(e.equipment || "other")}</small></button>`).join("")}
  <p class="caption">Showing ${Math.min(60, all.length)} of ${all.length}. Search or filter to narrow it down.</p>`;
}

// ================= Programs =================
export function programsView() {
  const t = T();
  return `<div class="page">${title("Choose Your Program")}
  ${t.schedule.length ? `<div class="banner"><div><b>Current Program: ${esc(t.programName || "Custom Schedule")}</b></div><button class="btn sm" data-act="openCustom" data-edit="1">Edit Program</button><button class="btn sm" data-act="openWizard">Rebuild</button><button class="btn sm danger" data-act="dropProgram">Drop</button></div>` : ""}
  <button class="action-row" style="--g:linear-gradient(90deg,var(--blue),var(--green))" data-act="openWizard"><b>Build Your Program</b><small>Guided setup: days, session length, goal, split and progression</small></button>
  <button class="action-row" style="--g:linear-gradient(90deg,var(--purple),var(--blue))" data-act="openQuick"><b>Quick Program Builder</b><small>Answer three questions and get a ready-made weekly plan</small></button>
  <button class="action-row" style="--g:linear-gradient(90deg,var(--green),var(--orange))" data-act="openCombiner"><b>Combine Programs</b><small>Merge several programs and your priorities into one program with one training cycle</small></button>
  <button class="action-row" style="--g:linear-gradient(90deg,var(--orange),var(--purple))" data-act="openCustom"><b>Create Your Own Workout</b><small>Build your week from scratch, day by day</small></button>
  <h2>Pre-Built Programs</h2><p class="muted">${P.CATALOG.length} programs — pick one that matches your goals</p>
  <div class="pcards">${P.CATALOG.map((p, i) => `<button class="pcard" data-act="pickProgram" data-i="${i}"><span class="emoji">${p.icon}</span>${t.programName === p.name ? `<span class="tag green">Active</span>` : ""}<b>${esc(p.name)}</b><small>${esc(p.description)}</small><div class="tags"><span class="t blue">${p.daysPerWeek}x/week</span><span class="t orange">${esc(p.difficulty)}</span><span class="t purple">${esc(p.goal)}</span></div></button>`).join("")}</div></div>`;
}
function applySchedule(name, schedule, mode = "replace", extra = {}) {
  const t = T();
  if (mode === "append" && t.schedule.length) t.schedule = [...t.schedule, ...schedule];
  else Object.assign(t, { schedule, programName: name, scheduleMode: "weekly", trainingWeekdays: [], rotationIndexed: false, cycleStartDay: new Date().setHours(0, 0, 0, 0), programConfig: null, ...extra });
  persist(); ui.sheet = null; ui.browseIdx = null; ui.tab = "workouts"; render();
}
function confirmReplace(name, schedule, extra) {
  const t = T();
  if (!t.schedule.length) return applySchedule(name, schedule, "replace", extra);
  openSheet("quit", { programName: name, schedule, extra }); // `name` would overwrite the sheet name
}
const wiz = () => (ui.wizard ||= { step: 0, cfg: { ...P.defaultConfig(), ...(T().programConfig || { experience: T().profile?.experienceLevel || "Beginner", goal: T().profile?.primaryGoals?.[0] || "General Fitness", equipment: { "Full Gym": "Full Gym", "Home Gym": "Home Gym", Minimal: "Minimal", Bodyweight: "Bodyweight" }[T().profile?.availableEquipment] || "Full Gym" }) } });
Object.assign(actions, {
  dropProgram() { const t = T(); if (confirm(`Drop ${t.programName || "Custom Schedule"}?\n\nYour schedule is cleared. Logged workouts, PRs and game progress are kept.`)) { Object.assign(t, { schedule: [], programName: null, programConfig: null }); persist(); render(); } },
  pickProgram(el) { const p = P.CATALOG[Number(el.dataset.i)]; confirmReplace(p.name, P.scheduleFromCatalog(p)); },
  quitReplace() { const s = ui.sheet; applySchedule(s.programName, s.schedule, "replace", s.extra); },
  quitAppend() { const s = ui.sheet; applySchedule(s.programName, s.schedule, "append"); },
  openWizard() { ui.wizard = null; wiz(); openSheet("wizard"); },
  wizNext() { const w = wiz(); readWizard(w); if (w.step < 4) { w.step++; render(); } else generate(w); },
  wizBack() { const w = wiz(); readWizard(w); w.step = Math.max(0, w.step - 1); render(); },
  wizDay(el) { const w = wiz(); readWizard(w); const d = el.dataset.d, c = w.cfg; if (c.weekdays.includes(d)) c.weekdays = c.weekdays.filter(x => x !== d); else if (c.weekdays.length < c.daysPerWeek) c.weekdays.push(d); render(); },
  wizInjury(el) { const w = wiz(); readWizard(w); const v = el.dataset.v, c = w.cfg; c.injuries = v === "None" ? [] : c.injuries.includes(v) ? c.injuries.filter(x => x !== v) : [...c.injuries, v]; render(); },
  openQuick() { ui.quick = { step: 0, days: 3, minutes: 60, focus: "Muscle Building" }; openSheet("quick"); },
  quickNext() { readQuick(); if (ui.quick.step < 2) { ui.quick.step++; render(); } else { const q = ui.quick; confirmReplace(`${q.days}-Day ${q.focus}`, P.generateCustomWorkout(q.days, q.minutes, q.focus)); } },
  quickBack() { readQuick(); ui.quick.step = Math.max(0, ui.quick.step - 1); render(); },
  openCustom(el) {
    const t = T(), edit = el.dataset.edit === "1";
    ui.custom = { edit, name: edit ? t.programName || "My Custom Program" : "My Custom Program", days: edit ? t.schedule.map(w => ({ day: w.dayOfWeek.split(" · ")[0], name: w.workoutType, minutes: w.estimatedDuration, exercises: [...w.exercises] })) : [{ day: "Monday", name: "", minutes: 60, exercises: [] }] };
    openSheet("custom");
  },
  customAddDay() { readCustom(); ui.custom.days.push({ day: P.WEEKDAYS[ui.custom.days.length % 7], name: "", minutes: 60, exercises: [] }); render(); },
  customRemoveDay() { readCustom(); if (ui.custom.days.length > 1) ui.custom.days.pop(); render(); },
  customAddEx(el) { readCustom(); const d = ui.custom.days[Number(el.dataset.d)]; const name = (el.dataset.name || val(`cx${el.dataset.d}`)).trim(); if (name) d.exercises.push(name); render(); },
  customRemoveEx(el) { readCustom(); ui.custom.days[Number(el.dataset.d)].exercises.splice(Number(el.dataset.x), 1); render(); },
  customSave() {
    readCustom(); const c = ui.custom;
    if (c.days.some(d => !d.name.trim() || !d.exercises.length)) return note("Give every day a name and at least one exercise.");
    const schedule = c.days.map(d => ({ id: crypto.randomUUID(), dayOfWeek: d.day, workoutType: d.name.trim(), exercises: d.exercises, estimatedDuration: d.minutes, completed: false, plan: d.exercises.map(P.parseTarget) }));
    if (c.edit) { T().schedule = schedule; T().programName = c.name; T().programEditedByUser = true; persist(); closeSheet(); }
    else confirmReplace(c.name.trim() || "My Custom Program", schedule);
  },
});
function readWizard(w) {
  const c = w.cfg, q = n => document.querySelector(`[name="${n}"]`);
  const radio = n => document.querySelector(`[name="${n}"]:checked`)?.value;
  if (w.step === 0) {
    c.scheduleMode = radio("mode") || c.scheduleMode;
    if (q("daysPerWeek")) { c.daysPerWeek = Number(q("daysPerWeek").value); const order = ["Sunday", "Saturday", "Friday", "Thursday", "Wednesday", "Tuesday", "Monday"]; while (c.weekdays.length > c.daysPerWeek) c.weekdays = c.weekdays.filter(d => d !== order.find(o => c.weekdays.includes(o))); }
    if (q("daysOn")) { c.daysOn = Number(q("daysOn").value); c.daysOff = Number(q("daysOff").value); }
    const m = radio("sessionPreset"); c.sessionMinutes = m === "custom" ? Number(q("customMin")?.value || 60) : Number(m || c.sessionMinutes);
  }
  if (w.step === 1) { c.mesocycleWeeks = Number(radio("meso") || c.mesocycleWeeks); c.deload = !!q("deload")?.checked; c.progression = radio("prog") || c.progression; }
  if (w.step === 2) { c.goal = radio("goal") || c.goal; c.experience = radio("exp") || c.experience; }
  if (w.step === 3) { c.equipment = radio("equip") || c.equipment; }
  if (w.step === 4) { c.split = radio("split") || c.split; }
}
function generate(w) {
  const { schedule, split } = P.generateProgram(w.cfg);
  const c = w.cfg;
  const extra = { programConfig: { ...c }, scheduleMode: c.scheduleMode, cycleDaysOn: c.daysOn, cycleDaysOff: c.daysOff, trainingWeekdays: c.scheduleMode === "weekly" ? P.WEEKDAYS.filter(d => c.weekdays.includes(d)) : [],
    rotationIndexed: true, cycleStartDay: new Date().setHours(0, 0, 0, 0), plannerVersion: 3, programEditedByUser: false, mesoPhases: T().mesoPhases || null };
  ui.wizard = null;
  confirmReplace(`${split} Program`, schedule, extra);
}
function readQuick() {
  const q = ui.quick, radio = n => document.querySelector(`[name="${n}"]:checked`)?.value;
  if (q.step === 0) q.days = Number(radio("qdays") || q.days);
  if (q.step === 1) { const m = radio("qmin"); q.minutes = m === "custom" ? Number(val("qcustom") || 60) : Number(m || q.minutes); }
  if (q.step === 2) q.focus = radio("qfocus") || q.focus;
}
function readCustom() {
  const c = ui.custom; if (!document.querySelector('[name="cname"]')) return;
  c.name = val("cname");
  c.days.forEach((d, i) => { d.day = val(`cday${i}`) || d.day; d.name = val(`cwn${i}`); const m = document.querySelector(`[name="cmin${i}"]:checked`)?.value; d.minutes = Number(m || d.minutes); });
}
const SESSION_PRESETS = [[30, "30m"], [45, "45m"], [60, "60m"], [90, "90m"], [120, "2h"]];
function wizardSheet() {
  const w = wiz(), c = w.cfg;
  const dots = `<div class="dots5">${[0, 1, 2, 3, 4].map(i => `<span class="${i <= w.step ? "on" : ""}"></span>`).join("")}</div>`;
  const radioCards = (name, opts, cur) => `<div class="radios">${opts.map(o => { const [v, l, d] = Array.isArray(o) ? o : [o, o]; return `<label class="radio"><input type="radio" name="${name}" value="${esc(v)}" ${v === cur ? "checked" : ""}><span><b>${esc(l)}</b>${d ? `<small>${esc(d)}</small>` : ""}</span></label>`; }).join("")}</div>`;
  let body = "";
  if (w.step === 0) {
    const preset = SESSION_PRESETS.some(([m]) => m === c.sessionMinutes) ? c.sessionMinutes : "custom";
    body = `<section class="card"><h3>📅 Training Days</h3>${segmented("mode", [["weekly", "Weekly"], ["rolling", "Days on / off"]], c.scheduleMode)}
      ${c.scheduleMode === "weekly" ? `<label class="field">Days per week: ${c.daysPerWeek}${stepper("daysPerWeek", c.daysPerWeek, 2, 6)}</label><p>Which days?</p><div class="chips">${P.WEEKDAYS.map(d => `<button class="chip ${c.weekdays.includes(d) ? "on" : ""}" data-act="wizDay" data-d="${d}">${d.slice(0, 3)}</button>`).join("")}</div>`
      : `<label class="field">Days on: ${c.daysOn}${stepper("daysOn", c.daysOn, 1, 7)}</label><label class="field">Days off: ${c.daysOff}${stepper("daysOff", c.daysOff, 1, 7)}</label><p class="caption">Repeats every ${c.daysOn + c.daysOff} days, starting today — not tied to the calendar week.</p><div class="strip">${Array.from({ length: c.daysOn + c.daysOff }, (_, i) => `<span class="${i < c.daysOn ? "on" : ""}">${i < c.daysOn ? "Train" : "Rest"}</span>`).join("")}</div>`}</section>
      <section class="card"><h3>⏰ Session Length</h3>${segmented("sessionPreset", [...SESSION_PRESETS, ["custom", "Custom"]], preset)}<label class="field">Custom: <span>${c.sessionMinutes} min</span>${stepper("customMin", c.sessionMinutes, 15, 120, 5)}</label></section>`;
  }
  if (w.step === 1) body = `<section class="card"><h3>Mesocycle Length</h3>${segmented("meso", [[4, "4 wk"], [6, "6 wk"], [8, "8 wk"], [12, "12 wk"]], c.mesocycleWeeks)}<label class="toggle"><span>End the cycle with a deload week</span><input type="checkbox" name="deload" ${c.deload ? "checked" : ""}></label></section>
    <section class="card"><h3>Progression Style</h3>${radioCards("prog", Object.entries(P.PROGRESSION_STYLES).map(([k, d]) => [k, k, d]), c.progression)}</section>`;
  if (w.step === 2) body = `<section class="card"><h3>Primary Goal</h3>${radioCards("goal", P.GOALS, c.goal)}</section><section class="card"><h3>Experience Check-in</h3>${segmented("exp", [["Beginner", "New"], ["Intermediate", "Mid"], ["Advanced", "Adv"], ["Expert", "Expert"]], c.experience)}</section>`;
  if (w.step === 3) body = `<section class="card"><h3>Equipment</h3>${segmented("equip", P.EQUIPMENT, c.equipment)}</section><section class="card"><h3>Injuries or Limitations</h3><div class="chips">${["Low back", "Shoulder", "Knee"].map(v => `<button class="chip ${c.injuries.includes(v) ? "on" : ""}" data-act="wizInjury" data-v="${v}">${v}</button>`).join("")}<button class="chip ${!c.injuries.length ? "on" : ""}" data-act="wizInjury" data-v="None">None</button></div><p class="caption">Flagged areas get safer substitutions in the generated plan.</p></section>`;
  if (w.step === 4) {
    const days = c.scheduleMode === "weekly" ? c.weekdays.length : c.daysOn;
    const fits = P.SPLITS[c.split].fits;
    body = `<section class="card"><h3>Preferred Split</h3>${radioCards("split", Object.keys(P.SPLITS), c.split)}${!fits.includes(days) ? `<p class="warn">Fits best at ${fits.join(" or ")} days a week. With ${days}, the sessions rotate across weeks.</p>` : ""}</section>
    <section class="card"><h3>Review</h3><div class="kv"><span>Days</span><b>${c.scheduleMode === "weekly" ? c.weekdays.map(d => d.slice(0, 3)).join(", ") : `${c.daysOn} on / ${c.daysOff} off`}</b><span>Sessions</span><b>${c.sessionMinutes} min</b><span>Cycle</span><b>${c.mesocycleWeeks} weeks${c.deload ? " + deload" : ""}</b><span>Goal</span><b>${esc(c.goal)}</b><span>Split</span><b>${esc(c.split === "Smart Advisor" ? `Smart Advisor (${P.resolvedSplit(c)})` : c.split)}</b><span>Progression</span><b>${esc(c.progression)}</b><span>Protecting</span><b>${c.injuries.length ? c.injuries.join(", ") : "None"}</b></div></section>`;
  }
  const disabled = w.step === 0 && c.scheduleMode === "weekly" && !c.weekdays.length;
  return `<div class="sheet-wrap"><div class="sheet"><header><h2>Build Your Program</h2>${dots}<button class="x" data-act="closeSheet" aria-label="Close">✕</button></header>${body}
  <footer class="row-end">${w.step ? `<button class="btn" data-act="wizBack">Back</button>` : ""}<button class="btn primary" data-act="wizNext" ${disabled ? "disabled" : ""}>${w.step === 4 ? "Generate Program" : "Continue"}</button></footer></div></div>`;
}
function quickSheet() {
  const q = ui.quick;
  const bodies = [
    `<h3>How many days per week do you want to train?</h3>${segmented("qdays", [2, 3, 4, 5, 6].map(d => [d, `${d} days`]), q.days)}`,
    `<h3>How long should each session be?</h3>${segmented("qmin", [[30, "30 min"], [45, "45 min"], [60, "60 min"], [90, "90 min"], [120, "2 hours"], ["custom", "Custom"]], [30, 45, 60, 90, 120].includes(q.minutes) ? q.minutes : "custom")}<label class="field">Custom: ${q.minutes} min${stepper("qcustom", q.minutes, 15, 120, 5)}</label>`,
    `<h3>What's your primary focus?</h3>${segmented("qfocus", ["Muscle Building", "Strength", "Fat Loss", "General Fitness", "Athletic Performance"], q.focus)}`,
  ];
  return `<div class="sheet-wrap"><div class="sheet small"><header><h2>Quick Program Builder</h2><div class="dots5">${[0, 1, 2].map(i => `<span class="${i <= q.step ? "on" : ""}"></span>`).join("")}</div><button class="x" data-act="closeSheet">Close</button></header>${bodies[q.step]}
  <footer class="row-end">${q.step ? `<button class="btn" data-act="quickBack">Back</button>` : ""}<button class="btn primary" data-act="quickNext">${q.step === 2 ? "Generate Workout" : "Next"}</button></footer></div></div>`;
}
const QUICK_PICKS = ["Squats", "Bench Press", "Deadlift", "Overhead Press", "Pull-ups", "Barbell Rows", "Lunges", "Leg Press", "Bicep Curls", "Tricep Dips", "Plank", "Lateral Raises", "Romanian Deadlifts", "Calf Raises", "Push-ups"];
function customSheet() {
  const c = ui.custom;
  return `<div class="sheet-wrap"><div class="sheet"><header><button class="btn sm" data-act="closeSheet">Cancel</button><h2>${c.edit ? "Edit Your Program" : "Create Your Own Workout"}</h2></header>
  <label class="field">Program name<input name="cname" value="${esc(c.name)}"></label>
  ${c.days.map((d, i) => `<section class="card"><div class="row2"><label class="field">Day<select name="cday${i}">${P.WEEKDAYS.map(w => `<option ${w === d.day ? "selected" : ""}>${w}</option>`).join("")}</select></label><label class="field">Workout name<input name="cwn${i}" placeholder="Workout name (e.g. Push Day)" value="${esc(d.name)}"></label></div>
    ${segmented(`cmin${i}`, SESSION_PRESETS, d.minutes)}
    <ul class="list">${d.exercises.map((e, x) => `<li><span>• ${esc(e)}</span><button class="btn sm" data-act="customRemoveEx" data-d="${i}" data-x="${x}" aria-label="Remove">×</button></li>`).join("")}</ul>
    <div class="row2"><input name="cx${i}" placeholder="Add exercise"><button class="btn sm" data-act="customAddEx" data-d="${i}">Add</button></div>
    <div class="hscroll">${QUICK_PICKS.map(n => `<button class="chip" data-act="customAddEx" data-d="${i}" data-name="${esc(n)}">${n}</button>`).join("")}</div></section>`).join("")}
  <div class="row-end"><button class="btn" data-act="customAddDay">Add Day</button><button class="btn" data-act="customRemoveDay" ${c.days.length < 2 ? "disabled" : ""}>Remove Last Day</button></div>
  <button class="btn primary wide" data-act="customSave">${c.edit ? "Save Changes" : "Save Program"}</button></div></div>`;
}

// ================= Progress =================
const MUSCLE_GROUP = { chest: "Chest", lats: "Back", "middle back": "Back", "lower back": "Back", traps: "Back", shoulders: "Shoulders", biceps: "Biceps", forearms: "Biceps", triceps: "Triceps", quadriceps: "Quads", hamstrings: "Hamstrings", glutes: "Glutes", adductors: "Glutes", abductors: "Glutes", calves: "Calves", abdominals: "Core", neck: "Shoulders" };
export function progressView() {
  const t = T(), u = unit(), sessions = [...t.sessions].sort((a, b) => new Date(a.date) - new Date(b.date));
  const total = sessions.reduce((v, s) => v + volumeOf(s), 0);
  const weekAgo = Date.now() - 7 * 864e5;
  const muscles = {};
  for (const s of sessions.filter(s => new Date(s.date) >= weekAgo)) for (const e of s.exercises) { const g = MUSCLE_GROUP[e.primaryMuscles?.[0]] || null; if (!g) continue; const m = (muscles[g] ||= { sets: 0, vol: 0 }); m.sets += e.sets.filter(x => x.completed).length; m.vol += e.sets.reduce((a, x) => a + (x.completed ? x.reps * x.weight : 0), 0); }
  const mode = ui.muscleMode || "sets";
  const records = G().records || {};
  const nameFor = {}; for (const s of sessions) for (const e of s.exercises) nameFor[e.key] = e.name;
  const prs = Object.entries(records).filter(([, r]) => Object.keys(r).length).map(([k, r]) => { const best = Object.entries(r).reduce((b, [reps, w]) => (R.e1rm(w, Number(reps)) > R.e1rm(b[1], Number(b[0])) ? [reps, w] : b)); return { k, name: nameFor[k] || k, reps: Number(best[0]), w: best[1], table: r }; });
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return { label: d.toLocaleDateString(undefined, { weekday: "short" }), n: sessions.filter(s => new Date(s.date).toDateString() === d.toDateString()).length }; });
  const maxN = Math.max(1, ...days.map(d => d.n));
  const last12 = sessions.slice(-12).map(volumeOf);
  const maxV = Math.max(1, ...last12);
  const pts = last12.map((v, i) => `${(i / Math.max(1, last12.length - 1)) * 300},${100 - (v / maxV) * 90}`).join(" ");
  const trained = new Set(sessions.map(s => new Date(s.date).toDateString()));
  const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 11 + i); return d; });
  return `<div class="page"><div class="row-between">${title("Progress")}<button class="btn link" data-act="openHistory">🕘 History</button></div>
  <div class="stats4"><div class="stat"><small>Workouts</small><b>${sessions.length}</b></div><div class="stat"><small>Day Streak</small><b>${L.calculateStreak(sessions)}</b></div><div class="stat"><small>Total Volume</small><b>${fmt(X.toDisplay(total, u))} ${u}</b></div><div class="stat"><small>Avg per Workout</small><b>${fmt(X.toDisplay(sessions.length ? total / sessions.length : 0, u))} ${u}</b></div></div>
  <section class="card"><div class="row-between"><h3>Last 7 Days by Muscle</h3>${segmented("muscleMode", [["sets", "Sets"], ["vol", "Volume"]], mode)}</div>${Object.keys(muscles).length ? Object.entries(muscles).map(([g, m]) => { const lm = R.VOLUME_LANDMARKS[g]; const v = mode === "sets" ? m.sets : X.toDisplay(m.vol, u); return `<div class="mrow"><span>${g}</span><div class="bar"><span style="width:${Math.min(100, (mode === "sets" ? m.sets / (lm?.[3] || 20) : m.vol / Math.max(...Object.values(muscles).map(x => x.vol))) * 100)}%"></span></div><b>${fmt(v)}${mode === "sets" && lm ? `/${lm[0]}` : ""}</b></div>`; }).join("") : `<p class="muted">Complete a set this week to see which muscles you trained.</p>`}</section>
  <section class="card"><h3>Personal Records</h3>${prs.length ? prs.map(p => `<details><summary><b>${esc(p.name)}</b> <small>Best set ${disp(p.w)} ${u} × ${p.reps}</small></summary><table class="rm">${Object.entries(p.table).map(([r, w]) => `<tr><td>${r} reps</td><td>${disp(w)} ${u}</td></tr>`).join("")}</table></details>`).join("") : `<p class="muted">Log weighted sets to build your records: the best weight you have lifted at each rep count.</p>`}</section>
  <section class="card"><h3>Workouts, Last 7 Days</h3><div class="bars">${days.map(d => `<div><span style="height:${(d.n / maxN) * 100}%"></span><small>${d.label}</small></div>`).join("")}</div></section>
  <section class="card"><h3>Volume per Workout (${u})</h3>${last12.length >= 2 ? `<svg viewBox="-5 0 310 105" class="line" role="img" aria-label="Volume trend"><polyline points="${pts}" fill="none" stroke="var(--purple)" stroke-width="2"/>${last12.map((v, i) => `<circle cx="${(i / (last12.length - 1)) * 300}" cy="${100 - (v / maxV) * 90}" r="3" fill="var(--purple)"/>`).join("")}</svg><p class="caption">Completed sets only: reps × load.</p>` : `<p class="muted">Log two or more workouts to see the trend.</p>`}</section>
  <section class="card"><h3>12-Month Calendar</h3><div class="months">${months.map(m => { const first = (m.getDay() + 6) % 7, n = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate(); return `<div class="month"><b>${m.toLocaleDateString(undefined, { month: "short", year: "numeric" })}</b><div class="mgrid">${"<i></i>".repeat(first)}${Array.from({ length: n }, (_, d) => `<i class="${trained.has(new Date(m.getFullYear(), m.getMonth(), d + 1).toDateString()) ? "on" : ""}"></i>`).join("")}</div></div>`; }).join("")}</div></section></div>`;
}
Object.assign(actions, { openHistory() { openSheet("history"); } });
globalThis.__changes.muscleModeNoop = () => {};
document.addEventListener?.("change", e => { if (e.target.name === "muscleMode") { ui.muscleMode = e.target.value; render(); } });

// ================= Mesocycle =================
export function mesocycleView() {
  const t = T();
  const phases = t.mesoPhases || P.CLASSIC_12_WEEK.map(p => ({ ...p, id: p.name }));
  const prog = P.mesoProgress(phases, t.schedule.length, t.sessions.filter(s => !L.isRecovery(s)).length);
  const tg = ui.mesoGoal || "General", weeks = ui.mesoWeeks || 12;
  return `<div class="page">${title("Mesocycle Training")}
  <section class="card"><h3>Current Phase: ${esc(prog.phase?.name || "—")}</h3><div class="bar blue"><span style="width:${(prog.current / prog.total) * 100}%"></span></div><p class="caption">Workout ${prog.current + 1} of ${prog.total} — ${prog.totalWeeks}-week cycle</p></section>
  <section class="card"><h3>Start From a Template</h3><p class="muted">Pick a goal and cycle length. You can edit every phase afterwards.</p>${segmented("mesoGoal", [["Muscle", "Muscle"], ["Strength", "Strength"], ["Fat loss", "Fat loss"], ["Athletic", "Athletic"], ["General", "General"], ["Longevity", "Longevity"]], tg)}
  <label class="field">Cycle length: ${weeks} weeks${stepper("mesoWeeks", weeks, 4, 24, 2)}</label><button class="btn primary" data-act="useTemplate">Use Template</button></section>
  <div class="row-between"><h2>Your Phases</h2><div><button class="btn sm" data-act="addPhase">Add Phase</button><button class="btn sm" data-act="resetPhases">Reset to Classic 12-Week</button></div></div>
  ${phases.map((p, i) => `<section class="card phase"><div><b>${p.emoji} ${esc(p.name)} — ${plural(p.weeks, "week")}, ${esc(p.repRange)} reps</b><small>${esc(p.focus)}</small></div><div class="row-end"><button class="btn sm" data-act="movePhase" data-i="${i}" data-d="-1" aria-label="Move up">▲</button><button class="btn sm" data-act="movePhase" data-i="${i}" data-d="1" aria-label="Move down">▼</button><button class="btn sm" data-act="editPhase" data-i="${i}">Edit</button><button class="btn sm danger" data-act="deletePhase" data-i="${i}" ${phases.length < 2 ? "disabled" : ""} aria-label="Delete">🗑</button></div></section>`).join("")}</div>`;
}
const phasesOf = () => (T().mesoPhases ||= P.CLASSIC_12_WEEK.map(p => ({ ...p, id: crypto.randomUUID() })));
Object.assign(actions, {
  useTemplate() { T().mesoPhases = P.mesoTemplate(document.querySelector('[name="mesoGoal"]:checked')?.value || "General", Number(val("mesoWeeks") || 12)); persist(); render(); },
  addPhase() { phasesOf().push({ id: crypto.randomUUID(), name: "New Phase", weeks: 4, repRange: "8-12", focus: "Describe the focus of this phase.", emoji: "📈" }); persist(); render(); },
  resetPhases() { T().mesoPhases = P.CLASSIC_12_WEEK.map(p => ({ ...p, id: crypto.randomUUID() })); persist(); render(); },
  movePhase(el) { const ps = phasesOf(), i = Number(el.dataset.i), j = i + Number(el.dataset.d); if (j < 0 || j >= ps.length) return; [ps[i], ps[j]] = [ps[j], ps[i]]; persist(); render(); },
  deletePhase(el) { const ps = phasesOf(); if (ps.length > 1) ps.splice(Number(el.dataset.i), 1); persist(); render(); },
  editPhase(el) { openSheet("phase", { i: Number(el.dataset.i) }); },
  savePhase() { const p = phasesOf()[ui.sheet.i]; Object.assign(p, { name: val("phName") || p.name, weeks: Number(val("phWeeks")), repRange: val("phReps"), emoji: val("phEmoji"), focus: val("phFocus") }); persist(); closeSheet(); },
});
document.addEventListener?.("change", e => { if (e.target.name === "mesoGoal") ui.mesoGoal = e.target.value; if (e.target.name === "mesoWeeks") ui.mesoWeeks = Number(e.target.value); });

// ================= Tools =================
const TOOLS = [["orm", "1RM Calculator", "Calculate your one-rep max", "var(--purple)"], ["bmi", "BMI Calculator", "Calculate Body Mass Index", "var(--blue)"], ["tdee", "TDEE Calculator", "Total Daily Energy Expenditure", "var(--orange)"], ["macro", "Macro Calculator", "Calculate daily macronutrients", "var(--green)"], ["plate", "Plate Calculator", "Calculate barbell plate loading", "var(--yellow)"], ["chart", "Rep Max Chart", "View percentage-based rep maxes", "var(--purple)"]];
export function toolsView() {
  return `<div class="page">${title("Fitness Tools")}<p class="muted">Calculators and utilities to help track your fitness journey</p><div class="quick tools">${TOOLS.map(([id, t, d, c]) => `<button style="--c:${c}" data-act="openTool" data-id="${id}"><b>${t}</b><small>${d}</small></button>`).join("")}</div></div>`;
}
function toolSheet(s) {
  const [, name] = TOOLS.find(t => t[0] === s.id), u = unit(), r = s.result;
  const num = (n, l, v = "") => `<label class="field">${l}<input name="${n}" inputmode="decimal" value="${esc(v)}"></label>`;
  let body = "";
  if (s.id === "orm") body = num("w", "Weight Lifted") + num("r", "Reps Completed") + (r != null ? `<div class="result"><small>Your Estimated 1RM</small><b>${Math.trunc(r)} ${u}</b></div>` : "");
  if (s.id === "bmi") body = num("w", "Weight (lbs)", "150") + num("h", "Height (inches)", "64") + (r ? `<div class="result"><b>${r.value}</b><small>${r.category}</small></div>` : "");
  if (s.id === "tdee") body = num("w", "Weight (lbs)", "150") + num("h", "Height (inches)", "64") + num("a", "Age", "30") + `<label class="field">Gender${segmented("g", ["Male", "Female"], "Female")}</label><label class="field">Activity<select name="act">${Object.keys(X.ACTIVITY).map(k => `<option ${k === "Moderate" ? "selected" : ""}>${k}</option>`).join("")}</select></label>` + (r != null ? `<div class="result"><b>${r} cal/day</b></div>` : "");
  if (s.id === "macro") body = num("c", "Daily Calories", "2000") + `<label class="field">Goal${segmented("goal", Object.keys(X.MACRO_SPLITS), "Maintenance")}</label>` + (r ? `<div class="result macros"><span style="color:var(--red)">Protein<b>${r.protein}g</b></span><span style="color:var(--blue)">Carbs<b>${r.carbs}g</b></span><span style="color:var(--amber)">Fats<b>${r.fats}g</b></span></div>` : "");
  if (s.id === "plate") body = num("t", `Target Weight (${u})`) + num("b", `Bar Weight (${u})`, u === "kg" ? "20" : "45") + (r ? `<div class="result">${r.underBar ? `That's less than the ${r.bar} ${u} bar.` : !r.plates.length ? "Just the bar." : `<small>Plates Per Side</small><b>${r.plates.join(" + ")}</b>`}${!r.underBar && !r.exact ? `<p class="warn">Standard plates can't make this exactly. Closest: ${r.closest} ${u}, ${r.short} ${u} short per side.</p>` : ""}</div>` : "");
  if (s.id === "chart") body = num("o", `1RM (${u})`) + (r ? `<table class="rm">${r.map(x => `<tr><td>${x.pct}%</td><td>${x.weight} ${u}</td></tr>`).join("")}</table>` : "");
  return `<div class="sheet-wrap"><div class="sheet small"><header><h2>${name}</h2><button class="x" data-act="closeSheet" aria-label="Close">✕</button></header>${body}<button class="btn primary wide" data-act="calc">Calculate</button></div></div>`;
}
Object.assign(actions, {
  openTool(el) { openSheet("tool", { id: el.dataset.id }); },
  calc() {
    const s = ui.sheet, n = k => Number(val(k)), radio = k => document.querySelector(`[name="${k}"]:checked`)?.value;
    if (s.id === "orm") s.result = n("r") > 0 && n("w") > 0 ? X.oneRepMax(n("w"), n("r")) : null;
    if (s.id === "bmi") s.result = X.bmi(n("w"), n("h"));
    if (s.id === "tdee") s.result = X.tdee(n("w"), n("h"), n("a"), radio("g"), val("act"));
    if (s.id === "macro") s.result = X.macros(n("c"), radio("goal"));
    if (s.id === "plate") s.result = { ...X.plateMath(n("t"), n("b"), unit()), bar: n("b") };
    if (s.id === "chart") s.result = X.repMaxChart(n("o"));
    const keep = {}; document.querySelectorAll(".sheet input[name]").forEach(i => { if (i.type !== "radio") keep[i.name] = i.value; });
    render(); for (const [k, v] of Object.entries(keep)) { const i = document.querySelector(`.sheet [name="${k}"]`); if (i) i.value = v; }
  },
});

// ================= Sheets =================
export function trainSheets(s) {
  if (s.name === "wizard") return wizardSheet();
  if (s.name === "quick") return quickSheet();
  if (s.name === "custom") return customSheet();
  if (s.name === "tool") return toolSheet(s);
  if (s.name === "quit") return `<div class="alert-wrap"><div class="alert"><h3>Quit ${esc(T().programName || "Custom Schedule")}?</h3><p>Are you sure you want to quit your current program? Replace overwrites your schedule with ${esc(s.programName)}. Append adds its workouts after your current program.</p><button class="btn danger" data-act="quitReplace">Replace With ${esc(s.programName)}</button><button class="btn" data-act="quitAppend">Append to Current Program</button><button class="btn" data-act="closeSheet">Cancel</button></div></div>`;
  if (s.name === "replaceWorkout") return `<div class="alert-wrap"><div class="alert"><h3>Workout in progress</h3><p>Starting ${esc(s.title)} would replace the workout you have going. Its logged sets would be deleted.</p><button class="btn primary" data-act="resumeCurrent">Resume Current Workout</button><button class="btn danger" data-act="discardAndStart">Discard and Start New</button></div></div>`;
  if (s.name === "picker") {
    const muscles = [...new Set(ui.library.flatMap(e => e.primary))].sort(), equip = [...new Set(ui.library.map(e => e.equipment || "other"))].sort();
    return `<div class="sheet-wrap"><div class="sheet"><header><h2>Add Exercise</h2><button class="x" data-act="closeSheet" aria-label="Close">✕</button></header><input type="search" placeholder="Search" value="${esc(s.q)}" data-input="pickerQ" autofocus>
    <div class="row2"><select data-change="pickMuscle"><option value="">Any muscle</option>${muscles.map(m => `<option ${m === s.muscle ? "selected" : ""}>${esc(m)}</option>`).join("")}</select><select data-change="pickEquip"><option value="">Any equipment</option>${equip.map(m => `<option ${m === s.equipment ? "selected" : ""}>${esc(m)}</option>`).join("")}</select></div>
    <div id="pickList">${pickerList()}</div><p class="caption">Exercise data: free-exercise-db (public domain).</p></div></div>`;
  }
  if (s.name === "howTo") {
    const e = T().active.exercises[s.ei], entry = e.exerciseID && ui.libraryById.get(e.exerciseID);
    return `<div class="sheet-wrap"><div class="sheet small"><header><h2>${esc(e.name)}</h2><button class="x" data-act="closeSheet">✕</button></header>${entry ? `<ol>${entry.instructions.map(i => `<li>${esc(i)}</li>`).join("")}</ol>` : `<p class="muted">No step-by-step guide for this exercise yet.</p>`}</div></div>`;
  }
  if (s.name === "repRange") {
    const e = T().active.exercises[s.ei], [lo, hi] = X.repRange(e, T().customRanges);
    return `<div class="sheet-wrap"><div class="sheet small"><header><h2>Rep range</h2></header><p class="caption">When every working set reaches the top of the range with at least 1 rep in reserve, the next session suggests more load.</p>${e.targetRepMin ? `<p class="caption">This workout's program sets ${e.targetRepMin}–${e.targetRepMax} reps.</p>` : ""}<label class="field">Low${stepper("lo", lo, 1, 50)}</label><label class="field">High${stepper("hi", hi, 1, 50)}</label><footer class="row-end"><button class="btn" data-act="defaultRepRange">Use Default</button><button class="btn primary" data-act="saveRepRange">Save</button></footer></div></div>`;
  }
  if (s.name === "summary") {
    const r = s.res, ses = s.session;
    return `<div class="sheet-wrap"><div class="sheet small"><header><h2>Session Complete</h2></header><div class="stats3"><div class="stat"><small>Volume</small><b>${fmt(X.toDisplay(volumeOf(ses), unit()))} ${unit()}</b></div><div class="stat"><small>Sets</small><b>${setsOf(ses)}</b></div><div class="stat"><small>XP</small><b>+${r.xpGained || 0}</b></div></div>
    ${r.prs ? `<p>🏆 New best estimated max: ${plural(r.prs, "personal record")}</p>` : ""}${r.flagged ? `<p class="warn">This session looked implausible, so it earned no XP.</p>` : ""}${r.achievements?.length ? `<p>Unlocked: ${r.achievements.map(a => esc(a.title)).join(", ")}</p>` : ""}
    <p><b>Next time</b><br><span class="muted">Your next session's targets are on each exercise card.</span></p>
    <button class="btn" data-act="shareSession">Share Card</button><button class="btn primary" data-act="summaryDone">Done</button><p class="caption">XP is worked out on this device from your logged sets.</p></div></div>`;
  }
  if (s.name === "session") {
    const ses = T().sessions.find(x => x.id === s.id); if (!ses) return "";
    return `<div class="sheet-wrap"><div class="sheet small"><header><h2>${esc(ses.programName || "Workout")}</h2><button class="btn sm" data-act="closeSheet">Close</button></header><p class="caption">${new Date(ses.date).toLocaleString()}</p>${ses.exercises.map(e => `<h4>${esc(e.name)}</h4><ul class="list">${e.sets.map((x, i) => `<li><span>${i + 1}</span><b>${e.tracking === "timed" ? mmss(x.durationSecs || 0) : `${disp(x.weight)} ${unit()} × ${x.reps}`}</b></li>`).join("")}</ul>`).join("")}${ses.notes ? `<p class="muted">${esc(ses.notes)}</p>` : ""}<div class="row-end"><button class="btn" data-act="editSession" data-id="${ses.id}">✎ Edit Workout</button><button class="btn danger" data-act="deleteSession" data-id="${ses.id}">Delete Workout</button></div></div></div>`;
  }
  if (s.name === "editSession") return sessionEditor(s.draft);
  if (s.name === "history") {
    const list = [...T().sessions].sort((a, b) => new Date(b.date) - new Date(a.date));
    return `<div class="sheet-wrap"><div class="sheet"><header><h2>History</h2><button class="x" data-act="closeSheet">✕</button></header>${list.length ? list.map(x => `<button class="session-row" data-act="sessionDetail" data-id="${x.id}"><div><b>${esc(x.programName || "Workout")}</b><small>${new Date(x.date).toLocaleDateString()} · ${relTime(x.date)}</small></div><div class="right"><small>${plural(setsOf(x), "set")}</small></div></button>`).join("") : `<h3>No workouts yet</h3><p class="muted">Finished workouts show up here. Tap one to see every set, edit it or delete it.</p>`}</div></div>`;
  }
  if (s.name === "phase") {
    const p = phasesOf()[s.i];
    return `<div class="sheet-wrap"><div class="sheet small"><header><h2>Edit Phase</h2></header><label class="field">Phase name<input name="phName" value="${esc(p.name)}"></label><label class="field">Length: ${plural(p.weeks, "week")}${stepper("phWeeks", p.weeks, 1, 16)}</label><label class="field">Rep range (e.g. 8-12)<input name="phReps" value="${esc(p.repRange)}"></label><label class="field">Emoji<input name="phEmoji" value="${esc(p.emoji)}"></label><label class="field">Focus<textarea name="phFocus">${esc(p.focus)}</textarea></label><footer class="row-end"><button class="btn" data-act="closeSheet">Cancel</button><button class="btn primary" data-act="savePhase">Save</button></footer></div></div>`;
  }
  return null;
}
/** SessionEditorView: name, date (not in the future), notes, sets; only ticked sets count. XP already earned is not recalculated. */
function sessionEditor(d) {
  const u = unit(), pad = n => String(n).padStart(2, "0"), dt = new Date(d.date);
  const local = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  const nowD = new Date(), max = `${nowD.getFullYear()}-${pad(nowD.getMonth() + 1)}-${pad(nowD.getDate())}T${pad(nowD.getHours())}:${pad(nowD.getMinutes())}`;
  return `<div class="sheet-wrap"><div class="sheet"><header><h2>Edit Workout</h2><button class="btn sm" data-act="closeSheet">Cancel</button></header>
  <label class="field">Workout name<input name="edName" value="${esc(d.programName || "")}" maxlength="80"></label>
  <label class="field">Date<input type="datetime-local" name="edDate" value="${local}" max="${max}"></label>
  <label class="field">Notes<textarea name="edNotes" rows="2" maxlength="1000">${esc(d.notes || "")}</textarea></label>
  ${d.exercises.map((e, ei) => `<section class="card soft"><div class="row-between"><b>${esc(e.name)}</b><button class="btn sm danger" data-act="edRemoveEx" data-ei="${ei}">Remove</button></div>
    ${e.sets.map((x, si) => `<div class="row-wrap edset"><span>${si + 1}</span>${e.tracking === "timed" ? `<label>Seconds<input name="ed-s-${ei}-${si}" inputmode="numeric" value="${x.durationSecs || 0}"></label>` : `<label>${u}<input name="ed-w-${ei}-${si}" inputmode="decimal" value="${disp(x.weight || 0)}"></label><label>Reps<input name="ed-r-${ei}-${si}" inputmode="numeric" value="${x.reps || 0}"></label>`}<label class="check"><input type="checkbox" name="ed-c-${ei}-${si}" ${x.completed ? "checked" : ""}> Done</label><button class="btn sm" data-act="edRemoveSet" data-ei="${ei}" data-si="${si}" aria-label="Remove set">×</button></div>`).join("")}
    <button class="btn sm" data-act="edAddSet" data-ei="${ei}">+ Add set</button></section>`).join("")}
  <div class="row2"><input name="edNewEx" placeholder="Add exercise by name" list="edLib"><button class="btn" data-act="edAddEx">Add Exercise</button></div><datalist id="edLib">${ui.library.slice(0, 900).map(e => `<option value="${esc(e.name)}">`).join("")}</datalist>
  <p class="caption">Only ticked sets are saved. XP already earned for this workout isn't recalculated.</p>
  <footer class="row-end"><button class="btn" data-act="closeSheet">Cancel</button><button class="btn primary" data-act="edSave">Save</button></footer></div></div>`;
}
/** Reads the editor's inputs back into the draft (so add/remove don't lose typing). */
function syncDraft() {
  const d = ui.sheet.draft, q = n => document.querySelector(`[name="${n}"]`);
  if (q("edName")) d.programName = q("edName").value.trim() || null;
  if (q("edNotes")) d.notes = q("edNotes").value.trim() || null;
  const when = q("edDate")?.value ? new Date(q("edDate").value) : null;
  if (when && !isNaN(when)) d.date = new Date(Math.min(when.getTime(), Date.now())).toISOString();
  d.exercises.forEach((e, ei) => e.sets.forEach((x, si) => {
    if (q(`ed-w-${ei}-${si}`)) x.weight = Math.max(0, X.fromDisplay(Number(q(`ed-w-${ei}-${si}`).value) || 0, unit()));
    if (q(`ed-r-${ei}-${si}`)) x.reps = Math.max(0, Math.round(Number(q(`ed-r-${ei}-${si}`).value) || 0));
    if (q(`ed-s-${ei}-${si}`)) x.durationSecs = Math.max(0, Math.round(Number(q(`ed-s-${ei}-${si}`).value) || 0));
    if (q(`ed-c-${ei}-${si}`)) x.completed = q(`ed-c-${ei}-${si}`).checked;
  }));
  return d;
}
/** Pure: the saved session after an edit. Drops unticked sets and empty exercises; keeps id; never dates into the future. */
export function applySessionEdit(original, draft, nowMs = Date.now()) {
  const exercises = draft.exercises.map(e => ({ ...e, sets: e.sets.filter(x => x.completed) })).filter(e => e.sets.length);
  const date = new Date(Math.min(new Date(draft.date).getTime() || new Date(original.date).getTime(), nowMs)).toISOString();
  return { ...original, programName: draft.programName ?? null, notes: draft.notes ?? null, date, exercises, updatedAt: new Date(nowMs).toISOString(), clientRev: (original.clientRev || 0) + 1 };
}
globalThis.__changes.pickMuscle = el => { ui.sheet.muscle = el.value; render(); };
globalThis.__changes.pickEquip = el => { ui.sheet.equipment = el.value; render(); };
