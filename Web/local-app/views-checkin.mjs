// views-checkin.mjs — the quick questions before and after a workout (checkins.mjs has the logic), the notes on the
// Program page and the Progress card.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { icon as I } from "./icons.mjs";
import { ui, persist, T, esc, note, actions, render, openSheet, closeSheet, val, bannerOff, bannerDismiss, toTop } from "./core.mjs";
import * as CK from "./checkins.mjs";
import { setsOpen } from "./workout-exit.mjs";

/** Asked unless the player turned it off in Settings. */
export const checkinsOn = (t = T()) => t?.settings?.checkins !== false;
/** Light sessions are not asked about. */
export const askAbout = w => !(w && !Number.isInteger(w.dayIndex) && ["Recovery Session", "Steps Walk", "Rehab"].includes(w.workoutType));
/**
 * Asked once a day, before the day's first workout (7.41.0). Later workouts that day reuse those answers without asking.
 * A skip only sticks once exercises have been done (8.12.0): skipped with nothing logged yet, the sheet comes up again
 * at the next workout start (checkins.mjs dayCheckin).
 */
export function askBefore() {
  if (!checkinsOn()) { render(); return toTop(); }
  const today = CK.dayCheckin(T());
  if (!today) { openSheet("preCheck", { d: {} }); return toTop(); } // the workout behind the questions opens at its top
  if (today.pre) return usePre(today.pre, { reused: true });
  render(); toTop();
}
/** Put the answers on the open workout: a low readiness trims planned loads a little and asks for a rep in reserve.
 *  Conditions (7.65.0) alter the day by tier: mild trims further and caps intensity, moderate skips the hard work so
 *  only light work stays, severe recommends rest and leaves only very light movement. Skips fold away for today and can
 *  be undone; the saved program and mesocycle are never rewritten. */
function usePre(pre, { reused = false } = {}) {
  const a = T().active;
  if (!a || !pre) return render();
  pre = { ...pre }; delete pre.trim;
  const advice = CK.adviceFor(pre);
  a.pre = pre;
  // One adjustment for the day: the check-in is combined with what was already known at the start (a break, the last
  // workout's feel, a skipped day) and the open lifts are prescribed again with it (views-train.mjs applyDay).
  const summary = actions.applyDay?.() || advice?.text || "";
  if (advice && advice.factor < 1) a.pre.trim = advice.factor;
  // What the check-in said stays at the top of the workout (activeNote): the pop-up is gone in seconds.
  if (summary) a.preNote = summary; else delete a.preNote;
  persist(); render(); toTop();
  if (advice && (advice.mode || advice.factor < 1 || pre.sore === "joints" || pre.sore === "muscles" || pre.stress === "high")) note(reused ? `Using your check-in from earlier today. ${summary}` : summary);
  else if (advice && !reused) note(summary || advice.text);
}

const chips = (key, list, cur, label) => `<div class="chips" role="group" aria-label="${esc(label)}">${list.map(([v, a, b]) => `<button type="button" class="chip ${cur === v ? "on" : ""}" data-act="ckPick" data-k="${key}" data-v="${esc(String(v))}" aria-pressed="${cur === v}">${b ? `${a} ${esc(b)}` : esc(a)}</button>`).join("")}</div>`;
/** A pick-any list of places. `key` is the answer it fills: "areas" (pain after the workout), "joints" or "muscles" (soreness before it). */
const placeChips = (d, key, list, label) => `<p class="caption">${label}</p><div class="chips" role="group" aria-label="${label}">${list.map(a => `<button type="button" class="chip ${(d[key] || []).includes(a) ? "on" : ""}" data-act="ckArea" data-k="${key}" data-v="${esc(a)}" aria-pressed="${(d[key] || []).includes(a)}">${esc(a)}</button>`).join("")}</div>`;
const areaChips = d => placeChips(d, "areas", CK.AREAS, "Where?");
/** Body: fresh, or sore muscles, sore joints or both, each with its own places. */
const soreChips = d => {
  const kinds = d.soreKinds || [], on = v => (v === "none" ? d.sore === "none" : kinds.includes(v));
  return `<div class="chips" role="group" aria-label="Body">${CK.SORE.map(([v, label]) => `<button type="button" class="chip ${on(v) ? "on" : ""}" data-act="ckSore" data-v="${v}" aria-pressed="${on(v)}">${esc(label)}</button>`).join("")}</div>
  ${kinds.includes("muscles") ? placeChips(d, "muscles", CK.MUSCLES, "Which muscles?") : ""}${kinds.includes("joints") ? placeChips(d, "joints", CK.JOINTS, "Which joints?") : ""}`;
};
/** "Anything going on today?" (7.65.0): pick as many as apply; today's workouts adjust by tier, tomorrow is normal. */
const conditionChips = d => `<div class="chips" role="group" aria-label="Anything going on today">${CK.CONDITIONS.map(([id, label]) => `<button type="button" class="chip ${(d.conditions || []).includes(id) ? "on" : ""}" data-act="ckCondition" data-v="${id}" aria-pressed="${(d.conditions || []).includes(id)}">${esc(label)}</button>`).join("")}</div>`;

