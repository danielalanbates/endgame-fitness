// views-rehab.mjs — guided rehab for a sore joint: the questions, today's moves, the soreness score and what comes next.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org
//
// rehab.mjs decides the stage and the moves; this file only shows them. The questions are asked in setup ("Coming back from an
// injury?") or from the Program page, a pain plan or a ticked injury. Any warning sign means no moves and "see a clinician first".
import { icon as I } from "./icons.mjs";
import { ui, T, esc, actions, render, openSheet, closeSheet, persist, note, plural, bannerOff, bannerDismiss } from "./core.mjs";
import * as PM from "./program-model.mjs";
import * as PH from "./pain-hold.mjs";
import * as RH from "./rehab.mjs";

/** The line shown wherever the app gives rehab moves. */
export const REHAB_NOTE = "Made by software, not a physical therapist, and not medical advice. Stop if it hurts more than 4 out of 10, and see a clinician if it isn't getting better.";

const gearNow = t => (t.customProgram?.config ? PM.ownedGear(t.customProgram) : []);
const active = t => Object.entries(t.programming?.rehab || {}).filter(([, p]) => !RH.isBlocked(p));
const flagText = (area, flags) => (flags || []).map(f => RH.flagLabel(area, f));

function reportsFor(t, area, now) {
  const readings = PH.checkinReadings(t.sessions, Math.floor(now / 1000));
  return [...readings.filter(r => r.hurt[area] != null || r.clean).map(r => ({ at: r.at * 1000, n: r.hurt[area] ?? 0 })),
    ...(t.pain || []).filter(e => e.area === area).map(e => ({ at: e.at * 1000, n: e.severity }))];
}
const startButton = (t, cls = "primary") => {
  const s = RH.sessionFor(t.programming?.rehab, gearNow(t));
  return s ? `<button class="btn ${cls}" data-act="rehabToday">Start Today's Rehab · ${s.estimatedDuration} min</button>` : "";
};

