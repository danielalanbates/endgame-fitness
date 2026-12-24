// views-pain.mjs — the built-in pain plan sheet and the Program page's form/pain notes. Nothing here emails anyone.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { icon as I } from "./icons.mjs";
import { ui, T, openSheet, esc, actions, render, persist, note, saveAnswersToAccount } from "./core.mjs";
import * as PM from "./program-model.mjs";
import * as PP from "./pain-plan.mjs";
import * as PH from "./pain-hold.mjs";
import * as RH from "./rehab.mjs";

const EMOJI = { stop: "stop", watch: "warning", clear: "check" };
const dateText = sec => new Date(sec * 1000).toLocaleDateString(undefined, { month: "long", day: "numeric" });

/** What is being protected right now, each with a way to ease it back in or cancel it, after one confirmation. */
function protectionCard(t, s) {
  const held = PM.protections(t);
  if (!held.length) return "";
  const asked = held.filter(p => s.confirm === "all" || s.confirm === p.id);
  const easing = s.mode === "ease" && asked.length === 1 && asked[0].ease;
  const r = PM.easeRamp(t), pct = n => `${Math.round(n * 100)}%`, weeks = `${r.weeks} week${r.weeks === 1 ? "" : "s"}`;
  const body = easing
    ? `<p><b>Ease ${esc(asked[0].label)} back in?</b></p>
      <p>Its usual lifts come back at ${pct(r.start)} of what you lifted before and climb ${pct(r.step)} each week, so you are back to full in about ${weeks}. Rehab moves still open your training days.</p>
      <p class="safety-note">${I("warning")} If your check-ins or pain log say 5 out of 10 or more, it steps back to lighter work. Training on an injury can make it worse, and that risk is yours.</p>
      <div class="row-end"><button class="btn sm" data-act="protectKeep">Keep Protection</button><button class="btn sm primary" data-act="protectEase">Yes, Ease It In</button></div>`
    : asked.length
    ? `<p><b>Cancel protection for ${esc(asked.map(p => p.label).join(", "))}?</b></p>
      <p class="safety-note">${I("warning")} Moves that load it can come back, and its rehab plan ends. Training on an injury can make it worse, and that risk is yours. New pain you log still counts.</p>
      <div class="row-end"><button class="btn sm" data-act="protectKeep">Keep Protection</button><button class="btn sm danger" data-act="protectCancel">Yes, Cancel It</button></div>`
    : `${held.map(p => `<div class="row-between"><div><b>${esc(p.label)}</b><br><small class="muted">${esc(p.why)}</small></div><div class="row-end">${p.ease ? `<button class="btn sm" data-act="protectEaseAsk" data-id="${esc(p.id)}">Ease Back In</button>` : ""}<button class="btn sm" data-act="protectAsk" data-id="${esc(p.id)}">Cancel Protection</button></div></div>`).join("")}
      ${held.some(p => p.ease) ? `<p class="caption">Ease Back In brings its usual lifts back lighter and builds them up over about ${weeks}. Cancel Protection brings them back at once.</p>` : ""}
      ${held.length > 1 ? `<div class="row-end"><button class="btn sm" data-act="protectAsk" data-id="all">Cancel All</button></div>` : ""}`;
  return `<section class="card soft"><h4>${I("bandage")} Injury protection is on</h4>${body}</section>`;
}

