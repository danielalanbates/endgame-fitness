// views-rehab.mjs — guided rehab plans: intake, today's moves, scoring, and progress.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// A staged plan for one joint (rehab.mjs engine): four stages of gentle moves that open lifting
// days, with the usual lifts coming back lighter at the last stage. General guidance only —
// not medical advice, not a diagnosis. Red flags stop the intake and say to see a clinician.
import { icon as I } from "./icons.mjs";
import { ui, T, esc, actions, render, openSheet, closeSheet, persist, note } from "./core.mjs";
import * as PM from "./program-model.mjs";
import * as PH from "./pain-hold.mjs";
import * as RH from "./rehab.mjs";

export const areaOfMove = move => RH.REHAB_AREAS.find(a => (RH.PLANS[a] || []).flat().some(([m]) => m === move || (RH.MOVES[m]?.alt === move))) || null;

/** Today's staged moves as built into the program, grouped per joint. */
function programMoves(t) {
  const seen = new Set(), out = [];
  for (const d of t.customProgram?.days || []) {
    for (const i of d.items || []) {
      if (i.kind !== "mobility" || !RH.isRehab(i.name) || seen.has(i.name)) continue;
      seen.add(i.name);
      out.push({ name: i.name, move: RH.moveOf(i.name), dose: i.reps || "", area: areaOfMove(RH.moveOf(i.name)) });
    }
  }
  return out;
}

function reportsFor(t, area, now) {
  const readings = PH.checkinReadings(t.sessions, Math.floor(now / 1000));
  return [...readings.filter(r => r.hurt[area] != null || r.clean).map(r => ({ at: r.at * 1000, n: r.hurt[area] ?? 0 })),
    ...(t.pain || []).filter(e => e.area === area).map(e => ({ at: e.at * 1000, n: e.severity }))];
}

/** The Program page section: one card per joint with a plan. */
export function rehabSection() {
  const t = T(), rehab = t.programming?.rehab || {}, areas = Object.keys(rehab);
  if (!areas.length) {
    const cand = (t.programming?.injuries || []).filter(a => RH.hasPlan(a));
    if (!cand.length) return "";
    return `<section class="card banner"><div><b>${I("bandage")} Turn ${esc(cand[0])} into a guided plan</b><small>Four stages of gentle moves that open your lifting days, with your usual lifts coming back lighter at the end. Answer three questions.</small></div><div class="row-end"><button class="btn primary" data-act="rehabStart" data-area="${esc(cand[0])}">Start a rehab plan</button></div></section>`;
  }
  const now = Date.now(), moves = programMoves(t);
  return `<section class="card"><h3>${I("bandage")} Rehab</h3>${areas.map(area => {
    const plan = rehab[area];
    if (RH.isBlocked(plan)) return `<div><p><b>${esc(area)}: see a clinician first</b></p><p class="caption">You flagged ${esc((plan.flags || []).map(f => (RH.flagsFor(area).find(([id]) => id === f) || [])[1] || f).join("; "))}. A plan starts after a clinician clears you to load it. Your program keeps moves that load it out in the meantime.</p><div class="row-end"><button class="btn sm" data-act="rehabEnd" data-area="${esc(area)}">End this plan</button></div></div>`;
    const mine = moves.filter(m => m.area === area), stage = RH.STAGES[(plan.stage || 1) - 1];
    const r = RH.review(plan, { reports: reportsFor(t, area, now), sessions: t.sessions, area }, now);
    const progress = r.change ? `${esc(PM.rehabNews({ area, change: r.change, stage: r.plan.stage }))} Applies at your next microcycle.`
      : esc(RH.needText(r.need, plan.stage)) || "On track.";
    return `<div><p><b>${esc(area)} · ${esc(stage?.name || "")}</b> <small class="muted">since ${esc(new Date(plan.startedAt).toLocaleDateString())}</small></p>
    ${mine.length ? `<ul>${mine.map(m => `<li>${esc(m.name.replace(/^Rehab: /, ""))} · ${esc(m.dose)}</li>`).join("")}</ul>` : `<p class="caption">Do these first on lifting days, before today's training.</p>`}
    <p class="caption">${progress}</p>
    <div class="row-end"><button class="btn sm primary" data-act="rehabScore" data-area="${esc(area)}">Log soreness</button><button class="btn sm" data-act="rehabEnd" data-area="${esc(area)}">End plan</button></div></div>`;
  }).join("")}</section>`;
}

