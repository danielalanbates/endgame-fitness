// celebrate.mjs — how a reward feels: what pops up, how big, which notes, how long. Joyful, but always quick.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
//
// Pure rules, no screens and no sound (joy.mjs draws the effects and plays the notes).
//  - Every set you tick gets a small pop: a "+XP" bubble, a burst of sparkles and two quick notes. Combos and finished exercises
//    get a bigger one (warmer colours, more sparkles, a longer run of notes). Finishing a workout and levelling up get confetti.
//  - SPEED IS A RULE, NOT A WISH: a per-set effect is gone in under MAX_SET_MS, the finish effects in under MAX_FINISH_MS, and
//    nothing ever waits on them (they cannot be tapped, and the Done button works from the first frame). Tests hold these numbers.
//  - The notes climb a pentatonic ladder (C D E G A C), so a combo sounds like going up a staircase and can never sound sour.
// Randomness is seeded so the same tap always makes the same burst (and the tests can check the bounds).

export const MAX_SET_MS = 900;
export const MAX_FINISH_MS = 2400;
export const MAX_SPARK_DIST = 100; // px from the tapped box: a burst never leaves the screen
export const LADDER = [523, 587, 659, 784, 880, 1047];

/** What a set's pop looks like: { tier 1-3, label, sub, sparks, palette, scale, stars, cue, step, vibrate, ms }. */
export function setCheer({ gain = 0, combo = 0, exerciseDone = false } = {}) {
  const g = Math.max(0, Math.round(Number(gain) || 0)), c = Math.max(0, Math.floor(Number(combo) || 0));
  const tier = exerciseDone || c >= 4 ? 3 : c >= 2 ? 2 : 1;
  const sub = [exerciseDone ? "Exercise complete!" : "", c >= 2 ? `Combo x${c}` : ""].filter(Boolean).join(" · ");
  return {
    tier, label: g > 0 ? `+${g} XP` : "Set logged", sub, // a set that earns no XP (a timed hold, a warm-up) still gets its pop and its notes: every finished set answers the tap
    sparks: [0, 6, 9, 14][tier], palette: ["", "cool", "warm", "gold"][tier], scale: [0, 1, 1.12, 1.25][tier], stars: tier === 3,
    cue: exerciseDone ? "exercise" : c >= 2 ? "combo" : "xp", step: Math.min(Math.max(c - 1, 0), 3),
    vibrate: [0, 30, [30, 40, 30], [40, 50, 40, 50, 80]][tier], ms: [0, 700, 800, 900][tier],
  };
}

/** The notes for a cue: [{ hz, at, len, type?, gain? }] (seconds), the same shape the timers use. `step` lifts the pitch with a combo. */
export function toneFor(cue, step = 0) {
  const s = Math.max(0, Math.min(3, Math.floor(step) || 0)), L = LADDER;
  switch (cue) {
    case "combo": return [{ hz: L[s], at: 0, len: 0.08, gain: 0.32 }, { hz: L[s + 1], at: 0.07, len: 0.08, gain: 0.32 }, { hz: L[s + 2], at: 0.14, len: 0.2, gain: 0.34 }];
    case "exercise": return [784, 988, 1175, 1568].map((hz, i) => ({ hz, at: i * 0.07, len: i === 3 ? 0.38 : 0.1, type: "triangle", gain: 0.36 }));
    case "fanfare": return [...[523, 659, 784, 1047].map((hz, i) => ({ hz, at: i * 0.12, len: 0.14, type: "triangle", gain: 0.4 })), ...[1047, 1319, 1568].map(hz => ({ hz, at: 0.52, len: 0.7, type: "triangle", gain: 0.3 }))];
    case "record": return [...[784, 988, 1175].map((hz, i) => ({ hz, at: 1.05 + i * 0.08, len: 0.1, type: "triangle", gain: 0.38 })), ...[1175, 1568].map(hz => ({ hz, at: 1.3, len: 0.45, type: "triangle", gain: 0.3 }))]; // a bright run after the fanfare: a new personal record
    case "level": return [...[523, 659, 784, 1047, 1319, 1568].map((hz, i) => ({ hz, at: i * 0.1, len: 0.14, type: "triangle", gain: 0.4 })), ...[1047, 1568, 2093].map(hz => ({ hz, at: 0.64, len: 0.9, type: "triangle", gain: 0.28 }))];
    default: return [{ hz: L[s], at: 0, len: 0.09, gain: 0.3 }, { hz: L[s + 2], at: 0.08, len: 0.16, gain: 0.3 }]; // "xp": two quick notes
  }
}

const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const PALETTES = { cool: ["--purple", "--blue", "--cyan", "--teal"], warm: ["--orange", "--pink", "--yellow", "--red"], gold: ["--yellow", "--amber", "--orange", "--pink"], party: ["--purple", "--blue", "--green", "--orange", "--yellow", "--pink"] };

/** The sparkles of one burst: [{ dx, dy, size, color (a CSS variable name), star, delay, ms }], all within MAX_SPARK_DIST of the box. */
export function sparksPlan(n, { seed = 1, tier = 1 } = {}) {
  const r = rng(seed), pal = PALETTES[["", "cool", "warm", "gold"][Math.max(1, Math.min(3, tier))]];
  return Array.from({ length: Math.max(0, Math.min(40, Math.floor(n))) }, (_, i) => {
    const angle = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.5, dist = Math.min(MAX_SPARK_DIST, 34 + r() * (22 + tier * 14));
    const star = tier >= 3 && i % 4 === 0;
    return { dx: Math.round(Math.cos(angle) * dist), dy: Math.round(Math.sin(angle) * dist), size: Math.round(5 + r() * 4 + (star ? 7 : 0)), color: pal[i % pal.length], star, delay: Math.round(r() * 60), ms: Math.round(480 + r() * 140) };
  });
}

/** Confetti: [{ x (% across), delay, ms, drift (px), rot (deg), w, h, color }]; every piece has landed by MAX_FINISH_MS. */
export function confettiPlan(n, { seed = 7, palette = "party" } = {}) {
  const r = rng(seed), pal = PALETTES[palette] || PALETTES.party;
  return Array.from({ length: Math.max(0, Math.min(120, Math.floor(n))) }, (_, i) => {
    const delay = Math.round(r() * 350), ms = Math.round(1300 + r() * 700);
    return { x: Math.round(r() * 100), delay, ms, drift: Math.round((r() - 0.5) * 160), rot: Math.round((r() < 0.5 ? -1 : 1) * (360 + r() * 720)), w: Math.round(6 + r() * 5), h: Math.round(9 + r() * 8), color: pal[i % pal.length] };
  });
}

/** How long the XP number takes to count up to `total`: quick for small numbers, never more than 900 ms. */
export const countMs = total => Math.round(Math.min(900, 300 + Math.max(0, Number(total) || 0) * 6));
/** The number shown `elapsedMs` into a count-up to `total` (eases out: fast first, then settles). Whole numbers, never past the total. */
export function countValue(total, elapsedMs, durMs = countMs(total)) {
  const t = Math.max(0, Number(total) || 0), p = durMs > 0 ? Math.max(0, Math.min(1, elapsedMs / durMs)) : 1;
  return Math.min(t, Math.round(t * (1 - Math.pow(1 - p, 3))));
}