// ---------- Program page ----------
function jointBlock(t, area, plan, now) {
  if (RH.isBlocked(plan)) return `<div class="rehab-joint"><p><b>${esc(area)}: see a clinician first</b></p><ul>${flagText(area, plan.flags).map(x => `<li>${esc(x)}</li>`).join("")}</ul>
    <p class="caption">Your program keeps moves that load it out. Start rehab here once a clinician says you can load it.</p>
    <div class="row-end"><button class="btn sm" data-act="rehabStart" data-area="${esc(area)}">I've Been Cleared</button><button class="btn sm" data-act="rehabEnd" data-area="${esc(area)}">Remove</button></div></div>`;
  const stage = RH.STAGES[plan.stage - 1], moves = RH.movesFor(area, plan, gearNow(t));
  const r = RH.review(plan, { reports: reportsFor(t, area, now), sessions: t.sessions, area }, now);
  return `<div class="rehab-joint"><div class="row-between"><b>${esc(area)}</b><small class="muted">Stage ${plan.stage} of 4 · ${esc(stage.name)}</small></div>
    <div class="segbar" aria-hidden="true">${RH.STAGES.map((_, i) => `<span class="${i < plan.stage ? "on" : ""}"></span>`).join("")}</div>
    <p>${esc(stage.goal)} ${plan.stage === 1 ? "Daily is fine." : "Every other day is enough."}</p>
    ${r.seeClinician ? `<p class="safety-note">${I("warning")} This isn't settling the way it should. Have a clinician look at it before you push on.</p>` : ""}
    <ul class="list rehab-moves">${moves.map(m => `<li><button class="btn link" data-act="rehabHow" data-name="${esc(m.name)}">${esc(m.move)}</button><small class="scheme-pill">${esc(doseText(m.dose))}</small></li>`).join("")}</ul>
    ${r.need ? `<p class="caption">${esc(RH.needText(r.need, plan.stage)) || "On track."}</p>` : ""}
    <div class="row-end"><button class="btn sm" data-act="rehabScore" data-area="${esc(area)}">Log Soreness</button><button class="btn sm" data-act="rehabEnd" data-area="${esc(area)}">End Rehab</button></div></div>`;
}
export const doseText = d => String(d).replace(/^(\d+)x(\d+)s$/, "$1 × $2 sec").replace(/^(\d+)x(\d+)$/, "$1 × $2");

/** The Program page section: one block per joint with a plan, or an offer when an injury is ticked without one. */
export function rehabSection() {
  const t = T(), rehab = t.programming?.rehab || {}, areas = Object.keys(rehab), now = Date.now();
  const offer = (t.programming?.injuries || []).filter(a => RH.hasPlan(a) && !rehab[a]);
  const offerHtml = offer.length ? `<div class="chips">${offer.map(a => `<button class="btn sm" data-act="rehabStart" data-area="${esc(a)}">Start ${esc(a.toLowerCase())} rehab</button>`).join("")}</div>` : "";
  if (!areas.length) return offer.length && !bannerOff(t, "rehabOffer", offer.join("|")) ? `<section class="card rehab"><h3>${I("bandage")} Rehab your ${esc(offer[0].toLowerCase())}</h3><p>Gentle moves first, then strength, then your usual lifts again. A few minutes on training days.</p>${offerHtml}<div class="row-end">${bannerDismiss("rehabOffer", offer.join("|"), "Not now", "btn sm")}</div></section>` : "";
  return `<section class="card rehab"><h3>${I("bandage")} Rehab</h3>${areas.map(a => jointBlock(t, a, rehab[a], now)).join("")}
    ${startButton(t, "primary wide")}${offerHtml}<p class="caption">${REHAB_NOTE}</p></section>`;
}

/** Workouts page: rehab on a day whose workout doesn't already open with it, when the joint is due. */
export function rehabTodayCard(t, plannedNames = []) {
  if (plannedNames.some(RH.isRehab)) return "";
  const due = active(t).filter(([area, plan]) => RH.dueToday(plan, t.sessions, area));
  if (!due.length) return "";
  return `<section class="card rehab"><div class="row-between"><div><b>${I("bandage")} ${esc(due.map(([a]) => a).join(" and "))} rehab</b><small>${plural(RH.todaysMoves(t.programming.rehab, gearNow(t)).length, "gentle move")}</small></div>${startButton(t, "sm primary")}</div></section>`;
}

// ---------- The questions ----------
/** The four questions, for the sheet and for setup. */
function intake(d) {
  const chip = (act, v, label, on) => `<button type="button" class="chip ${on ? "on" : ""}" data-act="${act}" data-v="${esc(v)}" aria-pressed="${on}">${esc(label)}</button>`;
  const group = (label, html) => `<p><b>${label}</b></p><div class="chips" role="group" aria-label="${label}">${html}</div>`;
  return `${group("Which joint?", RH.REHAB_AREAS.map(a => chip("rehabArea", a, a, d.area === a)).join(""))}
  ${group("How sore is it?", RH.SORENESS.map(([v, l]) => chip("rehabSore", v, l, d.sore === v)).join(""))}
  ${group("How long has it hurt?", RH.SINCE.map(([v, l]) => chip("rehabSince", v, l, d.since === v)).join(""))}
  ${group("Is any of this true?", RH.flagsFor(d.area).map(([v, l]) => chip("rehabFlag", v, l, (d.flags || []).includes(v))).join(""))}
  ${RH.warningsOf(d).length ? `<p class="safety-note">${I("warning")} See a clinician before you load it. ${(d.flags || []).includes("cauda") ? "Get care today. " : ""}Until then your program leaves this joint out.</p>` : ""}`;
}
export const newIntake = area => ({ area: RH.hasPlan(area) ? area : null, sore: "moderate", since: "new", flags: [] });
const draft = () => (ui.sheet?.name === "rehabStart" ? ui.sheet : ui.onboarding?.injured || null);

/** Setup: the switch on the goal step, and the step it adds. */
export const setupChoice = o => `<section class="card soft rehab-choice"><div class="row-between"><div><b>${I("bandage")} Coming back from an injury?</b><small>${o.injured ? "Rehab comes first. A goal is optional for now." : "Start with rehab, and build from there."}</small></div><button class="btn sm ${o.injured ? "pill-on" : ""}" data-act="obRehab" aria-pressed="${!!o.injured}">${o.injured ? "Added" : "Add Rehab"}</button></div></section>`;
export const setupStep = o => `<h2>${I("bandage")} What are you coming back from?</h2>${intake(o.injured)}<p class="caption">${REHAB_NOTE}</p>`;
export const setupReady = o => !!o.injured?.area;

function startSheet(s) {
  return `<div class="sheet-wrap"><div class="sheet small"><header><h2>Start rehab</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>
  ${intake(s)}<p class="caption">${REHAB_NOTE}</p>
  <footer class="row-end"><button class="btn" data-act="closeSheet">Cancel</button><button class="btn primary" data-act="rehabBegin" ${s.area ? "" : "disabled"}>${RH.warningsOf(s).length ? "Save" : "Start Rehab"}</button></footer></div></div>`;
}

// ---------- The score ----------
function scoreSheet(s) {
  const plans = T().programming?.rehab || {}, areas = (s.areas || [s.area]).filter(a => plans[a]);
  const head = `<div class="sheet-wrap"><div class="sheet small"><header><h2>${s.saved ? "Rehab" : "How sore is it now?"}</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>`;
  if (s.saved) return `${head}${s.saved.map(x => `<p>${esc(x)}</p>`).join("")}<footer class="row-end"><button class="btn primary" data-act="closeSheet">Done</button></footer></div></div>`;
  if (!areas.length) return "";
  const n = s.n || {};
  return `${head}${areas.map(a => `<p><b>${esc(a)}</b></p><div class="rehab-scale" role="group" aria-label="${esc(a)} soreness, 0 to 10">${Array.from({ length: 11 }, (_, i) => `<button type="button" class="chip ${n[a] === i ? "on" : ""}" data-act="rehabPick" data-area="${esc(a)}" data-v="${i}" aria-pressed="${n[a] === i}">${i}</button>`).join("")}</div>`).join("")}
  <p class="caption">0 is nothing, 10 is the worst you can imagine. Up to 3 is fine.</p>
  <footer class="row-end"><button class="btn" data-act="closeSheet">Not Now</button><button class="btn primary" data-act="rehabSaveScore" ${areas.some(a => n[a] != null) ? "" : "disabled"}>Save</button></footer></div></div>`;
}
/** After a workout with rehab in it: the joints still waiting for a score today. */
export function scoreDue(session, now = Date.now()) {
  const rehab = T().programming?.rehab || {}, today = new Date(now).toDateString();
  return RH.areasIn(session, rehab).filter(a => !(rehab[a].scores || []).some(x => new Date(x.at).toDateString() === today));
}

export function rehabSheets(s) {
  if (s.name === "rehabStart") return startSheet(s);
  if (s.name === "rehabScore") return scoreSheet(s);
  return "";
}

const pick = (key, v) => { const d = draft(); if (!d) return; d[key] = v; render(); };
Object.assign(actions, {
  rehabStart(el) { openSheet("rehabStart", newIntake(el.dataset.area)); },
  rehabArea(el) {
    const d = draft(), o = ui.onboarding; if (!d) return;
    if (o?.injured === d) o.injuries = [...new Set([...(o.injuries || []).filter(x => x !== d.area), el.dataset.v])]; // the injuries question later in setup shows it ticked
    d.area = el.dataset.v; d.flags = []; render();
  },
  rehabSore(el) { pick("sore", el.dataset.v); },
  rehabSince(el) { pick("since", el.dataset.v); },
  rehabFlag(el) { const d = draft(), v = el.dataset.v; if (d) pick("flags", (d.flags || []).includes(v) ? d.flags.filter(x => x !== v) : [...(d.flags || []), v]); },
  rehabBegin() {
    const s = ui.sheet; if (s?.name !== "rehabStart" || !RH.hasPlan(s.area)) return;
    const plan = PM.startRehab(T(), s.area, { sore: s.sore, since: s.since, flags: s.flags || [] }, Date.now());
    if (!plan) return;
    persist(); closeSheet(); ui.tab = "programs"; render();
    note(plan.blocked ? "See a clinician first. Your program leaves this joint out until then." : `${s.area} rehab added to your program.`);
  },
  /** The step-by-step sheet for one rehab move. */
  rehabHow(el) { openSheet("howTo", { ex: { name: el.dataset.name, baseName: el.dataset.name } }); },
  rehabScore(el) { openSheet("rehabScore", { areas: [el.dataset.area], n: {} }); },
  rehabPick(el) { const s = ui.sheet; if (s?.name !== "rehabScore") return; s.n = { ...(s.n || {}), [el.dataset.area]: Number(el.dataset.v) }; render(); },
  rehabSaveScore() {
    const s = ui.sheet; if (s?.name !== "rehabScore") return;
    const t = T(), scored = Object.entries(s.n || {}).filter(([a, n]) => t.programming?.rehab?.[a] && n >= 0 && n <= 10);
    if (!scored.length) return;
    const events = scored.flatMap(([a, n]) => PM.scoreRehab(t, a, n, Date.now()));
    persist();
    const high = scored.filter(([a, n]) => n >= 4 && !events.some(e => e.area === a)).map(([a]) => `Go easier on your ${a.toLowerCase()} next time: fewer reps or a smaller range.`);
    s.saved = events.length || high.length ? [...events.map(e => PM.rehabNews(e)), ...high] : ["Saved. That's within the safe range."];
    render();
  },
  rehabEnd(el) {
    const area = el.dataset.area;
    if (!PM.endRehab(T(), area, Date.now())) return;
    persist(); if (ui.sheet) closeSheet(); render(); note(`${area} rehab ended. Moves that load it are back in your program.`);
  },
});
