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
 * iPhones keep Web Audio silent while the ring/silent switch is on, which is exactly how a timer ends up "doing no sounds". Safari
 * 16.4+ lets a page ask for the "playback" audio session; older iPhones need a silent clip playing. Called inside a tap, never throws.
 */
function playbackSession() {
  try { const se = globalThis.navigator?.audioSession; if (se && se.type !== "playback") se.type = "playback"; } catch { /* not supported */ }
  try {
    if (!hold && !globalThis.navigator?.audioSession && /iP(hone|ad|od)/.test(globalThis.navigator?.userAgent || "") && globalThis.Audio) {
      hold = new Audio(silentClip()); hold.loop = true; hold.setAttribute?.("playsinline", "");
      hold.play?.()?.catch?.(() => { hold = null; });
    }
  } catch { hold = null; }
}
/** One shared audio context, created and resumed inside a tap (phones keep it silent otherwise). */
export const audioCtx = () => {
  try {
    playbackSession();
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
/** Play tones: [{ hz, at, len, type?, gain? }] with `at` and `len` in seconds. `type` is the wave shape (default a soft sine). */
export function playTones(tones) {
  const c = audioCtx(); if (!c) return;
  const t0 = c.currentTime;
  for (const t of tones) {
    const o = c.createOscillator(), g = c.createGain(); o.type = t.type || "sine"; o.frequency.value = t.hz; o.connect(g); g.connect(c.destination);
    const peak = t.gain ?? 0.6;
    g.gain.setValueAtTime(0.0001, t0 + t.at); g.gain.exponentialRampToValueAtTime(peak, t0 + t.at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + t.at + t.len);
    o.start(t0 + t.at); o.stop(t0 + t.at + t.len + 0.05);
  }
}
