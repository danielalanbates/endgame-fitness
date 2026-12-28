// coach-summary.mjs — the training summary the AI coach reasons from. Pure, no imports: the same file
// runs in the browser (views-coach.mjs) and in the API (Server/functions/_lib/coach-summary.mjs, kept
// byte-identical). It never sees names, emails or friend data — only the training facts below.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.

// Volume landmarks, copied from smart-coach.mjs (the source of truth); coach-summary.test.mjs asserts they agree.
export const LANDMARKS = [
  { group: "Chest", mev: 8, mav: [12, 20], mrv: 22 }, { group: "Back", mev: 10, mav: [14, 22], mrv: 25 },
  { group: "Shoulders", mev: 8, mav: [16, 22], mrv: 26 }, { group: "Biceps", mev: 8, mav: [14, 20], mrv: 26 },
  { group: "Triceps", mev: 6, mav: [10, 14], mrv: 18 }, { group: "Quads", mev: 8, mav: [12, 18], mrv: 20 },
  { group: "Hamstrings", mev: 6, mav: [10, 16], mrv: 20 }, { group: "Glutes", mev: 4, mav: [8, 12], mrv: 16 },
  { group: "Calves", mev: 8, mav: [12, 16], mrv: 20 }, { group: "Core", mev: 4, mav: [10, 16], mrv: 25 },
];
export const landmark = g => LANDMARKS.find(l => l.group === g) || null;
/** Weekly-sets level for one muscle group, in the same words smart-coach.mjs uses. */
export function volumeLevel(group, sets) {
  const lm = landmark(group); if (!lm) return null;
  if (sets < lm.mev) return "under";
  if (sets < lm.mav[0]) return "maintenance";
  if (sets <= lm.mav[1]) return "productive";
  if (sets <= lm.mrv) return "high";
  return "over";
}

const DAY = 86400;
const MAX_TOKENS = 1200; // ~4,800 characters; the summary sent to the model never grows past this
const e1RM = (w, r) => (w > 0 && r > 0 ? (r === 1 ? w : w * (1 + r / 30)) : 0);
const num = v => (Math.round(v * 10) / 10).toLocaleString("en-US");
const clean = s => String(s ?? "").replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim().slice(0, 120);
const uniq = a => [...new Set(a)];

// ---------- Stall and effort signals, shared with smart-coach.mjs (8.0.0) ----------
// Points are one lift's working sessions, oldest first: { topWeight, topReps, meanReps, e1RM, rir }. Deload weeks are left out.
/**
 * No progress in the last three sessions: not more weight, not more reps at the heaviest weight, not a better estimated max.
 * Counted only since the load last stepped down. It used to compare with the best session ever, so one lighter week made every
 * later session "stalled" and each one cut another 10%.
 */
export function stalledNow(points) {
  let from = 0;
  for (let i = 1; i < points.length; i++) if (points[i].topWeight < points[i - 1].topWeight * 0.96) from = i;
  const run = points.slice(from);
  if (run.length < 4) return false;
  let weight = 0, reps = 0, mean = 0, best = 0;
  const moved = run.map(p => {
    const heavier = p.topWeight > weight + 0.01, same = Math.abs(p.topWeight - weight) <= 0.01, m = p.meanReps ?? p.topReps;
    const up = heavier || (same && (p.topReps > reps || m > mean + 0.2)) || p.e1RM > best * 1.005;
    if (heavier) { weight = p.topWeight; reps = p.topReps; mean = m; } else if (same) { reps = Math.max(reps, p.topReps); mean = Math.max(mean, m); }
    best = Math.max(best, p.e1RM);
    return up;
  });
  return !moved.slice(-3).some(Boolean);
}
/** The same load is getting harder: three sessions with less and less in reserve, and the reps gained do not explain it.
 *  Reps in reserve falling because the plan asked for another rep is progress, not fatigue. */
export function creepingNow(points) {
  const p = points.slice(-3);
  if (p.length < 3 || p.some(x => x.rir == null)) return false;
  const can = x => (x.topWeight > 0 ? x.topWeight : 1) * (1 + (x.topReps + x.rir) / 30);
  return p[1].rir <= p[0].rir && p[2].rir <= p[1].rir && p[0].rir - p[2].rir >= 2 && p[2].topWeight <= p[0].topWeight + 0.01 && can(p[2]) <= can(p[0]) * 0.97;
}

