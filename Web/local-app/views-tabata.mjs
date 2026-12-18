// views-tabata.mjs — the Tabata card: a built-in timer with its own beeps for each part, and one small place to give your reps.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
//
// The clock rules and the beeps live in tabata-timer.mjs (pure, tested). This file draws the card, runs the clock, plays the beeps
// (following Settings → Vibration and Timer sounds) and logs the rounds:
//  - Start: 10 seconds to get ready, then 8 rounds of 20 seconds work and 10 seconds rest. Pause, resume or reset any time.
//  - When the clock finishes, every round is logged for you. Nobody types reps for each round: give the total, or the lowest and
//    highest round (the app works out the middle). A Tabata done without the timer can be logged with one tap.
//  - The clock counts real time (not ticks), so a phone that slept catches up; the screen is kept awake while it runs.
import { icon as I } from "./icons.mjs";
import { ui, T, persist, note, actions, render, esc } from "./core.mjs";
import * as TT from "./tabata-timer.mjs";
import * as NV from "./native.mjs"; // haptics and the lock-screen "Tabata done" alert (native.mjs)
import * as R from "./game-rules.mjs";
import { audioCtx, playTones, soundOn as soundIsOn, warnIfMuted } from "./sound.mjs";

let timer = null, lock = null;
const roundsOf = e => Math.max(1, e.sets?.length || e.rounds || TT.DEFAULTS.rounds);
const planOf = e => TT.buildPlan({ rounds: roundsOf(e) });
const movesOf = e => (e.movements || []).map(m => m.name).filter(Boolean);
const clockMs = tb => tb.offsetMs + (tb.running ? Date.now() - tb.startedAt : 0);
const exAt = el => { const a = T().active, ei = Number(el.dataset.ei), e = a?.exercises[ei]; return e && e.protocol === "tabata" ? { a, e, ei } : null; };
const findById = id => { const a = T().active, ei = a ? a.exercises.findIndex(x => x.id === id) : -1; return ei < 0 ? null : { a, e: a.exercises[ei], ei }; };

// ---------- Timer ----------
async function keepAwake() { try { lock = await globalThis.navigator?.wakeLock?.request?.("screen"); } catch { lock = null; } }
function letSleep() { try { lock?.release?.(); } catch { /* already released */ } lock = null; }
function stopClock() { clearInterval(timer); timer = null; letSleep(); NV.cancelAlert("tabata"); }
/** Starts the clock; if the phone is locked or the app is in the background, a notification says when the Tabata ends (native.mjs). */
function runClock() {
  clearInterval(timer); keepAwake(); timer = setInterval(tick, 200);
  const tb = ui.tabata, hit = tb && findById(tb.id); if (!hit) return;
  const left = planOf(hit.e).totalMs - clockMs(tb);
  if (left > 0) NV.scheduleAlert("tabata", { endsAt: Date.now() + left, title: "Tabata", done: "Tabata done. Log your rounds." });
}
/** One beep and buzz, following the Settings switches. */
function ring(name) {
  const s = T().settings, c = TT.cueFor(name);
  NV.haptic(c.vibrate, s); // follows Settings -> Vibration (native.mjs)
  if (soundIsOn(s)) playTones(c.tones, s);
}
function tick() {
  const tb = ui.tabata;
  if (!tb?.running) return stopClock();
  const hit = findById(tb.id);
  if (!hit) { ui.tabata = null; return stopClock(); } // the workout was finished or the exercise removed
  const plan = planOf(hit.e), ms = clockMs(tb);
  let cues = TT.cuesBetween(plan, tb.lastMs, ms);
  if (ms - tb.lastMs > 2000) cues = cues.filter(c => ms - c.at <= 1500); // the phone slept: only beeps that are still fresh
  tb.lastMs = ms;
  if (cues.length) ring(cues[cues.length - 1].cue);
  if (ms >= plan.totalMs) {
    tb.offsetMs = plan.totalMs; tb.running = false; stopClock();
    logRounds(hit.a, hit.e, plan.rounds);
    ui.afterTabata?.(hit.a, hit.ei); // the break before the next exercise (or "last exercise done")
    return render();
  }
  paint(hit.e, plan, ms);
}
const setText = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };
/** Update the clock in place (a full redraw every fifth of a second would steal focus from the reps boxes). */
function paint(e, plan, ms) {
  const card = globalThis.document?.querySelector?.(`[data-tabata="${e.id}"]`); if (!card) return;
  const ro = TT.readout(plan, ms, { started: true, paused: false, movements: movesOf(e) }), box = card.querySelector(".tabata");
  if (box.dataset.phase !== ro.key) box.dataset.phase = ro.key;
  const band = ro.left || ""; if ((box.dataset.left || "") !== band) box.dataset.left = band; // time-left colour in WORK: green, then red for the last 10 s
  setText(card.querySelector(".tb-word"), ro.word); setText(card.querySelector(".tb-clock"), ro.clock); setText(card.querySelector(".tb-line"), ro.line);
  const bar = card.querySelector(".tb-bar span"); if (bar) bar.style.width = `${ro.pct}%`;
}
function start(e) {
  audioCtx(T().settings); // unlocked inside the tap, or phones stay silent
  ui.stopWork?.(); // one timer at a time: a running exercise timer (views-work.mjs) stops
  stopClock();
  ui.tabata = { id: e.id, offsetMs: 0, startedAt: Date.now(), running: true, lastMs: -1 };
  runClock(); tick(); render();
  warnIfMuted(note, T().settings); // silent mode or a blocked browser: say so instead of failing silently
}
globalThis.document?.addEventListener?.("visibilitychange", () => { if (!document.hidden && ui.tabata?.running) { tick(); keepAwake(); } });

