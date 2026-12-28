// views-skip.mjs — "Skip This Workout": the reason list (one pick is required) and the dragon pop-up that "thinks" while the program
// is remade for the player, then shows what changed.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// The rules are in skip-reasons.mjs (what each reason changes, and why) and skip-workout.mjs (applying them). This file only draws
// and saves. See Docs/SKIP_WORKOUT.md.
import { icon as I } from "./icons.mjs";
import { store, ui, persist, cur, T, esc, val, note, actions, render, openSheet, closeSheet, saveAnswersToAccount, syncPainLog } from "./core.mjs";
import * as L from "./local-game.mjs";
import * as SR from "./skip-reasons.mjs";
import * as SW from "./skip-workout.mjs";
import { PAIN_AREAS } from "./pain-rules.mjs";

/** How long the dragon thinks: long enough to read as "working", short enough not to annoy. Reduced motion: a short pause only. */
export const THINK_MS = 2200, THINK_MS_REDUCED = 700;
const reducedMotion = () => !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

/** The button on the Workouts page. `w` is the page's schedule entry; it shows only when that is the workout a skip would skip. */
export function skipButton(t, w) {
  const sk = SW.skippable(t);
  if (!sk || !w || (w !== sk.w && !(sk.k && w.dayOfWeek === sk.w.dayOfWeek))) return "";
  return `<button class="btn wide skip-btn" data-act="skipOpen">Skip This Workout</button>`;
}
/** "Skipped today" for a weekly program whose workout today was skipped. */
export const skippedTag = (t, w) => w && w === SW.skippedTodayWorkout(t) ? ` <span class="tag">Skipped today</span>` : "";

const reasonRow = (r, on) => `<button type="button" class="skip-reason ${on ? "on" : ""}" data-act="skipPick" data-v="${r.id}" aria-pressed="${on}"><span class="skip-icon" aria-hidden="true">${I(r.icon, { size: 22 })}</span><span><b>${esc(r.label)}</b><small>${esc(r.hint)}</small></span></button>`;

/** Skipped workouts log for the History sheet: date, workout, reason icon/label, and optional note. */
export function skipHistoryHtml(t) {
  const list = SR.cleanSkips(t?.workoutSkips).slice().reverse().slice(0, 30);
  if (!list.length) return "";
  const rows = list.map(sk => {
    const r = SR.reasonById(sk.reason);
    const reasonText = sk.reason === "pain" && sk.area ? `${r?.label || "Pain"} (${sk.area}${sk.hurt === "bad" ? ", severe" : ", achy"})` : (r?.label || sk.reason);
    return `<li class="skip-hist-row"><span class="skip-icon sm" aria-hidden="true">${I(r?.icon || "note", { size: 18 })}</span><div class="skip-hist-body"><b>${esc(sk.k ? `Day ${sk.k}: ` : "")}${esc(sk.label)}</b><small>${new Date(sk.at).toLocaleDateString()} · ${esc(reasonText)}</small>${sk.note ? `<p class="skip-hist-note">${esc(sk.note)}</p>` : ""}</div></li>`;
  }).join("");
  return `<details class="skip-history"${list.length <= 5 ? " open" : ""}><summary>Skipped workouts (${list.length})</summary><ul class="skip-hist-list">${rows}</ul></details>`;
}

function whySheet(s) {
  const t = T(), d = s.d, sk = SW.skippable(t);
  if (!sk) return `<div class="alert-wrap"><div class="alert"><h3>Nothing to skip</h3><p>There's no workout waiting today.</p><button class="btn primary" data-act="closeSheet">OK</button></div></div>`;
  const ready = d.reason && (d.reason !== "pain" || (d.area && d.hurt));
  const preview = ready ? SW.previewSkip(t, d.reason, { area: d.area, hurt: d.hurt }).lines : [];
  const pain = d.reason === "pain" ? `<p><b>Where does it hurt?</b></p><div class="chips" role="group" aria-label="Where does it hurt">${PAIN_AREAS.map(a => `<button type="button" class="chip ${d.area === a ? "on" : ""}" data-act="skipArea" data-v="${esc(a)}" aria-pressed="${d.area === a}">${esc(a)}</button>`).join("")}</div>
    <p><b>How bad is it?</b></p><div class="chips" role="group" aria-label="How bad">${SR.HURT.map(([v, label]) => `<button type="button" class="chip ${d.hurt === v ? "on" : ""}" data-act="skipHurt" data-v="${v}" aria-pressed="${d.hurt === v}">${esc(label)}</button>`).join("")}</div>` : "";
  const noteLabel = d.reason === "other" ? "Why are you skipping? (optional)" : "Add a note (optional)";
  const notePlaceholder = d.reason === "other" ? "e.g. family event, weather, extra recovery day" : "Anything else to remember about today";
  return `<div class="sheet-wrap"><div class="sheet small skip-sheet" role="dialog" aria-modal="true" aria-labelledby="skipTitle"><header><h2 id="skipTitle">Skip ${esc(sk.k ? `Day ${sk.k}: ` : "")}${esc(sk.label)}?</h2><button class="x" data-act="closeSheet" aria-label="Keep the workout">${I("close")}</button></header>
    <p class="caption">Pick why. Your answer shapes your program from here on.</p>
    <div class="skip-reasons" role="group" aria-label="Why are you skipping">${SR.SKIP_REASONS.map(r => reasonRow(r, d.reason === r.id)).join("")}</div>
    ${pain}
    <label class="field skip-note">${noteLabel}<textarea name="skipNote" rows="2" maxlength="200" placeholder="${notePlaceholder}" data-input="skipNote">${esc(d.note || "")}</textarea></label>
    ${preview.length ? `<div class="skip-preview"><b>What happens</b><ul>${preview.map(l => `<li>${esc(l)}</li>`).join("")}</ul></div>` : ""}
    <footer class="row-end"><button class="btn" data-act="closeSheet">Keep Workout</button><button class="btn primary" data-act="skipConfirm" ${ready ? "" : "disabled"}>Skip Workout</button></footer></div></div>`;
}

