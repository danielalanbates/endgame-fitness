// views-work.mjs — the exercise timer: a Start button on timed exercises and a bar that counts, beeps and ticks the sets.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
//
// The clock rules, the plans and the beeps live in work-timer.mjs (pure, tested). This file draws the Start buttons and the bar,
// runs the clock, plays the beeps (following Settings → Vibration and Timer sounds) and ticks the sets as they finish:
//  - Tap ▶ Start on a plank, a cardio block, a stretch, an interval session, an AMRAP or an EMOM. A short get-ready, then the clock.
//  - When a hold or cardio block ends its set ticks itself (which starts the usual rest timer); intervals tick each set as its
//    hard part ends. AMRAP and EMOM only keep time: the score is yours to log.
//  - Pause, resume, or stop early and log what you did. The clock counts real time, so a phone that slept catches up, and the
//    timer is saved with the workout so it survives a page reload. The screen is kept awake while it runs.
import { icon as I } from "./icons.mjs";
import { ui, T, persist, note, actions, render, esc } from "./core.mjs";
import * as WT from "./work-timer.mjs";
import * as NV from "./native.mjs"; // haptics and the lock-screen "time is up" alert (native.mjs)
import { audioCtx, playTones, soundOn as soundIsOn, warnIfMuted } from "./sound.mjs";

let timer = null, lock = null;
const activeWorkout = () => { try { return T()?.active || null; } catch { return null; } };
const clockMs = w => w.offsetMs + (w.running ? Date.now() - w.startedAt : 0);
const findById = id => { const a = activeWorkout(), ei = a ? a.exercises.findIndex(x => x.id === id) : -1; return ei < 0 ? null : { a, e: a.exercises[ei], ei }; };

