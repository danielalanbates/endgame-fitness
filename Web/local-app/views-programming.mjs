// views-programming.mjs — priority ranking + training profile questions (onboarding and Settings),
// and the Program Combiner sheet. Generation itself lives in program-generator.mjs.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { saveAnswersToAccount } from "./core.mjs";
import { ui, persist, T, esc, note, actions, render, openSheet, closeSheet } from "./core.mjs";
import * as PG from "./program-generator.mjs";
import { CATALOG } from "./programs.mjs";

export const programmingDefaults = () => PG.defaultAnswers();
const form = () => (ui.sheet?.name === "progAnswers" ? ui.sheet.a : ui.onboarding);
const label = id => PG.PRIORITIES.find(p => p.id === id);

export function prioritiesStep(a) {
  return `<h2>🎯 What matters most?</h2><p class="muted">Drag to rank, or use the arrows. Your top choices shape exercise selection, reps, weekly sets and your training cycle.</p>
  <ol class="rank-list" aria-label="Priorities, most important first">${a.priorities.map((id, i) => { const p = label(id); return `<li class="rank-item" draggable="true" data-rank="${i}">
    <span class="rank-n">${i + 1}</span><span class="rank-ic" aria-hidden="true">${p.icon}</span><b>${esc(p.label)}</b>
    <span class="rank-btns"><button class="btn sm" data-act="pfRank" data-i="${i}" data-d="-1" ${i === 0 ? "disabled" : ""} aria-label="Move ${esc(p.label)} up">▲</button><button class="btn sm" data-act="pfRank" data-i="${i}" data-d="1" ${i === a.priorities.length - 1 ? "disabled" : ""} aria-label="Move ${esc(p.label)} down">▼</button></span></li>`; }).join("")}</ol>`;
}
const sel = (key, value, opts) => `<select name="${key}" data-change="pf">${opts.map(([v, l]) => `<option value="${v}" ${String(v) === String(value) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
export function profileStep(a, { withAge = false } = {}) {
  return `<h2>🧬 Your training profile</h2><p class="muted">Used to set recovery, volume and safe exercise choices.</p>
  ${withAge ? `<label class="field">Age${sel("age", a.age, Array.from({ length: 88 }, (_, i) => [i + 13, i + 13]))}</label>` : ""}
  <label class="field">Sex${sel("sex", a.sex, PG.SEXES)}</label>
  <label class="field">How long have you trained consistently?${sel("trainingYears", a.trainingYears, [[0, "Under 1 year"], [1, "1–2 years"], [3, "3–5 years"], [6, "6+ years"]])}</label>
  <div class="row2"><label class="field">Days per week${sel("daysPerWeek", a.daysPerWeek, [2, 3, 4, 5, 6, 7].map(n => [n, n]))}</label>
  <label class="field">Session length${sel("sessionLength", a.sessionLength, [[30, "30 min"], [45, "45 min"], [60, "60 min"], [75, "75 min"], [90, "90 min"], [120, "2 h"]])}</label></div>
  ${withAge ? `<label class="field">Equipment${sel("equipment", a.equipment, [["Full Gym", "Full Gym"], ["Home Gym", "Home Gym"], ["Minimal", "Minimal"], ["Bodyweight", "Bodyweight"]])}</label>` : ""}
  <p><b>Any injuries or sore spots?</b></p><div class="chips">${PG.INJURY_AREAS.map(x => `<button class="chip ${a.injuries.includes(x) ? "on" : ""}" data-act="pfInjury" data-v="${x}" aria-pressed="${a.injuries.includes(x)}">${x}</button>`).join("")}</div>
  <p class="caption">Lifts that load a marked area are swapped for safer versions.</p>`;
}

/** Saves answers and (optionally) builds the program from them. */
export function applyAnswers(t, answers, { replace = true } = {}) {
  const a = PG.normalizeAnswers(answers);
  t.programming = a;
  if (!replace) return null;
  const program = PG.generateProgram(a);
  installProgram(t, program, "My Custom Program");
  return program;
}
function installProgram(t, program, name) {
  Object.assign(t, { schedule: PG.toSchedule(program), programName: name, customProgram: program, mesoPhases: PG.mesoPhasesFor(program),
    scheduleMode: "weekly", trainingWeekdays: program.days.map(d => d.weekday).filter(Boolean), rotationIndexed: true, cycleStartDay: new Date().setHours(0, 0, 0, 0), programEditedByUser: false });
}

export function programmingCard() {
  const a = T().programming, p = T().customProgram;
  return `<section class="card form"><h3>Programming Profile</h3>
  ${a ? `<p>${a.priorities.slice(0, 3).map((id, i) => `${i + 1}. ${esc(label(id).label)}`).join(" · ")}</p><p class="caption">Age ${a.age} · ${a.daysPerWeek} days × ${a.sessionLength} min · ${a.injuries.length ? esc(a.injuries.join(", ")) : "no injuries"}${p ? ` · program audit ${p.audit.score}/100` : ""}</p>` : `<p class="caption">Answer a few questions to get a program built around your priorities.</p>`}
  <button class="btn" data-act="pfEdit">${a ? "Edit Answers" : "Set Up"}</button></section>`;
}

// ---------- Combiner ----------
function combinerSheet(s) {
  const head = `<header><h2>Combine Programs</h2><button class="x" data-act="closeSheet" aria-label="Close">✕</button></header>`;
  if (!s.program) {
    return `<div class="sheet-wrap"><div class="sheet">${head}<p class="muted">Pick the programs and styles to merge. They become one program with one training cycle, kept under what each muscle can recover from.</p>
    <div class="chips"><button class="chip ${s.picks.includes("@gen") ? "on" : ""}" data-act="cbPick" data-v="@gen">🎯 My priorities</button>${CATALOG.map(p => `<button class="chip ${s.picks.includes(p.name) ? "on" : ""}" data-act="cbPick" data-v="${esc(p.name)}">${p.icon} ${esc(p.name)}</button>`).join("")}</div>
    <p class="caption">${s.picks.length ? `Order of preference: ${s.picks.map(x => (x === "@gen" ? "My priorities" : esc(x))).join(" → ")}` : "Tap programs in the order you prefer them."}</p>
    <button class="btn primary wide" data-act="cbBuild" ${s.picks.length ? "" : "disabled"}>Build Combined Program</button></div></div>`;
  }
  const p = s.program;
  return `<div class="sheet-wrap"><div class="sheet">${head}<p><b>Audit ${p.audit.score}/100</b> · ${p.meso.loadingWeeks} loading weeks + 1 deload · RIR ${p.meso.startRir}→${p.meso.endRir}</p>
  ${s.warning ? `<p class="warn">${esc(s.warning)}</p>` : ""}
  ${p.days.map((d, di) => `<section class="card"><div class="row-head"><b>${esc(d.weekday || `Day ${di + 1}`)}: ${esc(d.label)}</b><span><button class="btn sm" data-act="cbEdit" data-op="moveDay" data-day="${di}" data-to="${di - 1}" ${di === 0 ? "disabled" : ""} aria-label="Move day up">▲</button><button class="btn sm" data-act="cbEdit" data-op="moveDay" data-day="${di}" data-to="${di + 1}" ${di === p.days.length - 1 ? "disabled" : ""} aria-label="Move day down">▼</button></span></div>
    <ul class="list">${d.items.map((it, ii) => it.kind !== "lift" ? "" : `<li><span>${esc(it.name)} <small>${esc(it.reps)}</small></span><span class="cb-ctl"><button class="btn sm" data-act="cbEdit" data-op="setSets" data-day="${di}" data-i="${ii}" data-sets="${it.sets - 1}" aria-label="One set fewer">−</button> ${it.sets} sets <button class="btn sm" data-act="cbEdit" data-op="setSets" data-day="${di}" data-i="${ii}" data-sets="${it.sets + 1}" aria-label="One more set">+</button> <button class="btn sm danger" data-act="cbEdit" data-op="remove" data-day="${di}" data-i="${ii}" aria-label="Remove ${esc(it.name)}">✕</button></span></li>`).join("")}</ul></section>`).join("")}
  <div class="row2"><button class="btn" data-act="cbBack">Change Picks</button><button class="btn primary" data-act="cbSave">Use This Program</button></div></div></div>`;
}

export function progSheets(s) {
  if (s.name === "progAnswers") return `<div class="sheet-wrap"><div class="sheet">${`<header><h2>Programming Profile</h2><button class="x" data-act="closeSheet" aria-label="Close">✕</button></header>`}${prioritiesStep(s.a)}${profileStep(s.a, { withAge: true })}
    <div class="row2"><button class="btn" data-act="pfSave" data-rebuild="0">Save Answers</button><button class="btn primary" data-act="pfSave" data-rebuild="1">Save and Rebuild Program</button></div></div></div>`;
  if (s.name === "combiner") return combinerSheet(s);
  return "";
}

function move(arr, from, to) { if (to < 0 || to >= arr.length || from === to) return; const [x] = arr.splice(from, 1); arr.splice(to, 0, x); }
Object.assign(actions, {
  pfRank(el) { const a = form(); move(a.priorities, Number(el.dataset.i), Number(el.dataset.i) + Number(el.dataset.d)); render(); },
  pfInjury(el) { const a = form(), v = el.dataset.v; a.injuries = a.injuries.includes(v) ? a.injuries.filter(x => x !== v) : [...a.injuries, v]; render(); },
  pfEdit() { const t = T(); openSheet("progAnswers", { a: structuredClone(t.programming || { ...programmingDefaults(), age: t.profile?.age || 35, equipment: t.profile?.availableEquipment || "Full Gym" }) }); },
  pfSave(el) {
    const rebuild = el.dataset.rebuild === "1";
    if (rebuild && T().schedule.length && !confirm("Replace your current program?\n\nYour workout history is not affected.")) return;
    applyAnswers(T(), ui.sheet.a, { replace: rebuild }); T().programmingReview = null; persist(); closeSheet(); saveAnswersToAccount(); note(rebuild ? "Program rebuilt from your answers." : "Answers saved.");
  },
  openCombiner() { openSheet("combiner", { picks: [], program: null }); },
  cbPick(el) { const s = ui.sheet, v = el.dataset.v; s.picks = s.picks.includes(v) ? s.picks.filter(x => x !== v) : [...s.picks, v]; render(); },
  cbBuild() {
    const s = ui.sheet, t = T();
    const answers = t.programming || { ...programmingDefaults(), age: t.profile?.age || 35, equipment: t.profile?.availableEquipment || "Full Gym" };
    s.program = PG.combinePrograms(s.picks.map(x => (x === "@gen" ? { type: "generated" } : { type: "catalog", name: x })), answers); s.warning = null; render();
  },
  cbEdit(el) {
    const s = ui.sheet, d = el.dataset, op = { type: d.op, day: Number(d.day) };
    if (d.op === "setSets") { op.index = Number(d.i); op.sets = Number(d.sets); if (op.sets < 1) { op.type = "remove"; } }
    if (d.op === "remove") op.index = Number(d.i);
    if (d.op === "moveDay") op.to = Number(d.to);
    const r = PG.editProgram(s.program, op); s.program = r.program; s.warning = r.warning; render();
  },
  cbBack() { ui.sheet.program = null; render(); },
  cbSave() {
    const s = ui.sheet, t = T();
    if (t.schedule.length && !confirm("Replace your current program?\n\nYour workout history is not affected.")) return;
    installProgram(t, s.program, `Combined: ${s.program.sources.join(" + ")}`); t.programEditedByUser = true; persist(); closeSheet(); note("Combined program saved.");
  },
});
globalThis.__changes = Object.assign(globalThis.__changes || {}, {
  pf(el) { const a = form(); a[el.name] = ["sex", "equipment"].includes(el.name) ? el.value : Number(el.value); render(); },
});

// Drag-to-rank (mouse / pen); the arrow buttons cover touch and keyboard.
if (globalThis.document && !globalThis.__rankDnD) {
  globalThis.__rankDnD = true;
  let from = null;
  document.addEventListener("dragstart", e => { const li = e.target.closest?.("[data-rank]"); if (!li) return; from = Number(li.dataset.rank); e.dataTransfer?.setData("text/plain", String(from)); li.classList.add("dragging"); });
  document.addEventListener("dragover", e => { if (from != null && e.target.closest?.("[data-rank]")) e.preventDefault(); });
  document.addEventListener("drop", e => { const li = e.target.closest?.("[data-rank]"); if (!li || from == null) return; e.preventDefault(); const a = form(); if (a) move(a.priorities, from, Number(li.dataset.rank)); from = null; render(); });
  document.addEventListener("dragend", () => { from = null; });
}
