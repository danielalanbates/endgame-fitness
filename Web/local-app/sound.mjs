// sound.mjs — the one shared audio context and the beep player used by the rest timers and the Tabata timer.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// No sound files: every beep is a short tone made on the spot, so it works offline and costs nothing to ship.
let audio = null;
/** One shared audio context, created and resumed inside a tap (phones keep it silent otherwise). */
export const audioCtx = () => { try { audio ||= new (globalThis.AudioContext || globalThis.webkitAudioContext)(); if (audio.state === "suspended") audio.resume?.(); return audio; } catch { return null; } };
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