export function checkinSheets(s) {
  if (s.name === "preCheck") {
    const d = s.d;
    return `<div class="sheet-wrap"><div class="sheet small"><header><h2>Quick check-in</h2><button class="x" data-act="ckPreSkip" aria-label="Skip">${I("close")}</button></header>
    <p class="caption">Today's workout adjusts to how you feel. All optional.</p>
    <p><b>Energy today</b></p>${chips("energy", CK.ENERGY, d.energy, "Energy today")}
    <p><b>Sleep last night</b></p>${chips("sleep", CK.SLEEP, d.sleep, "Sleep last night")}
    <p><b>Body</b> <small class="muted">Pick both if both are sore.</small></p>${soreChips(d)}
    <p><b>Stress</b></p>${chips("stress", CK.STRESS, d.stress, "Stress")}
    <p><b>Anything going on today?</b></p>${conditionChips(d)}
    <p class="caption">Pick any that apply.</p>
    <footer class="row-end"><button class="btn" data-act="ckPreSkip">Skip</button><button class="btn primary" data-act="ckPreSave">Start</button></footer></div></div>`;
  }
  if (s.name === "postCheck") {
    const d = s.d, nothingLeft = setsOpen(T().active) === 0;
    return `<div class="sheet-wrap"><div class="sheet small"><header><h2>How did that go?</h2><button class="x" data-act="ckPostBack" aria-label="${nothingLeft ? "Finish without answering" : "Back to the workout"}">${I("close")}</button></header>
    <p class="caption">All optional.</p>
    <p><b>Any pain?</b></p>${chips("pain", CK.PAIN, d.pain, "Pain")}${d.pain === "mild" || d.pain === "sharp" ? areaChips(d) : ""}
    ${d.pain === "sharp" ? `<p class="caption safety-note">${I("warning")} Sharp pain means stop. Log it in the exercise's menu (the three dots), and see a clinician if it doesn't settle.</p>` : ""}
    <p><b>How hard did it feel?</b></p>${chips("effort", CK.EFFORT, d.effort, "How hard")}
    <p><b>Energy left</b></p>${chips("energy", CK.AFTER, d.energy, "Energy left")}
    <label class="field">Anything else? (optional)<input name="ckNote" maxlength="200" value="${esc(d.note || "")}" placeholder="e.g. left knee twinged on lunges"></label>
    <footer class="row-end"><button class="btn" data-act="ckPostSkip">Skip</button><button class="btn primary" data-act="ckPostSave">Save and finish</button></footer></div></div>`;
  }
  return null;
}

Object.assign(actions, {
  ckPick(el) {
    const d = ui.sheet?.d; if (!d) return;
    const k = el.dataset.k, v = ["energy"].includes(k) ? Number(el.dataset.v) : el.dataset.v;
    d[k] = d[k] === v ? undefined : v;
    if (k === "pain" && !["mild", "sharp"].includes(d.pain)) delete d.areas;
    render();
  },
  /** Body: "Feeling fresh" stands alone; sore muscles and sore joints switch on and off one by one, each keeping its own places. */
  ckSore(el) {
    const d = ui.sheet?.d; if (!d) return;
    const v = el.dataset.v, kinds = d.soreKinds || [];
    if (v === "none") { d.sore = d.sore === "none" ? undefined : "none"; d.soreKinds = []; delete d.muscles; delete d.joints; }
    else {
      d.sore = undefined;
      d.soreKinds = kinds.includes(v) ? kinds.filter(x => x !== v) : [...kinds, v];
      if (!d.soreKinds.includes(v)) delete d[v];
    }
    render();
  },
  ckArea(el) {
    const d = ui.sheet?.d; if (!d) return;
    const key = ["joints", "muscles"].includes(el.dataset.k) ? el.dataset.k : "areas", a = el.dataset.v;
    d[key] = (d[key] || []).includes(a) ? d[key].filter(x => x !== a) : [...(d[key] || []), a];
    render();
  },
  ckCondition(el) {
    const d = ui.sheet?.d; if (!d) return;
    const c = el.dataset.v; d.conditions = (d.conditions || []).includes(c) ? d.conditions.filter(x => x !== c) : [...(d.conditions || []), c];
    render();
  },
  ckPreSkip() {
    const t = T(); closeSheet(); toTop();
    if (t) { t.dayCheckin = CK.rememberDay(null); persist(); } // skipped: asked again at the next workout until exercises are done (8.12.0)
  },
  ckPreSave() {
    const t = T(), pre = CK.normalizePre(ui.sheet?.d);
    closeSheet();
    t.dayCheckin = CK.rememberDay(pre); persist(); // later workouts today reuse these answers (or skip, when none were given)
    usePre(pre); toTop();
  },
  ckPostSkip() { const a = T().active; if (a) a.postSkipped = true; closeSheet(); actions.finishWorkoutNow(); },
  /** Closing the after-workout questions: with nothing left open it finishes the workout (closing it used to leave
   *  the workout in progress forever, so Home kept saying to finish it); otherwise it goes back to the workout. */
  ckPostBack() { const a = T().active; if (!a) return closeSheet(); if (setsOpen(a) === 0) { a.postSkipped = true; closeSheet(); actions.finishWorkoutNow(); } else closeSheet(); },
  ckPostSave() {
    const a = T().active, d = { ...(ui.sheet?.d || {}), note: val("ckNote") };
    closeSheet();
    if (a) a.post = CK.normalizePost(d);
    actions.finishWorkoutNow();
  },
});

