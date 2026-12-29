// joints.mjs — per-exercise joint stress and weekly repeat limits.
// Every lift gets a 0–3 stress score on six joints. The score comes from its movement pattern (where the load sits
// and the joint angle under load), adjusted for the implement: free weights at end range cost more than a cable or
// band that keeps tension even and lets the joint find its own path. The week's plan may repeat an exact exercise
// only as often as its most-stressed joint allows; variety across the week spreads load over different angles.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.

export const JOINTS = ["Shoulder", "Elbow", "Wrist", "Knee", "Hip", "Low back"];

/** Pattern baselines (moderate load, good form). */
const BASE = {
  squat: { Knee: 2, Hip: 1.5, "Low back": 1.5 },
  hinge: { "Low back": 2.5, Hip: 2, Knee: 0.5 },
  lunge: { Knee: 2, Hip: 1.5 },
  hPush: { Shoulder: 2, Elbow: 1, Wrist: 1 },
  vPush: { Shoulder: 2.5, Elbow: 1, "Low back": 0.5 },
  hPull: { Shoulder: 1, Elbow: 1, "Low back": 1 },
  vPull: { Shoulder: 1.5, Elbow: 1.5 },
  lateral: { Shoulder: 2 },
  rearDelt: { Shoulder: 1 },
  chestIso: { Shoulder: 2, Elbow: 0.5 },
  biceps: { Elbow: 1.5, Wrist: 0.5 },
  triceps: { Elbow: 2 },
  glute: { Hip: 1, "Low back": 0.5 },
  hamIso: { Knee: 1 },
  quadIso: { Knee: 2 },
  calf: {},
  core: { "Low back": 1 },
  carry: { "Low back": 1, Wrist: 0.5 },
};
/** Name rules applied in order: [regex, joint changes (+ adds, x multiplies the whole profile)]. */
const RULES = [
  [/band/i, { x: 0.6 }],
  [/cable|machine|pec deck|pulldown|leg press|belt squat|hack/i, { x: 0.85 }],
  [/prone y-t-w|reverse snow|face pull|wall sit|glute bridge|dead bug|bird dog/i, { x: 0.6 }],
  [/barbell curl/i, { Wrist: 1.5, Elbow: 0.5 }],
  [/skull/i, { Elbow: 0.75 }],
  [/dumbbell fly/i, { Shoulder: 0.5 }],
  [/upright row/i, { Shoulder: 1 }],
  [/behind.the.neck/i, { Shoulder: 1 }],
  [/dip/i, { Shoulder: 1, Elbow: 0.5 }],
  [/nordic/i, { Knee: 1.5 }],
  [/leg extension/i, { Knee: 0.5 }],
  [/pistol|sissy/i, { Knee: 1 }],
  [/good morning|barbell row|pendlay/i, { "Low back": 0.5 }],
  [/neutral|hammer|landmine|trap bar|chest-supported|incline push/i, { x: 0.85 }],
  [/push-up|pushup/i, { Shoulder: -0.5 }],
];

/** Joint stress profile {joint: 0–3} for a catalog entry or plain { name, pattern, heavy }. */
export function jointProfile(m) {
  const p = { ...(BASE[m.pattern] || {}) };
  for (const [re, adj] of RULES) {
    if (!re.test(m.name)) continue;
    if (adj.x) for (const j of Object.keys(p)) p[j] *= adj.x;
    for (const [j, v] of Object.entries(adj)) if (j !== "x") p[j] = (p[j] || 0) + v;
  }
  if (m.heavy || m.heavyLoad) { const top = peakJoint(p); if (top) p[top] += 0.5; }
  for (const j of Object.keys(p)) p[j] = Math.max(0, Math.min(3, Math.round(p[j] * 100) / 100));
  return p;
}
const peakJoint = p => Object.keys(p).sort((a, b) => p[b] - p[a])[0] || null;
export const peakStress = m => Math.max(0, ...Object.values(jointProfile(m)));

/**
 * How many days a week the SAME exercise may appear.
 *  peak ≥ 2.5 (e.g. overhead barbell press, heavy deadlift): 1
 *  peak ≥ 1.75 (e.g. dumbbell lateral raise, bench press, squat): 2
 *  lower: 3
 * Joint care (longevity ranked in the top 3, age 55+, or any injury) takes one more day off anything with peak ≥ 1.5.
 * Strength ranked #1 gives the main compound lifts one extra day (practice frequency), never past 3 and never under joint care.
 */
