// views-checkin.mjs — the quick questions before and after a workout (checkins.mjs has the logic), the notes on the
// Program page and the Progress card.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { icon as I } from "./icons.mjs";
import { ui, persist, T, esc, note, actions, render, openSheet, closeSheet, val, unit } from "./core.mjs";
import * as CK from "./checkins.mjs";
import * as EF from "./effort.mjs";
import * as PG from "./program-generator.mjs";
import * as PM from "./program-model.mjs";
import * as RP from "./ramp.mjs";
import { roundToLoadable } from "./smart-coach.mjs";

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
  if (!checkinsOn()) return render();
  const today = CK.dayCheckin(T());
  if (!today) return openSheet("preCheck", { d: {} });
  if (today.pre) return usePre(today.pre, { reused: true });
  render();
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
  // A workout after a break or prior feedback may already have been eased on start (startTrim); avoid double-stacking.
  const done = a.startTrim || a.away || { factor: 1, rirAdd: 0 };
  const ans = T().customProgram?.answers || T().programming;
  const ownedFor = imp => PM.ownedList(imp, ans);
  const weightsUnit = ans?.weightsUnit || unit();
  let summary = advice?.text || "";
  // Veterans get an extra recovery day; a recently hammered muscle eases the day even when the check-in says fresh.
  const memDays = PG.yearsOf(ans) >= 10 ? 4 : 3;
  const mem = CK.recentlyHardMuscles(T().sessions, { days: memDays });
  if ((advice && (advice.mode || advice.factor < 1 || advice.rirAdd > 0 || pre.sore === "joints" || pre.sore === "muscles" || pre.stress === "high")) || mem.length) {
    const strat = CK.strategicAdjust(a.exercises, pre, {
      advice: done.factor < 1 && !advice.mode ? { ...advice, rirAdd: Math.max(0, (advice.rirAdd || 0) - done.rirAdd) } : advice,
      ownedFor, weightsUnit, unit: unit(), flagsOf: n => PG.injuryFlags(n), roundFallback: roundToLoadable,
      sessions: T().sessions, recoveryDays: memDays,
    });
    for (const e of a.exercises) EF.syncSetEffort(e);
    a.exercises.forEach((e, i) => {
      if (!e.ramp) return;
      const lift = a.exercises[i + 1];
      if (!lift || lift.skipped) { e.skipped = true; e.skipReason = "conditions"; e.closed = true; return; }
      const first = (lift.sets || []).find(s => s.weight > 0);
      if (!first) return;
      const imp = lift.implement || RP.implementOf(lift);
      const sets = RP.rampSets(first.weight, { unit: unit(), implement: imp, reps: lift.targetRepMin ?? 8, ownedWeights: ownedFor(imp), weightsUnit });
      e.sets = sets.map(s => ({ reps: s.reps, weight: s.weight, rir: 5, completed: false }));
    });
    pre.trim = advice.factor;
    if (strat.summary) summary = strat.summary;
  }
  a.pre = pre;
  persist(); render();
  if (advice && (advice.mode || advice.factor < 1 || pre.sore === "joints" || pre.sore === "muscles" || pre.stress === "high")) note(reused ? `Using your check-in from earlier today. ${summary}` : summary);
  else if (advice && !reused) note(summary);
}

const chips = (key, list, cur, label) => `<div class="chips" role="group" aria-label="${esc(label)}">${list.map(([v, a, b]) => `<button type="button" class="chip ${cur === v ? "on" : ""}" data-act="ckPick" data-k="${key}" data-v="${esc(String(v))}" aria-pressed="${cur === v}">${b ? `${a} ${esc(b)}` : esc(a)}</button>`).join("")}</div>`;
const areaChips = d => `<p class="caption">Where?</p><div class="chips" role="group" aria-label="Where">${CK.AREAS.map(a => `<button type="button" class="chip ${(d.areas || []).includes(a) ? "on" : ""}" data-act="ckArea" data-v="${esc(a)}" aria-pressed="${(d.areas || []).includes(a)}">${esc(a)}</button>`).join("")}</div>`;
const muscleChips = d => `<p class="caption">Which muscles?</p><div class="chips" role="group" aria-label="Which muscles">${CK.MUSCLES.map(a => `<button type="button" class="chip ${(d.areas || []).includes(a) ? "on" : ""}" data-act="ckArea" data-v="${esc(a)}" aria-pressed="${(d.areas || []).includes(a)}">${esc(a)}</button>`).join("")}</div>`;
/** "Anything going on today?" (7.65.0): pick as many as apply; today's workouts adjust by tier, tomorrow is normal. */
const conditionChips = d => `<div class="chips" role="group" aria-label="Anything going on today">${CK.CONDITIONS.map(([id, label]) => `<button type="button" class="chip ${(d.conditions || []).includes(id) ? "on" : ""}" data-act="ckCondition" data-v="${id}" aria-pressed="${(d.conditions || []).includes(id)}">${esc(label)}</button>`).join("")}</div>`;

