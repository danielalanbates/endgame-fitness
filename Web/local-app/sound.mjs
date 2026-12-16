// sound.mjs — the one shared audio context and the beep player used by the rest timers and the Tabata timer.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// No sound files: every beep is a short tone made on the spot, so it works offline and costs nothing to ship.
let audio = null, hold = null;
/** Timer sounds are ON unless the player switched them off (a saved profile from before the switch existed has no value, and that must not mean silent). */
export const soundOn = settings => settings?.restSound !== false;
/** A tenth of a second of silence as a tiny WAV file, made on the spot (no file to ship). */
function silentClip() {
  const n = 800, b = new Uint8Array(44 + n), v = new DataView(b.buffer), w = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + n, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, "data"); v.setUint32(40, n, true); b.fill(128, 44);
  return URL.createObjectURL(new Blob([b], { type: "audio/wav" }));
}
/**
 * Music and the audio session. iPhones keep Web Audio silent while the ring/silent switch is on, which is how a timer ends up "doing no
 * sounds", so while a beep plays the page asks for the "playback" audio session (Safari 16.4+; older iPhones need a silent clip
 * playing). That session also PAUSES whatever the player was listening to. So the session is only held for the beep: `lease` takes it,
 * and a short time after the last tone ends `release` hands it back ("auto", clip paused), which is the signal that lets the music
 * app carry on (the W3C Audio Session note: a session that ends lets the paused audio resume). Never throws.
 */
export const SESSION_TAIL_MS = 600; // how long after the last tone ends the session is handed back
export const SESSION_LEAD_S = 0.12; // a fresh session gets a moment to switch on before the first tone, or its first few milliseconds can be muted
let held = false, releaseTimer = null, busyUntil = 0;
const session = () => globalThis.navigator?.audioSession || null;
const oldIphone = () => !session() && /iP(hone|ad|od)/.test(globalThis.navigator?.userAgent || "") && !!globalThis.Audio;
/** True while the page is holding the audio session (and so may be pausing the player's music). */
export const sessionHeld = () => held;
function acquire() {
  const fresh = !held; held = true;
  try { const se = session(); if (se && se.type !== "playback") se.type = "playback"; } catch { /* not supported */ }
  try { if (hold?.paused) hold.play?.()?.catch?.(() => { hold = null; }); } catch { hold = null; }
  return fresh;
}
function release() {
  held = false; releaseTimer = null; busyUntil = 0;
  try { const se = session(); if (se && se.type !== "auto") se.type = "auto"; } catch { /* not supported */ }
  try { hold?.pause?.(); } catch { /* already stopped */ }
}
/** Hands the session back now (also when the page is hidden or closed, so a frozen page never keeps the music paused). */
export const endSession = release;
try { globalThis.addEventListener?.("pagehide", release); } catch { /* no window */ }
/** Holds the session for `ms` from now (extends an earlier hold, never shortens it) and gives it back SESSION_TAIL_MS after. True when this call took it. */
function lease(ms) {
  const fresh = acquire(), now = Date.now();
  busyUntil = Math.max(busyUntil, now + ms);
  globalThis.clearTimeout?.(releaseTimer);
  releaseTimer = globalThis.setTimeout?.(release, busyUntil + SESSION_TAIL_MS - now) ?? null;
  return fresh;
}
/** Older iPhones: a tap lets the silent clip be allowed to play later, so it is started once and stopped at once; it only plays while a beep does. */
function unlockClip() {
  try {
    if (hold || !oldIphone()) return;
    hold = new Audio(silentClip()); hold.loop = true; hold.setAttribute?.("playsinline", "");
    hold.play?.()?.then?.(() => { if (!held) hold?.pause?.(); }).catch?.(() => { hold = null; });
  } catch { hold = null; }
}
/** One shared audio context, created and resumed inside a tap (phones keep it silent otherwise). It does not take the audio session: only a beep does. */
export const audioCtx = () => {
  try {
    unlockClip();
    audio ||= new (globalThis.AudioContext || globalThis.webkitAudioContext)();
    if (audio.state !== "running") audio.resume?.(); // "suspended", or "interrupted" after a call on an iPhone
    return audio;
  } catch { return null; }
};
/** A little after a timer starts: if the phone is still not playing sound, say so on screen instead of failing silently. */
export function warnIfMuted(say, settings) {
  if (!soundOn(settings)) return;
  globalThis.setTimeout?.(() => {
    if (!audio || audio.state !== "running") say("The timer can't play sound: your phone may be on silent, or the browser is blocking it. Tap a beep under “What the beeps mean” to test.");
  }, 700);
}
/** Play tones: [{ hz, at, len, type?, gain? }] with `at` and `len` in seconds. `type` is the wave shape (default a soft sine). The audio session is held only for the tones. */
export function playTones(tones) {
  const c = audioCtx(); if (!c || !tones?.length) return;
  const lead = lease(Math.max(...tones.map(t => t.at + t.len + 0.05)) * 1000 + SESSION_LEAD_S * 1000) ? SESSION_LEAD_S : 0;
  const t0 = c.currentTime + lead;
  for (const t of tones) {
    const o = c.createOscillator(), g = c.createGain(); o.type = t.type || "sine"; o.frequency.value = t.hz; o.connect(g); g.connect(c.destination);
    const peak = t.gain ?? 0.6;
    g.gain.setValueAtTime(0.0001, t0 + t.at); g.gain.exponentialRampToValueAtTime(peak, t0 + t.at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + t.at + t.len);
    o.start(t0 + t.at); o.stop(t0 + t.at + t.len + 0.05);
  }
}