function thinkSheet(s) {
  const r = s.result;
  if (!s.done) {
    const steps = r.rebuilt ? ["Reading why you skipped…", "Remaking your program…", "Checking every week still fits…"] : ["Reading why you skipped…", "Updating your plan…", "Saving it for next time…"];
    return `<div class="alert-wrap skip-think-wrap"><div class="alert skip-think" role="status" aria-live="polite">
      <div class="skip-dragon" aria-hidden="true"><span class="skip-glow"></span><img src="./dragon-logo.webp" alt="" width="132" height="132"></div>
      <h3>${r.rebuilt ? "Remaking your program" : "Updating your plan"}</h3>
      <div class="skip-steps">${steps.map((x, i) => `<span style="--i:${i}">${esc(x)}</span>`).join("")}</div>
      <div class="skip-dots" aria-hidden="true"><i></i><i></i><i></i></div></div></div>`;
  }
  const changes = (r.changes || []).slice(0, 5);
  return `<div class="alert-wrap"><div class="alert skip-done" role="dialog" aria-modal="true" aria-labelledby="skipDoneTitle">
    <img class="skip-done-dragon" src="./dragon-logo.webp" alt="" width="64" height="64">
    <h3 id="skipDoneTitle">${esc(r.k ? `Day ${r.k}: ` : "")}${esc(r.label)} skipped</h3>
    ${r.note ? `<p class="skip-saved-note"><b>Why:</b> ${esc(r.note)}</p>` : ""}
    <ul class="skip-lines">${r.lines.map(l => `<li>${esc(l)}</li>`).join("")}</ul>
    ${changes.length ? `<p><b>What changed in your program</b></p><ul class="skip-lines">${changes.map(c => `<li>${esc(typeof c === "string" ? c : c.text || "")}</li>`).join("")}</ul>` : ""}
    <button class="btn primary" data-act="skipDone">OK</button></div></div>`;
}

export function skipSheets(s) {
  if (s.name === "skipWhy") return whySheet(s);
  if (s.name === "skipThink") return thinkSheet(s);
  return null;
}

globalThis.__inputs = Object.assign(globalThis.__inputs || {}, {
  skipNote(el) {
    const d = ui.sheet?.d;
    if (d) d.note = String(el.value || "").slice(0, 200);
  },
});

let thinkTimer = null;
Object.assign(actions, {
  skipOpen() {
    if (!SW.skippable(T())) return note("There's no workout to skip today.");
    openSheet("skipWhy", { d: {} });
  },
  skipPick(el) {
    const d = ui.sheet?.d; if (!d) return;
    d.reason = el.dataset.v;
    if (d.reason !== "pain") { delete d.area; delete d.hurt; }
    render();
  },
  skipArea(el) { const d = ui.sheet?.d; if (d) { d.area = el.dataset.v; render(); } },
  skipHurt(el) { const d = ui.sheet?.d; if (d) { d.hurt = el.dataset.v; render(); } },
  skipConfirm() {
    const d = ui.sheet?.d; if (!d) return;
    const typed = val("skipNote");
    if (typed) d.note = String(typed).slice(0, 200);
    const t = T(), id = cur().id;
    let painLogged = false;
    const r = SW.applySkip(t, d, { logPain: ev => { L.logPain(store, id, ev); painLogged = true; } });
    if (!r.ok) return note(r.why);
    ui.browseIdx = null; ui.browseCycle = null;
    persist();
    if (painLogged) syncPainLog(id);
    saveAnswersToAccount({ edited: false, reason: "answers" }); // the skip log rides with the saved answers (account-sync.mjs)
    openSheet("skipThink", { result: r, done: false });
    clearTimeout(thinkTimer);
    thinkTimer = setTimeout(() => { if (ui.sheet?.name === "skipThink") { ui.sheet.done = true; render(); } }, reducedMotion() ? THINK_MS_REDUCED : THINK_MS);
  },
  skipDone() { clearTimeout(thinkTimer); closeSheet(); },
});