/** One exercise's recent history: exposures are { date, topWeight, topReps, e1RM, avgRIR }. */
function exposuresFor(key, sessions) {
  const out = [];
  for (const s of [...sessions].sort((a, b) => a.date - b.date)) {
    const sets = (s.exercises || []).filter(e => (e.key || e.name) === key)
      .flatMap(e => (e.sets || []).filter(x => x.reps > 0 && (x.weightLb || 0) >= 0));
    if (!sets.length) continue;
    const top = Math.max(...sets.map(x => x.weightLb || 0));
    const working = sets.filter(x => Math.abs((x.weightLb || 0) - top) < 0.01);
    const rirs = working.map(x => x.rir).filter(r => r != null);
    out.push({ date: s.date, deload: !!s.deload, topWeight: top, topReps: Math.max(...working.map(x => x.reps)), meanReps: working.reduce((n, x) => n + x.reps, 0) / working.length,
      e1RM: Math.max(...sets.map(x => e1RM(x.weightLb || 0, x.reps, x.rir))),
      avgRIR: rirs.length ? rirs.reduce((a, b) => a + b, 0) / rirs.length : null });
  }
  return out;
}
function trendPerWeek(points) {
  if (points.length < 2) return 0;
  const first = points[0].date, xs = points.map(p => (p.date - first) / DAY), ys = points.map(p => p.e1RM), n = points.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  const den = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  if (!(den > 0)) return 0;
  return xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / den * 7;
}
/** Per-lift signals for one exercise key: estimated max, trend, stall and effort-creep flags. */
export function liftSignal(key, name, sessions, now) {
  const all = exposuresFor(key, sessions), work = all.filter(e => !e.deload), ex = work.length ? work : all;
  const last = ex[ex.length - 1];
  if (!last) return null;
  const recent = ex.slice(-2).map(e => e.e1RM);
  const e1 = recent.reduce((a, b) => a + b, 0) / recent.length;
  const points = ex.map(e => ({ ...e, rir: e.avgRIR })), stalled = stalledNow(points), effortCreep = creepingNow(points);
  return { key, name, exposures: ex.length, e1RM: Math.round(e1 * 10) / 10,
    trendPerWeek: Math.round(trendPerWeek(ex.slice(-6)) * 10) / 10, isStalled: stalled, effortCreep,
    needsDeload: effortCreep, lastDaysAgo: Math.max(0, Math.round((now - last.date) / DAY)),
    lastTop: `${num(last.topWeight)} lb × ${last.topReps}` };
}

/**
 * Structured signals from normalized training input, for the summary text and for the client-side
 * SmartCoach fact-check. Input shape:
 * { goals:[], priorities:[], age, sex, equipment, daysPerWeek, sessionLength, dailyMinutes, sessionsPerDay,
 *   injuries:[], fiveRMs:{bench,squat,deadlift} (lb, 0 = not given),
 *   sessions:[{ date (unix seconds), exercises:[{ key, name, muscles:[group…], sets:[{weightLb,reps,rir}] }] }],
 *   now (unix seconds) }
 * Sessions older than 4 weeks are ignored; only completed sets (reps > 0) should be passed in.
 */
export function coachSignals(input = {}) {
  const now = input.now || Math.floor(Date.now() / 1000);
  const sessions = (input.sessions || []).filter(s => s.date <= now && now - s.date <= 28 * DAY);
  const sets4w = sessions.reduce((n, s) => n + s.exercises.reduce((m, e) => m + (e.sets || []).length, 0), 0);
  const weeks = [0, 1, 2, 3].map(w => sessions.filter(s => now - s.date > w * 7 * DAY && now - s.date <= (w + 1) * 7 * DAY).length);
  // Actual sets per muscle group in the last 7 days (a set counts toward its exercise's first muscle group).
  const lastWeek = sessions.filter(s => now - s.date <= 7 * DAY);
  const weeklySets = {};
  for (const s of lastWeek) for (const e of s.exercises || []) {
    const g = (e.muscles || [])[0];
    if (g) weeklySets[g] = (weeklySets[g] || 0) + (e.sets || []).length;
  }
  const volume = Object.entries(weeklySets).map(([group, sets]) => ({ group, sets, level: volumeLevel(group, sets) }));
  // Top lifts by exposures, most recent first.
  const byKey = new Map();
  for (const s of sessions) for (const e of s.exercises || []) {
    const k = e.key || e.name;
    if (!k || byKey.has(k)) continue;
    byKey.set(k, e.name);
  }
  const lifts = [...byKey.entries()]
    .map(([k, name]) => liftSignal(k, name, sessions, now))
    .filter(Boolean)
    .sort((a, b) => b.exposures - a.exposures || b.e1RM - a.e1RM)
    .slice(0, 6);
  return { now, sessions4w: sessions.length, sets4w, sessionsPerWeek: weeks, weeklySets, volume, lifts };
}