// ---------- Clock ----------
async function keepAwake() { try { lock = await globalThis.navigator?.wakeLock?.request?.("screen"); } catch { lock = null; } }
function letSleep() { try { lock?.release?.(); } catch { /* already released */ } lock = null; }
function stopClock() { clearInterval(timer); timer = null; letSleep(); NV.cancelAlert("work"); }
function runClock() { clearInterval(timer); keepAwake(); timer = setInterval(tick, 200); alertAtEnd(); }
/** If the phone is locked or the app is in the background, a notification says when the timed block ends (native.mjs). */
function alertAtEnd() {
  const w = activeWorkout()?.workTimer; if (!w?.running) return;
  const plan = WT.buildPlan(w.spec), left = plan.totalMs - clockMs(w); if (!(left > 0)) return;
  const name = findById(w.id)?.e?.name || "Timer";
  NV.scheduleAlert("work", { endsAt: Date.now() + left, title: name, done: `${name}: time is up.` });
}
/** One beep and buzz, following the Settings switches. */
function ring(name) {
  const s = T().settings, c = WT.cueFor(name);
  NV.haptic(c.vibrate, s); // follows Settings -> Vibration; none on iPhone (no vibrate in Safari)
  if (soundIsOn(s)) playTones(c.tones, s);
}
/** Tick one set of an exercise (this also folds a finished exercise and starts the rest timer); `secs` sets the time it is logged with. */
function tickSet(ei, si, quiet, secs) {
  const e = activeWorkout()?.exercises[ei], s = e?.sets[si]; if (!s || s.completed) return;
  if (secs > 0) s.durationSecs = Math.round(secs);
  actions.toggleSet({ dataset: { ei: String(ei), si: String(si) }, _quiet: quiet });
}
function tick() {
  const a = activeWorkout(), w = a?.workTimer;
  if (!w?.running) return stopClock();
  const hit = findById(w.id);
  if (!hit) { a.workTimer = null; stopClock(); persist(); return render(); } // the exercise was removed, or the workout ended
  if (w.spec.sets.length && w.spec.sets.every(i => !hit.e.sets[i] || hit.e.sets[i].completed)) { a.workTimer = null; stopClock(); persist(); return render(); } // ticked by hand
  const plan = WT.buildPlan(w.spec), ms = Math.min(clockMs(w), plan.totalMs), over = ms >= plan.totalMs;
  let cues = WT.cuesBetween(plan, w.lastMs, ms, hit.e?.movements?.map(m => m.name).filter(Boolean) || []);
  if (ms - w.lastMs > 2000) cues = cues.filter(c => ms - c.at <= 1500); // the phone slept: only beeps that are still fresh
  w.lastMs = ms;
  if (cues.length) ring(cues[cues.length - 1].cue);
  const fresh = WT.setsFinished(plan, ms).filter(si => !w.ticked.includes(si));
  if (over) { a.workTimer = null; stopClock(); } // the sets below persist as they tick
  fresh.forEach(si => {
    w.ticked.push(si);
    const lastSet = si === w.spec.sets[w.spec.sets.length - 1];
    tickSet(hit.ei, si, !lastSet, w.spec.countUp ? w.spec.work[0] : 0);
  });
  if (over) {
    if (w.spec.kind === "amrap") note("Time! Log your rounds.");
    else if (w.spec.kind === "emom") note("EMOM done. Log your reps for each minute.");
    else if (!w.spec.sets.length) note("Time cap! Log what you finished.");
    persist();
    return render();
  }
  if (!fresh.length) paint(w, plan, ms);
}
const setText = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };
/** Update the bar in place (a full redraw five times a second would steal focus from any box being typed in). */
function paint(w, plan, ms) {
  const bar = globalThis.document?.querySelector?.(".workbar"); if (!bar) return;
  const ro = WT.readout(w.spec, plan, ms, { paused: false });
  if (bar.dataset.phase !== ro.key) bar.dataset.phase = ro.key;
  const band = ro.left || ""; if ((bar.dataset.left || "") !== band) bar.dataset.left = band; // time-left colour: green, amber, red for the last 10 s
  setText(bar.querySelector(".wb-word"), ro.word); setText(bar.querySelector(".wb-clock"), ro.clock); setText(bar.querySelector(".wb-line"), ro.line);
  const fill = bar.querySelector(".wb-bar span"); if (fill) fill.style.width = `${ro.pct}%`;
}
globalThis.document?.addEventListener?.("visibilitychange", () => { if (!document.hidden && activeWorkout()?.workTimer?.running) { tick(); keepAwake(); } });