export function checkinSheets(s) {
  if (s.name === "preCheck") {
    const d = s.d;
    return `<div class="sheet-wrap"><div class="sheet small"><header><h2>Quick check-in</h2><button class="x" data-act="ckPreSkip" aria-label="Skip">${I("close")}</button></header>
    <p class="caption">Today's workout adjusts to how you feel. All optional.</p>
    <p><b>Energy today</b></p>${chips("energy", CK.ENERGY, d.energy, "Energy today")}
    <p><b>Sleep last night</b></p>${chips("sleep", CK.SLEEP, d.sleep, "Sleep last night")}
    <p><b>Body</b></p>${chips("sore", CK.SORE, d.sore, "Body")}${d.sore === "joints" ? areaChips(d) : d.sore === "muscles" ? muscleChips(d) : ""}
    <p><b>Stress</b></p>${chips("stress", CK.STRESS, d.stress, "Stress")}
    <p><b>Anything going on today?</b></p>${conditionChips(d)}
    <p class="caption">Pick any that apply.</p>
    <footer class="row-end"><button class="btn" data-act="ckPreSkip">Skip</button><button class="btn primary" data-act="ckPreSave">Start</button></footer></div></div>`;
  }
  if (s.name === "postCheck") {
    const d = s.d;
    return `<div class="sheet-wrap"><div class="sheet small"><header><h2>How did that go?</h2><button class="x" data-act="closeSheet" aria-label="Back to the workout">${I("close")}</button></header>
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
    if (k === "sore" && d.sore !== "joints" && d.sore !== "muscles") delete d.areas;
    if (k === "pain" && !["mild", "sharp"].includes(d.pain)) delete d.areas;
    render();
  },
  ckArea(el) {
    const d = ui.sheet?.d; if (!d) return;
    const a = el.dataset.v; d.areas = (d.areas || []).includes(a) ? d.areas.filter(x => x !== a) : [...(d.areas || []), a];
    render();
  },
  ckCondition(el) {
    const d = ui.sheet?.d; if (!d) return;
    const c = el.dataset.v; d.conditions = (d.conditions || []).includes(c) ? d.conditions.filter(x => x !== c) : [...(d.conditions || []), c];
    render();
  },
  ckPreSkip() {
    const t = T(); closeSheet();
    if (t) { t.dayCheckin = CK.rememberDay(null); persist(); } // skipped: asked again at the next workout until exercises are done (8.12.0)
  },
  ckPreSave() {
    const t = T(), pre = CK.normalizePre(ui.sheet?.d);
    closeSheet();
    t.dayCheckin = CK.rememberDay(pre); persist(); // later workouts today reuse these answers (or skip, when none were given)
    usePre(pre);
  },
  ckPostSkip() { const a = T().active; if (a) a.postSkipped = true; closeSheet(); actions.finishWorkoutNow(); },
  ckPostSave() {
    const a = T().active, d = { ...(ui.sheet?.d || {}), note: val("ckNote") };
    closeSheet();
    if (a) a.post = CK.normalizePost(d);
    actions.finishWorkoutNow();
  },
});

/** A line inside the open workout that stays on screen when today's check-in trimmed the loads (the pop-up note is short-lived). */
export function activeNote(a) {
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
  return CK.flags(t.sessions).slice(0, 2).map(f => `<section class="card banner checkin-flag"><div><b>${I("compass")} ${f.tone === "warn" ? "From your check-ins" : "From your check-ins: room to push"}</b><small>${esc(f.text)}</small></div></section>`).join("");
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