// ---------- Logging: the rounds, and the reps spread over them ----------
/** Mark the first `rounds` rounds done, then spread the reps over them. */
function logRounds(a, e, rounds) {
  while (e.sets.length < roundsOf(e)) e.sets.push({ reps: 0, weight: 0, rir: 0, durationSecs: 20, completed: false });
  e.sets.forEach((s, i) => { if (i < rounds && !s.completed) { s.completed = true; s.completedAt = Date.now(); } });
  syncReps(a, e);
}
/** The reps the player gave, spread over the rounds that are logged. Safe to run again whenever a number changes: it backs out what it added before. */
function syncReps(a, e) {
  const tab = (e.tabata ||= {}), done = e.sets.filter(s => s.completed), prev = tab.counted || { reps: 0, xp: 0 };
  const total = done.length ? TT.repsTotal(tab, done.length) : 0, per = TT.splitReps(total, done.length);
  e.sets.forEach(s => { if (!s.completed) s.reps = 0; });
  done.forEach((s, i) => { s.reps = per[i]; });
  a.reps = Math.max(0, (a.reps || 0) - prev.reps); a.xp = Math.max(0, (a.xp || 0) - prev.xp);
  let running = a.reps, gain = 0;
  for (const r of per) { gain += R.setXPEstimate(a.vol || 0, running, 0, r); running += r; }
  a.reps = running; a.xp += gain; tab.counted = { reps: total, xp: gain };
  if (total > (tab.sent || 0)) { ui.onSetLogged?.(0, total - (tab.sent || 0), e.name); tab.sent = total; } // the Gym Party boss, once, with the reps so far
  persist();
}