/** Intake sheet: three questions. Red flags block the plan and say to see a clinician. */
function startSheet(s) {
  const area = RH.hasPlan(s.area) ? s.area : RH.REHAB_AREAS[0];
  const sore = s.sore || "moderate", since = s.since || "new", flags = s.flags || [];
  const fl = RH.flagsFor(area);
  return `<div class="sheet-wrap"><div class="sheet small"><header><h2>Rehab plan</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>
  ${s.blockedMsg ? `<p class="card soft"><b>${I("warning")} ${esc(s.blockedMsg)}</b></p>` : `<p class="caption">Four stages of gentle moves for one joint, built into your lifting days. General guidance, not medical advice.</p>`}
  <p><b>Which joint?</b></p><div class="chips" role="group" aria-label="Joint">${RH.REHAB_AREAS.map(a => `<button type="button" class="chip ${area === a ? "on" : ""}" data-act="rehabArea" data-v="${esc(a)}" aria-pressed="${area === a}">${esc(a)}</button>`).join("")}</div>
  <p><b>How sore is it?</b></p><div class="chips" role="group" aria-label="Soreness">${RH.SORENESS.map(([v, l]) => `<button type="button" class="chip ${sore === v ? "on" : ""}" data-act="rehabSore" data-v="${v}" aria-pressed="${sore === v}">${esc(l)}</button>`).join("")}</div>
  <p><b>How long has it hurt?</b></p><div class="chips" role="group" aria-label="How long">${RH.SINCE.map(([v, l]) => `<button type="button" class="chip ${since === v ? "on" : ""}" data-act="rehabSince" data-v="${v}" aria-pressed="${since === v}">${esc(l)}</button>`).join("")}</div>
  <p><b>Any of these? Tick all that apply.</b></p><div class="chips" role="group" aria-label="Warning signs">${fl.map(([v, l]) => `<button type="button" class="chip ${flags.includes(v) ? "on" : ""}" data-act="rehabFlag" data-v="${esc(v)}" aria-pressed="${flags.includes(v)}">${esc(l)}</button>`).join("")}</div>
  <footer class="row-end"><button class="btn" data-act="closeSheet">Cancel</button><button class="btn primary" data-act="rehabBegin">Start the plan</button></footer></div></div>`;
}

/** Score sheet: soreness after rehab, 0 to 10. One a day; the latest counts. */
function scoreSheet(s) {
  const t = T(), plan = t.programming?.rehab?.[s.area];
  if (!plan) return "";
  if (s.saved) return `<div class="sheet-wrap"><div class="sheet small"><header><h2>${esc(s.area)} rehab</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>${s.saved.map(x => `<p>${esc(x)}</p>`).join("")}<footer class="row-end"><button class="btn primary" data-act="closeSheet">Done</button></footer></div></div>`;
  return `<div class="sheet-wrap"><div class="sheet small"><header><h2>${esc(s.area)} rehab</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>
  <p class="caption">${esc(RH.STAGES[(plan.stage || 1) - 1]?.name || "")} stage. Score after your moves: 0 is nothing, 10 is the worst. It moves the plan on, back, or off.</p>
  <label class="field">Soreness (0 to 10)<select name="rehabScore">${Array.from({ length: 11 }, (_, i) => `<option value="${i}" ${i === 2 ? "selected" : ""}>${i}</option>`).join("")}</select></label>
  <footer class="row-end"><button class="btn" data-act="closeSheet">Cancel</button><button class="btn primary" data-act="rehabSaveScore">Save</button></footer></div></div>`;
}

export function rehabSheets(s) {
  if (s.name === "rehabStart") return startSheet(s);
  if (s.name === "rehabScore") return scoreSheet(s);
  return "";
}

Object.assign(actions, {
  rehabStart(el) { openSheet("rehabStart", { area: el.dataset.area || null, sore: "moderate", since: "new", flags: [] }); },
  rehabArea(el) { if (ui.sheet?.name !== "rehabStart") return; ui.sheet.area = el.dataset.v; ui.sheet.flags = []; delete ui.sheet.blockedMsg; render(); },
  rehabSore(el) { if (ui.sheet?.name !== "rehabStart") return; ui.sheet.sore = el.dataset.v; render(); },
  rehabSince(el) { if (ui.sheet?.name !== "rehabStart") return; ui.sheet.since = el.dataset.v; render(); },
  rehabFlag(el) {
    if (ui.sheet?.name !== "rehabStart") return;
    const v = el.dataset.v, f = new Set(ui.sheet.flags || []);
    if (f.has(v)) f.delete(v); else f.add(v);
    ui.sheet.flags = [...f]; delete ui.sheet.blockedMsg; render();
  },
  rehabBegin() {
    const s = ui.sheet; if (s?.name !== "rehabStart") return;
    const area = RH.hasPlan(s.area) ? s.area : RH.REHAB_AREAS[0];
    const plan = PM.startRehab(T(), area, { sore: s.sore || "moderate", since: s.since || "new", flags: s.flags || [] }, Date.now());
    if (!plan) { s.blockedMsg = "That joint has no guided plan."; render(); return; }
    persist();
    if (plan.blocked) { s.blockedMsg = `These need a clinician first, so no plan started and your program is untouched: ${plan.flags.map(f => (RH.flagsFor(area).find(([id]) => id === f) || [])[1] || f).join("; ")}. Come back after a clinician clears you to load it.`; render(); return; }
    closeSheet(); note(`${area} rehab started: ${RH.STAGES[(plan.stage || 1) - 1]?.name || ""} stage. Your lifting days open with its moves.`); render();
  },
  rehabScore(el) { openSheet("rehabScore", { area: el.dataset.area }); },
  rehabSaveScore(el) {
    const s = ui.sheet; if (s?.name !== "rehabScore") return;
    const sel = el.closest(".sheet")?.querySelector('[name="rehabScore"]'), n = Math.max(0, Math.min(10, Number(sel?.value)));
    if (!Number.isFinite(n)) return;
    const events = PM.scoreRehab(T(), s.area, n, Date.now());
    persist();
    s.saved = events.length ? events.map(e => PM.rehabNews(e)) : ["Saved. Keep going: three sessions and a quiet week move the plan on."];
    render();
  },
  rehabEnd(el) {
    if (!PM.endRehab(T(), el.dataset.area, Date.now())) return;
    persist(); if (ui.sheet) closeSheet(); note("Rehab plan ended. The joint is unticked and your program is rebuilt."); render();
  },
});