// ---------- Screens ----------
/** The Start button for a timed exercise (empty when the exercise gets no timer). `compact` is the small ▶ for a folded warm-up row. */
export function startButton(e, ei, compact = false) {
  const a = activeWorkout(), w = a?.workTimer;
  if (w && w.id === e.id) return compact ? `<span class="chip hint work-running" title="Timer running at the top">${I("stopwatch")}</span>` : `<div class="work-start"><small class="muted">${I("stopwatch")} The timer is running at the top of the screen.</small></div>`;
  const spec = WT.timerSpec(e); if (!spec) return "";
  if (compact) return `<button type="button" class="btn sm primary work-start-mini" data-act="workStart" data-ei="${ei}" aria-label="Start the timer for ${esc(e.name)}">${I("play")}${esc(WT.startLabel(spec, e))}</button>`; // a worded button, not a bare ▶: the start must be obvious on the folded warm-up row too
  return `<div class="work-start"><button type="button" class="btn primary" data-act="workStart" data-ei="${ei}">${I("play")}${esc(WT.startLabel(spec, e))}</button></div>`;
}
/** The bar at the top of the workout while a timer is on. Also restarts the clock after a page reload. */
export function workBar() {
  const a = activeWorkout(), w = a?.workTimer; if (!w) return "";
  if (w.running && !timer) { w.startedAt = w.startedAt || Date.now(); runClock(); }
  const plan = WT.buildPlan(w.spec), ms = Math.min(clockMs(w), plan.totalMs), ro = WT.readout(w.spec, plan, ms, { paused: !w.running });
  const soundOn = soundIsOn(T().settings), el = ro.st.elapsedSecs;
  const loggable = (w.spec.kind === "steady" || w.spec.kind === "stopwatch") && w.spec.sets.length && el >= 5;
  const buttons = w.running ? `<button class="btn sm" data-act="workPause">${I("pause")} Pause</button>`
    : `<button class="btn sm primary" data-act="workResume">${I("play")} Resume</button>${loggable ? `<button class="btn sm" data-act="workLog">Log ${WT.fmtClock(el)}</button>` : `<button class="btn sm" data-act="workLog">Stop</button>`}<button class="btn sm" data-act="workCancel" aria-label="Cancel the timer without logging">Cancel</button>`;
  return `<div class="workbar" data-phase="${ro.key}" data-left="${ro.left || ""}" role="timer" aria-label="Exercise timer">
    <div class="wb-top"><span class="wb-word">${esc(ro.word)}</span><b class="wb-clock">${esc(ro.clock)}</b>
      <span class="wb-btns">${buttons}<button class="btn sm" data-act="workSound" aria-pressed="${soundOn}" aria-label="Timer sounds ${soundOn ? "on" : "off"}">${I(soundOn ? "volume" : "mute")}</button></span></div>
    <div class="wb-line">${esc(ro.line)}</div>
    <div class="wb-bar" aria-hidden="true"><span style="width:${ro.pct}%"></span></div></div>`;
}

// ---------- Actions ----------
function begin(e, ei) {
  const a = activeWorkout(), spec = WT.timerSpec(e); if (!a || !spec) return;
  if (a.workTimer && a.workTimer.id !== e.id) { const o = findById(a.workTimer.id); return note(`A timer is already on${o ? ` for ${o.e.name.replace(/\s*\(.*$/, "")}` : ""}. Stop it first.`); }
  audioCtx(T().settings); // unlocked inside the tap, or phones stay silent
  ui.stopRest?.(); if (ui.tabata) actions.tabataReset?.();
  a.workTimer = { id: e.id, spec, offsetMs: 0, startedAt: Date.now(), running: true, lastMs: -1, ticked: [] };
  runClock(); persist(); tick(); render();
  warnIfMuted(note, T().settings); // silent mode or a blocked browser: say so instead of failing silently
}
function end(log) {
  const a = activeWorkout(), w = a?.workTimer; if (!w) return;
  const plan = WT.buildPlan(w.spec), st = WT.stateAt(plan, clockMs(w)), hit = findById(w.id);
  stopClock(); a.workTimer = null;
  if (log && hit && w.spec.sets.length && (w.spec.kind === "steady" || w.spec.kind === "stopwatch") && st.elapsedSecs >= 5) {
    const si = w.spec.sets[0]; if (!w.ticked.includes(si)) tickSet(hit.ei, si, false, st.elapsedSecs);
  }
  persist(); render();
}
ui.stopWork = () => { const a = activeWorkout(); if (a?.workTimer) { stopClock(); a.workTimer = null; persist(); } };
Object.assign(actions, {
  workStart(el) { const a = activeWorkout(), ei = Number(el.dataset.ei), e = a?.exercises[ei]; if (e) begin(e, ei); },
  workPause() { const w = activeWorkout()?.workTimer; if (!w?.running) return; w.offsetMs = clockMs(w); w.running = false; stopClock(); persist(); render(); },
  workResume() { const w = activeWorkout()?.workTimer; if (!w || w.running) return; audioCtx(T().settings); w.startedAt = Date.now(); w.lastMs = w.offsetMs; w.running = true; runClock(); persist(); render(); },
  workLog() { end(true); },
  workCancel() { end(false); },
  workSound() { const s = T().settings; s.restSound = !soundIsOn(s); persist(); render(); },
});