// ---------- Card ----------
/** The whole Tabata card. `head` is the exercise title row the metcon card already drew. */
export function tabataCard(e, ei, head) {
  const plan = planOf(e), tb = ui.tabata?.id === e.id ? ui.tabata : null, started = !!tb, running = !!tb?.running, paused = started && !running;
  const ms = tb ? clockMs(tb) : 0, ro = TT.readout(plan, ms, { started, paused, movements: movesOf(e) });
  const doneN = e.sets.filter(s => s.completed).length, tab = e.tabata || {}, total = TT.repsTotal(tab, doneN || plan.rounds);
  const soundOn = soundIsOn(T().settings), finished = ro.key === "done";
  const st = started ? TT.stateAt(plan, ms) : null;
  const buttons = running ? `<button class="btn" data-act="tabataPause" data-ei="${ei}">${I("pause")} Pause</button><button class="btn" data-act="tabataReset" data-ei="${ei}">Reset</button>`
    : finished ? `<button class="btn" data-act="tabataReset" data-ei="${ei}">Run it again</button>`
    : paused ? `<button class="btn primary" data-act="tabataResume" data-ei="${ei}">${I("play")} Resume</button><button class="btn" data-act="tabataReset" data-ei="${ei}">Reset</button>`
    : `<button class="btn primary big" data-act="tabataStart" data-ei="${ei}">${I("play")} Start timer</button>`;
  const hint = total && !tab.total ? `≈ ${total} reps: halfway between your lowest and highest round, times ${doneN || plan.rounds} rounds.`
    : total ? `${total} reps in all.`
    : "No need to count every round. Give your total, or just the lowest and highest round and the app works out the rest.";
  const logBar = doneN ? `<p class="tb-logged" role="status">${I("check")} Logged · ${doneN} of ${plan.rounds} rounds${total ? ` · ${total} reps` : " · add your reps above"}</p>`
    : paused && st && st.doneRounds > 0 ? `<button class="btn" data-act="tabataLog" data-ei="${ei}" data-rounds="${st.doneRounds}">Stop and log ${st.doneRounds} round${st.doneRounds === 1 ? "" : "s"}</button>`
    : !started ? `<button class="btn" data-act="tabataLog" data-ei="${ei}" data-rounds="${plan.rounds}">Did it without the timer? Log it</button>` : "";
  const field = (k, label, ph) => `<label>${label}<input inputmode="numeric" placeholder="${ph}" value="${tab[k] || ""}" data-change="tabataReps" data-field="${k}" data-ei="${ei}" aria-label="${esc(label)}"></label>`;
  return `<section class="card ex tabata-card" data-tabata="${esc(e.id)}">${head}
    <div class="tabata" data-phase="${ro.key}" data-left="${ro.left || ""}" role="timer" aria-label="Tabata timer">
      <div class="tb-word">${esc(ro.word)}</div><div class="tb-clock">${esc(ro.clock)}</div><div class="tb-line">${esc(ro.line)}</div>
      <div class="tb-bar" aria-hidden="true"><span style="width:${ro.pct}%"></span></div>
      <div class="tb-btns">${buttons}<button class="btn sm" data-act="tabataSound" aria-pressed="${soundOn}" aria-label="Timer sounds ${soundOn ? "on" : "off"}">${soundOn ? `${I("volume")} Sound on` : `${I("mute")} Sound off`}</button></div>
    </div>
    <details class="tb-sounds"><summary>What the beeps mean</summary>
      <ul>${TT.CUE_ORDER.map(k => `<li><button class="btn sm" data-act="tabataHear" data-cue="${k}" aria-label="Play the ${esc(TT.CUES[k].label)} beep">${I("play")} ${esc(TT.CUES[k].label)}</button><span>${esc(TT.CUES[k].means)}</span></li>`).join("")}</ul>
    </details>
    <div class="tb-reps"><p class="tb-reps-h"><b>Your reps</b> for the whole thing. A rough guess is fine.</p>
      <div class="tb-reps-grid">${field("total", "Total reps", "e.g. 90")}${field("low", "Lowest round", "e.g. 8")}${field("high", "Highest round", "e.g. 14")}</div>
      <p class="caption">${esc(hint)}</p></div>
    ${logBar}</section>`;
}

Object.assign(actions, {
  tabataStart(el) { const x = exAt(el); if (x) start(x.e); },
  tabataPause() { const tb = ui.tabata; if (!tb?.running) return; tb.offsetMs = clockMs(tb); tb.running = false; stopClock(); render(); },
  tabataResume() { const tb = ui.tabata; if (!tb || tb.running) return; audioCtx(T().settings); tb.startedAt = Date.now(); tb.lastMs = tb.offsetMs; tb.running = true; runClock(); render(); },
  tabataReset() { stopClock(); ui.tabata = null; render(); },
  tabataSound() { const s = T().settings; s.restSound = !soundIsOn(s); persist(); render(); },
  tabataHear(el) { audioCtx(T().settings); const c = TT.cueFor(el.dataset.cue); playTones(c.tones, T().settings); NV.haptic(c.vibrate, T().settings, { fromTap: true }); },
  tabataLog(el) {
    const x = exAt(el); if (!x) return;
    stopClock(); if (ui.tabata?.id === x.e.id) ui.tabata = null;
    logRounds(x.a, x.e, Math.max(1, Math.min(roundsOf(x.e), Number(el.dataset.rounds) || roundsOf(x.e))));
    ui.afterTabata?.(x.a, x.ei); render();
  },
});
globalThis.__changes = Object.assign(globalThis.__changes || {}, {
  tabataReps(el) {
    const x = exAt(el), k = el.dataset.field; if (!x || !["total", "low", "high"].includes(k)) return;
    const v = Math.max(0, Math.min(999, Math.floor(Number(el.value) || 0)));
    (x.e.tabata ||= {})[k] = v || null;
    if (x.e.sets.some(s => s.completed)) syncReps(x.a, x.e); else persist();
    render();
  },
});