/** The "Pain plan" sheet: what the program already did, what to do now, how to come back, and when to get medical care. */
export function painSheets(s) {
  if (s.name !== "painPlan") return null;
  const t = T(), now = Math.floor(Date.now() / 1000);
  const injuries = t.programming?.injuries || t.customProgram?.answers?.injuries || [];
  const h = PH.holdInputs(t, now * 1000); // hold length by goal level, check-in pain counted, early releases (pain-hold.mjs)
  const plan = PP.painPlan({ exercise: s.exercise || null, area: s.area || null, events: h.pain, checkins: h.checkins, holdDays: h.holdDays, injuries, now });
  const areas = PP.AREAS.map(a => `<button type="button" class="chip ${plan.area === a ? "on" : ""}" data-act="painPlanArea" data-v="${esc(a)}" aria-pressed="${plan.area === a}">${esc(PP.areaLabel(a))}</button>`).join("");
  return `<div class="sheet-wrap"><div class="sheet small"><header><h2>Pain plan</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>
    <p class="caption">${plan.exercise ? `${esc(plan.exercise)} · ` : ""}Everything here stays in the app: nothing is sent to anyone. General guidance, not medical advice.</p>
    ${protectionCard(t, s)}
    <p><b>Where does it hurt?</b></p><div class="chips" role="group" aria-label="Where it hurts">${areas}</div>
    ${plan.area ? "" : `<p class="caption">Pick the area to see tips for it. These are general tips for any sore spot.</p>`}
    <section class="card soft pain-plan pain-plan-${plan.level}"><b>${I(EMOJI[plan.level])} ${esc(plan.headline)}</b>${plan.clearsOn ? `<p>If you log no new pain, your program brings it back on its own at the start of your first microcycle after <b>${esc(dateText(plan.clearsOn))}</b>, or sooner if your check-ins say it feels fine.</p>` : ""}</section>
    ${plan.kindNote ? `<p>${esc(plan.kindNote)}</p>` : ""}
    <h4>What your program has already done</h4><ul>${plan.appDid.map(x => `<li>${esc(x)}</li>`).join("")}</ul>
    <h4>What to do now</h4><ul><li><b>Avoid:</b> ${esc(plan.avoid)}</li><li><b>Still fine:</b> ${esc(plan.train)}</li><li><b>Gentle care:</b> ${esc(plan.care)}</li></ul>
    <h4>Coming back</h4><ol>${plan.comeBack.map(x => `<li>${esc(x)}</li>`).join("")}</ol>
    <h4>Stop and get medical care if</h4><ul class="safety-note">${plan.redFlags.map(x => `<li>${esc(x)}</li>`).join("")}</ul>
    ${plan.area && RH.hasPlan(plan.area) && !T().programming?.rehab?.[plan.area] ? `<p><button class="btn primary" data-act="rehabStart" data-area="${esc(plan.area)}">Start ${esc(plan.area.toLowerCase())} rehab</button></p><p class="caption">Gentle moves first, then strength, then your usual lifts again.</p>` : ""}
    <footer class="row-end">${plan.exercise ? `<button class="btn" data-act="painPlanLog">Log how it feels</button>` : ""}<button class="btn primary" data-act="closeSheet">Done</button></footer></div></div>`;
}

Object.assign(actions, {
  painPlan(el) { openSheet("painPlan", { exercise: el.dataset.ex || null, area: el.dataset.area || null }); },
  painPlanArea(el) { if (ui.sheet?.name !== "painPlan") return; ui.sheet.area = ui.sheet.area === el.dataset.v ? null : el.dataset.v; render(); },
  protectAsk(el) { if (ui.sheet?.name !== "painPlan") return; ui.sheet.confirm = el.dataset.id; ui.sheet.mode = "cancel"; render(); },
  protectEaseAsk(el) { if (ui.sheet?.name !== "painPlan") return; ui.sheet.confirm = el.dataset.id; ui.sheet.mode = "ease"; render(); },
  protectKeep() { if (ui.sheet?.name !== "painPlan") return; ui.sheet.confirm = null; ui.sheet.mode = null; render(); },
  protectEase() {
    const s = ui.sheet; if (s?.name !== "painPlan" || s.mode !== "ease" || !s.confirm) return;
    const t = T(), labels = PM.easeProtection(t, [s.confirm], Date.now());
    s.confirm = null; s.mode = null;
    if (!labels.length) return render();
    persist(); saveAnswersToAccount(); render();
    note(`${labels.join(", ")} is easing back in, starting lighter.${t.active ? " Your open workout keeps its current moves." : ""}`);
  },
  protectCancel() {
    const s = ui.sheet; if (s?.name !== "painPlan" || !s.confirm) return;
    const t = T(), ids = s.confirm === "all" ? PM.protections(t).map(p => p.id) : [s.confirm];
    const labels = PM.cancelProtection(t, ids, Date.now());
    s.confirm = null; s.mode = null;
    if (!labels.length) return render();
    persist(); saveAnswersToAccount(); render();
    note(`Protection cancelled for ${labels.join(", ")}.${t.active ? " In your open workout, undo any skipped moves." : ""}`);
  },
  painPlanLog() { const ex = ui.sheet?.exercise; if (ex) openSheet("logPain", { exercise: ex }); },
  /** "See the how-to" on a form note: the same step-by-step sheet the ? button opens. */
  howToLift(el) { const name = el.dataset.name; if (name) openSheet("howTo", { ex: { name, baseName: name } }); },
});