export function weeklyLimit(m, { jointCare = false, strengthFirst = false, spare = 0 } = {}) {
  const pk = peakStress(m);
  let n = pk >= 2.5 ? 1 : pk >= 1.75 ? 2 : 3;
  if (jointCare && pk >= 1.5) n -= 1;
  if (strengthFirst && !jointCare && ["squat", "hinge", "hPush", "vPush"].includes(m.pattern)) n += 1;
  return Math.min(3, Math.max(1, Math.min(3, n)) + spare);
}
/**
 * The same limits with one more day for each lift: used only for a muscle left under its weekly minimum with no other lift
 * the player can do. A second day of the one lift that fits beats a muscle trained once a week or not at all; the lift
 * that takes the extra day is marked `again`, so the checks below count it as allowed.
 */
export const withSpare = use => (use ? { ...use, opts: { ...use.opts, spare: 1 } } : use);

/** Isolation patterns that load one joint at end range: under joint care the whole PATTERN gets at most 2 days a week. */
const ISO_JOINT = new Set(["lateral", "chestIso", "triceps", "biceps", "quadIso"]);
export function patternLimit(pattern, { jointCare = false } = {}) {
  return jointCare && ISO_JOINT.has(pattern) ? 2 : 7;
}
/** Week usage tracker shared by every day's build: exercise name → days, pattern → days. */
export function newWeekUse(opts) { return { opts, names: new Map(), patterns: new Map(), dayNames: null, dayPatterns: null }; }
/** True when one more day of `m` keeps it (and its pattern) inside the weekly limits. */
export function allowed(m, use) {
  if (!use) return true;
  const sameDay = use.dayNames?.has(m.name), samePat = use.dayPatterns?.has(m.pattern);
  return (sameDay || (use.names.get(m.name) || 0) < weeklyLimit(m, use.opts)) && (samePat || (use.patterns.get(m.pattern) || 0) < patternLimit(m.pattern, use.opts));
}
/** Call at the start of each day, then record() every lift placed that day. */
export function startDay(use) { if (use) { use.dayNames = new Set(); use.dayPatterns = new Set(); } }
export function record(m, use) {
  if (!use) return;
  if (!use.dayNames.has(m.name)) { use.dayNames.add(m.name); use.names.set(m.name, (use.names.get(m.name) || 0) + 1); }
  if (!use.dayPatterns.has(m.pattern)) { use.dayPatterns.add(m.pattern); use.patterns.set(m.pattern, (use.patterns.get(m.pattern) || 0) + 1); }
}
/** Takes back today's record of a lift that was picked and then left out of the day. `kept`: the lifts the day still holds. */
export function forget(m, use, kept = []) {
  if (!use?.dayNames?.has(m.name) || kept.some(k => k.name === m.name)) return;
  use.dayNames.delete(m.name);
  const n = (use.names.get(m.name) || 0) - 1;
  if (n > 0) use.names.set(m.name, n); else use.names.delete(m.name);
  if (!use.dayPatterns.has(m.pattern) || kept.some(k => k.pattern === m.pattern)) return;
  use.dayPatterns.delete(m.pattern);
  const p = (use.patterns.get(m.pattern) || 0) - 1;
  if (p > 0) use.patterns.set(m.pattern, p); else use.patterns.delete(m.pattern);
}
/** Weekly over-limit report for a finished program's lifting days: [{ name, days, limit }] and pattern breaches. */
export function repeatBreaches(days, opts) {
  const names = new Map(), pats = new Map(), out = [];
  for (const d of days) {
    const lifts = d.items.filter(it => it.kind === "lift" && it.pattern);
    for (const n of new Set(lifts.map(it => it.name))) names.set(n, (names.get(n) || 0) + 1);
    for (const p of new Set(lifts.map(it => it.pattern))) pats.set(p, (pats.get(p) || 0) + 1);
  }
  const all = days.flatMap(d => d.items.filter(it => it.kind === "lift" && it.pattern)), any = new Map(all.map(it => [it.name, it]));
  const again = new Set(all.filter(it => it.again).map(it => it.name));
  for (const [n, c] of names) { const lim = weeklyLimit(any.get(n), again.has(n) ? { ...opts, spare: 1 } : opts); if (c > lim) out.push({ name: n, days: c, limit: lim }); }
  for (const [p, c] of pats) { const lim = patternLimit(p, opts); if (c > lim) out.push({ pattern: p, days: c, limit: lim }); }
  return out;
}
/** A tracker that reflects a program's current lifting days, with `today` as the day being edited. */
export function useFrom(days, opts, today = null) {
  const use = newWeekUse(opts);
  for (const d of days) { if (d === today) continue; startDay(use); for (const it of d.items) if (it.kind === "lift" && it.pattern) record(it, use); }
  startDay(use);
  if (today) for (const it of today.items) if (it.kind === "lift" && it.pattern) record(it, use);
  return use;
}