/** A line inside the open workout that stays on screen when today's check-in trimmed the loads (the pop-up note is short-lived). */
export function activeNote(a) {
  // Workouts started before the day had one note keep their separate lines.
  if (a?.dayNote != null) {
    const text = a.dayNote || a.preNote || "";
    if (!text || bannerOff(T(), "dayNote", `${a.id}:${text}`)) return "";
    return `<div class="checkin-note" role="note">${I("compass")}<p>${esc(text)}</p>${bannerDismiss("dayNote", `${a.id}:${text}`, `<span class="sr-only">Dismiss</span>${I("close")}`, "x")}</div>`;
  }
  const adv = a?.pre ? CK.adviceFor(a.pre) : null;
  return `${a?.away ? `<p class="caption checkin-note" role="note">${I("hand")} ${esc(a.away.text)}</p>` : ""}${a?.feedback ? `<p class="caption checkin-note" role="note">${I("chat")} ${esc(a.feedback.text)}</p>` : ""}${a?.skipTrim?.text ? `<p class="caption checkin-note" role="note">${I("flame")} ${esc(a.skipTrim.text)}</p>` : ""}${adv && adv.factor < 1 ? `<p class="caption checkin-note" role="note">${I("compass")} ${esc(adv.text)}</p>` : ""}`;
}
/** "How you felt" lines for the session summary and the workout detail. */
export function checkinBlock(session) {
  const lines = CK.describe(session?.checkin);
  return lines.length ? `<div class="learned"><b>${I("compass")} How you felt</b>${lines.map(l => `<p class="caption">${esc(l)}</p>`).join("")}</div>` : "";
}
/** Notes on the Program page from the latest check-ins. */
export function checkinBanners(t) {
  return CK.flags(t.sessions).filter(f => !bannerOff(t, `checkin:${f.tone}`, f.text)).slice(0, 2).map(f => `<section class="card banner checkin-flag"><div><b>${I("compass")} ${f.tone === "warn" ? "From your check-ins" : "From your check-ins: room to push"}</b><small>${esc(f.text)}</small></div><div class="row-end">${bannerDismiss(`checkin:${f.tone}`, f.text)}</div></section>`).join("");
}
const BARS = "▁▂▃▄▅▆▇█";
/** Progress tab card: how the player has been feeling over the last 4 weeks. */
export function checkinCard(t) {
  const s = CK.summarize(t.sessions);
  if (!s.n) return "";
  const spark = s.readinessSeries.map(r => (r == null ? "·" : BARS[Math.min(7, Math.floor(r / 12.5))])).join("");
  return `<section class="card"><h3>${I("compass")} How you've been feeling</h3><p class="caption">From your quick check-ins over the last 4 weeks (${s.n} workout${s.n === 1 ? "" : "s"}).</p>
  ${s.readiness != null ? `<div class="row-between"><span>Readiness before workouts</span><b>${s.readiness}/100</b></div><p class="caption" aria-label="Readiness over your last workouts" style="letter-spacing:2px;font-size:1.2rem">${esc(spark)}</p>` : ""}
  ${s.effortLabel ? `<div class="row-between"><span>How workouts felt</span><b>${esc(s.effortLabel)}</b></div>` : ""}
  ${s.energyAfter != null ? `<div class="row-between"><span>Energy after (1 to 5)</span><b>${s.energyAfter}</b></div>` : ""}
  ${s.areas.length ? `<div class="row-between"><span>Sore or achy most often</span><b>${esc(s.areas.slice(0, 2).map(a => `${a.area} (${a.n})`).join(", "))}</b></div>` : ""}
  ${s.rough ? `<div class="row-between"><span>Workouts started feeling rough</span><b>${s.rough}</b></div>` : ""}</section>`;
}