/** The plain-text summary sent to the model. Capped at ~1,200 tokens. */
export function coachSummary(input = {}) {
  const s = coachSignals(input);
  const a = input;
  const lines = [];
  const goals = (a.goals || []).map(clean).filter(Boolean);
  const prioText = a.priorityPercents && typeof a.priorityPercents === "object"
    ? Object.entries(a.priorityPercents).filter(([, v]) => Number(v) > 0).sort((x, y) => Number(y[1]) - Number(x[1])).map(([k, v]) => `${k} ${v}%`).join(", ")
    : (a.priorities || []).slice(0, 3).join(" > ") || "not ranked";
  lines.push(`Profile: ${goals.length ? `goals ${goals.join(", ")}` : "no goals recorded"}; priorities ${prioText};`
    + `${a.age ? ` age ${a.age};` : ""} ${a.sex && a.sex !== "unspecified" ? `sex ${a.sex}; ` : ""}equipment ${clean(a.equipment) || "not recorded"}.`);
  lines.push(`Schedule: ${a.daysPerWeek || "?"} days a week, main sessions about ${a.sessionLength || "?"} minutes`
    + `${a.dailyMinutes ? `, at most ${a.dailyMinutes} minutes a day` : ""}${a.sessionsPerDay > 1 ? `, up to ${a.sessionsPerDay} sessions a day` : ", one session a day"}.`);
  const inj = (a.injuries || []).map(clean).filter(Boolean);
  lines.push(inj.length ? `Injuries / areas to avoid loading: ${inj.join(", ")}.` : "Injuries: none marked.");
  const rm = a.fiveRMs || {};
  const given = [["bench", rm.bench], ["squat", rm.squat], ["deadlift", rm.deadlift]].filter(([, v]) => v > 0);
  lines.push(given.length ? `5-rep maxes (lb): ${given.map(([k, v]) => `${k} ${num(v)}`).join(", ")}.` : "5-rep maxes: not given.");
  lines.push(s.sessions4w
    ? `Last 4 weeks: ${s.sessions4w} session${s.sessions4w === 1 ? "" : "s"}, ${s.sets4w} set${s.sets4w === 1 ? "" : "s"}. Sessions per week (most recent first): ${s.sessionsPerWeek.join(", ")}.`
    : "Last 4 weeks: no training logged on this account.");
  if (s.volume.length) {
    lines.push("Actual sets last week vs weekly volume landmarks (MEV = minimum to grow, MAV = best range, MRV = most recoverable): "
      + s.volume.map(v => { const lm = landmark(v.group); return `${v.group} ${v.sets} (MEV ${lm.mev}, MAV ${lm.mav[0]}–${lm.mav[1]}, MRV ${lm.mrv}): ${v.level}`; }).join("; ") + ".");
  }
  if (s.lifts.length) {
    lines.push("Top lifts (estimated 1RM from logged sets, trend per week): " + s.lifts.map(l =>
      `${l.name}: e1RM ${num(l.e1RM)} lb, ${l.trendPerWeek >= 0 ? "+" : ""}${num(l.trendPerWeek)} lb/week, last ${l.lastTop}${l.lastDaysAgo ? `, ${l.lastDaysAgo} day${l.lastDaysAgo === 1 ? "" : "s"} ago` : " today"}`
      + `${l.isStalled ? ", STALLED (no gain in 3 sessions)" : ""}${l.effortCreep ? ", EFFORT CREEPING (same load, less in reserve 3 sessions — deload due)" : ""}`).join("; ") + ".");
  }
  const text = lines.join("\n");
  return text.length > MAX_TOKENS * 4 ? text.slice(0, MAX_TOKENS * 4 - 20) + "\n… (truncated)" : text;
}

/**
 * Client-side SmartCoach fact-check: flags in a model reply that contradict the summary signals.
 * Returns at most 2 plain-word flags, e.g. "SmartCoach disagrees with this: Bench Press shows effort creep — a deload is due, not heavier loads."
 */
export function factCheckFlags(reply, input = {}) {
  const s = coachSignals(input);
  const r = String(reply || "").toLowerCase();
  const flags = [];
  const wantsMore = /\b(add|more|increase|heavier|go up|push harder|extra)\b/.test(r);
  for (const l of s.lifts) {
    if (!l.effortCreep) continue;
    const name = l.name.toLowerCase();
    if (wantsMore && (r.includes(name) || /\b(bench|squat|deadlift|press|row)\b/.test(r))) {
      flags.push(`SmartCoach disagrees with this: ${l.name} shows effort creep — the same load with less in reserve for 3 sessions, so a deload is due, not heavier loads.`);
      break;
    }
  }
  for (const v of s.volume) {
    if (v.level !== "over") continue;
    if (wantsMore && r.includes(v.group.toLowerCase())) {
      flags.push(`SmartCoach disagrees with this: ${v.group} is already over the most recoverable weekly volume (${v.sets} sets), so adding more is not advised.`);
      break;
    }
  }
  for (const l of s.lifts) {
    if (!l.isStalled) continue;
    if (/\b(same weight|keep (the )?weight|don't (change|add)|hold)\b/.test(r) && r.includes(l.name.toLowerCase())) {
      flags.push(`SmartCoach note: ${l.name} has stalled (no gain in 3 sessions) — the usual fix is a small reset, not holding the same weight.`);
      break;
    }
  }
  return flags.slice(0, 2);
}
