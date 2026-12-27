// smart-coach.mjs — function-by-function port of SmartCoach.swift (next-session targets,
// estimated 1RM, plate rounding, exercise state, auto model choice, volume landmarks).
// Dates are Unix seconds (web session.date). Weights are pounds, like the Mac app.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { stalledNow, creepingNow } from "./coach-summary.mjs";
import { LB_PER_KG, toDisplay, fromDisplay, PLATES, isLowerBody, progressionStepLb, repRange as engineRepRange } from "./tools.mjs";
import { bwMoveSpec } from "./bodyweight.mjs";

const DAY = 86400;

// ---------- CoachContext ----------
export function coachContext({ model = "auto", experience = "Beginner", goal = "General Fitness", unit = "lb", weekInCycle = 0, cycleWeeks = 6, deloadEnabled = true } = {}) {
  return { model, experience, goal, unit, weekInCycle, cycleWeeks, deloadEnabled };
}
export const isDeloadWeek = c => c.deloadEnabled && c.weekInCycle === c.cycleWeeks;
export const totalWeeks = c => c.cycleWeeks + (c.deloadEnabled ? 1 : 0);
export function weekInCycle(startSecs, nowSecs, total) {
  const days = Math.floor((nowSecs - startSecs) / DAY);
  if (days < 0) return 0;
  return Math.floor(days / 7) % Math.max(1, total);
}

export const MODEL_EXPLANATIONS = {
  auto: "Smart Advisor runs the numbers on every set you log and adjusts how you progress as your training changes.",
  linear: "Same reps every session; add a fixed jump (5 lb upper, 10 lb lower, or 2.5/5 kg) whenever you complete every set. Fast, and it stops working once lifts stall.",
  double: "Work up through a rep range at one weight. When every set reaches the top, the weight goes up and you start again at the bottom.",
  rpe: "You log reps in reserve; the load is worked out from your estimated max so each top set lands near the target effort. Best once you can judge effort honestly.",
  waves: "Loads are a percentage of a training max (90% of your estimated max). Short cycles run a 3-week 5/3/1-style wave; 8+ week cycles run volume, intensity and peak blocks.",
};

// ---------- Estimated 1RM ----------
export function epley(weight, reps) { if (!(reps > 0) || !(weight > 0)) return 0; return reps === 1 ? weight : weight * (1 + reps / 30); }
export function brzycki(weight, reps) { if (!(reps > 0) || !(weight > 0) || reps >= 37) return 0; return weight * 36 / (37 - reps); }
export function e1RM(weight, reps, rir = null) {
  if (!(reps > 0) || !(weight > 0)) return 0;
  if (rir != null && rir >= 0) { const pct = percentOf1RM(reps, 10 - Math.min(rir, 4)); return pct > 0 ? weight / pct : 0; }
  if (reps === 1) return weight;
  if (reps <= 10) return (epley(weight, reps) + brzycki(weight, reps)) / 2;
  return epley(weight, reps);
}
const RTF = [1.0, 0.955, 0.922, 0.892, 0.863, 0.837, 0.811, 0.786, 0.762, 0.739, 0.707, 0.680, 0.653, 0.626, 0.599];
export function percentOf1RM(reps, rpe) {
  if (!(reps > 0)) return 0;
  const rtf = reps + (10 - Math.min(10, Math.max(5, rpe)));
  const i = Math.max(0, rtf - 1), lo = Math.floor(i), hi = lo + 1;
  const v = k => (k < RTF.length ? RTF[k] : Math.max(0.4, RTF[RTF.length - 1] - (k - RTF.length + 1) * 0.027));
  const f = i - lo;
  return v(lo) * (1 - f) + v(hi) * f;
}
export const load = (e1, reps, rpe) => e1 * percentOf1RM(reps, rpe);

// ---------- Plate rounding ----------
export function increment(equipment, unit) {
  switch ((equipment || "").toLowerCase()) {
    case "barbell": case "e-z curl bar": return Math.min(...PLATES[unit]) * 2;
    case "dumbbell": return unit === "kg" ? 2 : 5;
    case "kettlebells": return unit === "kg" ? 4 : 5;
    default: return unit === "kg" ? 2.5 : 5;
  }
}
export function roundToLoadable(pounds, unit, equipment = "barbell") {
  if (!(pounds > 0)) return 0;
  const step = increment(equipment, unit);
  const display = toDisplay(pounds, unit);
  const rounded = Math.max(step, Math.round(display / step) * step);
  return fromDisplay(Math.max(0, rounded), unit);
}

// ---------- State ----------
const keyOf = e => e.key || e.exerciseID || e.name;
/**
 * Which progression a lift belongs to. The same lift can be planned twice a week, say 8–12 on one day and 10–15 on another; each
 * range climbs on its own, because a weight that is right for one is wrong for the other. Myo-reps and rest-pause are judged by
 * their first set only (the short sets after it are cut short on purpose), so they have a track of their own too.
 */
const CLUSTER = e => e?.protocol === "myo" || e?.protocol === "restpause";
export const trackOf = e => e?.track || (CLUSTER(e) ? `c${e.activation ?? e.targetRepMax ?? 0}` : e?.targetRepMin > 0 ? `${e.targetRepMin}-${e.targetRepMax ?? e.targetRepMin}` : null);
export function exposures(key, history, excluding = null) {
  const out = [];
  for (const session of [...history].sort((a, b) => a.date - b.date)) {
    if (session.id === excluding) continue;
    const mine = session.exercises.filter(e => keyOf(e) === key), done = e => e.sets.filter(s => s.completed !== false && s.reps > 0);
    const sets = mine.flatMap(e => (CLUSTER(e) ? done(e).slice(0, 1) : done(e)));
    if (!sets.length) continue;
    const top = Math.max(...sets.map(s => s.weight || 0));
    const working = sets.filter(s => Math.abs((s.weight || 0) - top) < 0.01);
    const rirs = working.map(s => s.rir).filter(r => r != null);
    const best = Math.max(...sets.map(s => e1RM(s.weight, s.reps, s.rir)));
    const wave = mine.find(e => e.wave)?.wave || null; // the training max and reps this session was built from
    out.push({ date: session.date, topWeight: top, topReps: Math.max(...working.map(s => s.reps)), meanReps: working.reduce((n, s) => n + s.reps, 0) / working.length,
      e1RM: best, workingSets: working, allSets: sets, wave, track: mine.map(trackOf).find(Boolean) || null, deload: !!session.deload,
      averageRIR: rirs.length ? rirs.reduce((a, b) => a + b, 0) / rirs.length : null });
  }
  // Workouts saved before 8.0.0 do not say they were a deload week: half the sets at about 90% of the session before is one.
  for (let i = 1; i < out.length; i++) {
    const a = out[i - 1], b = out[i], ratio = a.topWeight > 0 ? b.topWeight / a.topWeight : 1;
    if (!a.deload && a.workingSets.length > 1 && b.workingSets.length <= a.workingSets.length * 0.6 && ratio >= 0.85 && ratio <= 0.95) b.deload = true;
  }
  return out;
}
/** The sessions progress is judged on: everything but deload weeks (all of them when there is nothing else). */
const workingExposures = ex => { const w = ex.filter(e => !e.deload); return w.length ? w : ex; };
/** A session missed its reps: under the wave's own rep targets when it was a wave, under the rep range otherwise. */
const missedReps = (e, repRange) => (e.wave?.reps ? e.wave.reps.some((r, i) => (e.allSets[i]?.reps ?? 0) < r) : !!repRange && e.workingSets.some(s => s.reps < repRange[0]));
export function trendPerWeek(points) {
  if (points.length < 2) return 0;
  const first = points[0].date;
  const xs = points.map(p => (p.date - first) / DAY), ys = points.map(p => p.e1RM), n = points.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  const den = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  if (!(den > 0)) return 0;
  return xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / den * 7;
}
export function state(key, history, { repRange = null, excluding = null, now = Date.now() / 1000, track = null } = {}) {
  const every = exposures(key, history, excluding), own = track ? every.filter(e => e.track === track) : every;
  // Workouts that never saved a range (older ones, or typed in by hand) stand in until this range has a session of its own.
  const all = own.length ? own : every.filter(e => !e.track).length ? every.filter(e => !e.track) : every, seeded = !own.length && all === every && every.length > 0 && !!track;
  const ex = workingExposures(all);
  const last = ex[ex.length - 1];
  if (!last) return null;
  const recent = ex.slice(-2).map(e => e.e1RM);
  const e1 = recent.reduce((a, b) => a + b, 0) / recent.length;
  const bestE1 = Math.max(...ex.map(e => e.e1RM));
  let bestSet = null, bestSetE1 = 0;
  for (const e of ex) for (const s of e.workingSets) { const v = e1RM(s.weight, s.reps); if (v > bestSetE1) { bestSetE1 = v; bestSet = s; } }
  const points = ex.map(e => ({ ...e, rir: e.averageRIR })), stalled = stalledNow(points), creep = creepingNow(points);
  const missedTwice = ex.length >= 2 && ex.slice(-2).every(e => missedReps(e, repRange));
  let readiness = 100;
  if (missedTwice) readiness -= 30;
  if (creep) readiness -= 25;
  if (stalled) readiness -= 15;
  if (last.averageRIR != null && last.averageRIR < 1) readiness -= 10;
  if ((now - all.at(-1).date) / DAY > 14) readiness -= 15;
  return { key, seeded, exposures: ex, e1RM: e1, bestE1RM: bestE1, bestSet, recentRIR: last.averageRIR, trendPerWeek: trendPerWeek(ex.slice(-6)),
    isStalled: stalled, missedRepsTwice: missedTwice, effortCreep: creep, readiness: Math.max(0, Math.min(100, readiness)),
    get needsDeload() { return this.missedRepsTwice || this.effortCreep; } };
}

// ---------- Auto model choice ----------
export function resolvedModel(ctx, st) {
  if (ctx.goal === "Longevity" && ctx.model === "waves") return "double";
  if (ctx.goal === "Longevity" && (ctx.model === "linear" || (ctx.model === "auto" && ctx.experience === "Beginner"))) return "double";
  if (ctx.model !== "auto") return ctx.model;
  const n = st?.exposures.length ?? 0;
  switch (ctx.experience) {
    case "Beginner": return (st?.isStalled || n >= 24) ? "double" : "linear";
    case "Intermediate": return ctx.goal === "Get Stronger" ? "waves" : "double";
    default: {
      if (ctx.goal === "Get Stronger") return "waves";
      const hasRIR = st?.exposures.slice(-3).some(e => e.averageRIR != null) ?? false;
      return hasRIR || n === 0 ? "rpe" : "double";
    }
  }
}

// ---------- Prescription ----------
export const WAVE_WEEKS = [[[0.65, 5], [0.75, 5], [0.85, 5]], [[0.70, 3], [0.80, 3], [0.90, 3]], [[0.75, 5], [0.85, 3], [0.95, 1]]];
export function block(week, cycleWeeks) {
  const w = Math.max(1, cycleWeeks);
  const a = Math.max(1, Math.round(w * 0.4)), i = Math.max(1, Math.round(w * 0.4));
  if (week < a) return "Accumulation";
  if (week < a + i || w < 3) return "Intensification";
  return "Realization";
}
export const blockScheme = b => ({ Accumulation: { sets: 4, reps: 8, pct: 0.70 }, Intensification: { sets: 4, reps: 5, pct: 0.80 }, Realization: { sets: 3, reps: 2, pct: 0.90 } }[b]);
export const targetRPE = goal => (goal === "Get Stronger" ? 8.5 : goal === "Build Muscle" ? 8 : 7.5);
const num = v => (Math.round(v * 10) / 10).toLocaleString("en-US");
const wtxt = (lb, unit) => `${num(toDisplay(lb, unit))} ${unit}`;

/**
 * The training max behind the waves (5/3/1): 90% of the estimated max to start with, then it moves by results, not by re-guessing
 * from easy sets. One step up when a wave ends with its reps made, 10% down after two sessions short of their reps, sooner up when a
 * last set shows more. Re-reading it from every session made it shrink each cycle, because a planned set never shows a full max.
 */
export function trainingMax(st, ctx, jump) {
  const last = st.exposures.at(-1), prev = last.wave;
  const shown = Math.round(Math.max(...st.exposures.slice(-4).map(e => e.e1RM)) * 0.9);
  if (!(prev?.tm > 0)) return { tm: shown, note: "" };
  if (st.missedRepsTwice && st.exposures.slice(-2).every(e => e.wave && Math.abs(e.wave.tm - prev.tm) < 0.01)) return { tm: prev.tm * 0.9, note: "A little lighter to get your reps back. " };
  const starting = (ctx.cycleWeeks >= 8 ? ctx.weekInCycle : ctx.weekInCycle % 3) === 0;
  let tm = prev.tm;
  if (starting && prev.week > 0 && !missedReps(last, null)) tm += jump;
  if (last.e1RM * 0.9 > tm + jump / 2) tm = Math.min(Math.round(last.e1RM * 0.9), prev.tm + jump * 2);
  return { tm, note: tm > prev.tm + 0.01 ? "Weights go up. " : "" };
}

/** SmartCoach.prescribe. `exercise` is a web exercise (core.makeExercise shape). */
export function prescribe(exercise, history, ctx, { excluding = null, now = Date.now() / 1000, equipment = null } = {}) {
  const tracking = exercise.tracking || "weighted";
  if (tracking === "timed") return null;
  const jointSafe = ctx.goal === "Longevity";
  let range = engineRepRange(exercise);
  if (jointSafe && range[0] < 8) range = [8, Math.max(12, range[1])];
  const effortCap = jointSafe ? 7.5 : null;
  const st = state(keyOf(exercise), history, { repRange: range, excluding, now, track: trackOf(exercise) });
  // Wave and block schemes (5/3/1-style and 8/5/2 reps, % of training max) are for heavy strength lifts. On an accessory they
  // ignore the planned range (2-rep sets on leg extensions), so accessories progress through their own range instead.
  const picked = resolvedModel(ctx, st), model = picked === "waves" && !(exercise.heavy && range[0] < 10) ? "double" : picked; // a heavy lift planned at 10–15 reps keeps its reps too
  const unit = ctx.unit;
  const eq = equipment ?? (tracking === "bodyweight" ? "body only" : "barbell");
  const jump = progressionStepLb(isLowerBody(exercise.primaryMuscles), unit);
  const setCount = Math.max(1, Math.min(exercise.targetSets ?? st?.exposures.at(-1)?.workingSets.length ?? 3, 10));
  const rnd = lb => roundToLoadable(lb, unit, eq);
  const rows = (reps, lb, n = setCount) => Array.from({ length: Math.max(1, n) }, () => ({ reps, weightLb: lb }));
  const P = (m, kind, sets, rpe, reason) => ({ model: m, kind, sets, targetRPE: rpe, reason, topLoad: Math.max(...sets.map(s => s.weightLb)), topReps: sets.at(-1).reps });
  const last = st?.exposures.at(-1);
  if (!st || !last) {
    if (exercise.targetLoadLb > 0) return P(model, "baseline", rows(range[0], rnd(exercise.targetLoadLb)), null, "Your starting weight. Change it if it feels off.");
    return null;
  }
  const top = last.topWeight, bw = top <= 0;
  // First time at this rep range, but the lift is known: start from what it has shown elsewhere, at the effort planned.
  if (st.seeded && !bw && st.e1RM > 0) {
    const rir = Number.isFinite(exercise.targetRir) ? exercise.targetRir : 2, dl = isDeloadWeek(ctx), l = rnd(load(st.e1RM, range[0], 10 - rir) * (dl ? 0.9 : 1));
    return P(model === "waves" ? "double" : model, dl ? "deload" : "baseline", rows(range[0], l, dl ? Math.max(1, Math.floor((setCount + 1) / 2)) : setCount), effortCap, `First time at ${range[0]}–${range[1]} reps.`);
  }
  // A 5/3/1-style lift is judged by its own waves: a planned single is not a missed rep range.
  const waved = model === "waves" && !bw, needsDeload = st.needsDeload && !(waved && !st.effortCreep && !st.exposures.slice(-2).every(e => e.wave));
  const wv = waved ? trainingMax(st, ctx, jump) : null;
  if (isDeloadWeek(ctx)) {
    if (wv) { const l = rnd(wv.tm * 0.7); return P(model, "deload", rows(range[0], l, Math.max(1, Math.floor((setCount + 1) / 2))), 6, "Lighter week: half the sets, nothing hard."); }
    const l = bw ? 0 : rnd(top * 0.9);
    return P(model, "deload", rows(range[0], l, Math.max(1, Math.floor((setCount + 1) / 2))), 6, "Lighter week: half the sets, nothing hard.");
  }
  if (needsDeload && !bw && !waved) {
    const l = rnd(top * 0.9);

    return P(model, "deload", rows(range[0], l, Math.max(1, setCount - 1)), 7, `Down to ${wtxt(l, unit)} today. Hit every rep, then build back up.`);
  }
  const working = last.workingSets;
  // Logged effort beats a fixed step: two or more reps further from failure than planned means the load is too light, so it goes
  // straight to what the set showed, at most 10% at a time. This is also how a load that fell too far climbs back quickly.
  const plannedRir = Number.isFinite(exercise.targetRir) ? exercise.targetRir : 2, jumpTo = reps => {
    if (jointSafe || last.averageRIR == null || last.averageRIR < plannedRir + 2 || !working.every(s => s.reps >= reps)) return null;
    const l = rnd(Math.min(top * 1.1, load(last.e1RM, reps, 10 - plannedRir)));
    return l > top + jump ? l : null;
  };
  const tooLight = l => `Up ${wtxt(l - top, unit)}: you had plenty left last time.`;
  const allHitTop = working.every(s => s.reps >= range[1] && (s.rir ?? 2) >= (jointSafe ? 2 : 1));
  switch (model) {
    case "linear": case "auto": {
      const reps = range[0];
      if (bw) {
        const highRiskBw = !!bwMoveSpec(exercise)?.highRisk;
        const best = Math.max(reps, ...working.map(s => s.reps));
        const cap = highRiskBw ? range[1] : range[1] + 5;
        return P("linear", "bodyweight", rows(Math.min(best + 1, cap), 0), highRiskBw ? Math.min(effortCap ?? 8, 8.5) : effortCap, highRiskBw ? `Warm up first, then aim for ${Math.min(best + 1, cap)} controlled reps (leave 1–2 in reserve).` : `Add a rep to each set. Your best is ${best}.`);
      }
      const light = jumpTo(reps); if (light) return P("linear", "increase", rows(reps, light), effortCap, tooLight(light));
      if (st.isStalled && rnd(top * 0.9) < top) { const l = rnd(top * 0.9); return P("linear", "reset", rows(reps, l), effortCap, `Down to ${wtxt(l, unit)} to build past your old best.`); }
      if (working.every(s => s.reps >= reps)) { const l = rnd(top + jump); return P("linear", "increase", rows(reps, l), effortCap, `Up ${wtxt(l - top, unit)}: you hit every set last time.`); }
      return P("linear", "hold", rows(reps, top), effortCap, `Same weight. Hit ${reps} on every set to move up.`);
    }
    case "double": {
      const light = bw ? null : jumpTo(range[0]); if (light) return P("double", "increase", rows(range[0], light), effortCap, tooLight(light));
      if (st.isStalled && !bw && rnd(top * 0.9) < top) { const l = rnd(top * 0.9); return P("double", "reset", rows(range[0], l), effortCap, `Down to ${wtxt(l, unit)} to build past your old best.`); }
      if (allHitTop) {
        if (bw) return P("double", "bodyweight", rows(range[1], 0), effortCap, "Ready for more weight or a harder variation.");
        const l = rnd(top + jump);
        return P("double", "increase", rows(range[0], l), effortCap, `Up ${wtxt(l - top, unit)}, back to ${range[0]} reps.`);
      }
      // A set under the range means the range comes first; asking for a rep more than the best set would only miss again.
      if (working.some(s => s.reps < range[0])) return P("double", "hold", rows(range[0], top), effortCap, `Same weight. Hit ${range[0]} on every set.`);
      const best = Math.max(range[0], ...working.map(s => s.reps));
      const next = Math.min(Math.max(best + 1, range[0]), range[1]);
      return P("double", "addReps", rows(next, top), effortCap, `Same weight, aim for ${next} reps.`);
    }
    case "rpe": {
      if (bw) return P("rpe", "bodyweight", rows(range[1], 0), 8, "Stop each set with about 2 reps left.");
      let rpe = targetRPE(ctx.goal); if (st.isStalled) rpe -= 1;
      let reps = ctx.goal === "Get Stronger" ? range[0] : Math.floor((range[0] + range[1]) / 2);
      const l = rnd(load(st.e1RM, reps, rpe));
      // The next weight up is out of reach (a 5 lb step on a 15 lb dumbbell is a third): add reps until it is not.
      if (Math.abs(l - top) < 0.01 && last.topReps >= reps && working.every(s => s.reps >= reps && (s.rir ?? 0) >= 1)) {
        const more = Math.min(last.topReps + 1, Math.max(range[1], reps + 3));
        if (more > reps) return P("rpe", "addReps", rows(more, top), null, `Same weight, aim for ${more} reps.`);
      }
      return P("rpe", "autoregulated", rows(reps, l), rpe, `Aim for ${reps} reps, stopping with about ${Math.max(0, Math.round(10 - rpe))} left.`);
    }
    case "waves": {
      if (bw) {
        const highRiskBw = !!bwMoveSpec(exercise)?.highRisk;
        const best = Math.max(range[0], ...working.map(s => s.reps));
        const nextReps = highRiskBw ? Math.min(best + 1, range[1]) : best + 1;
        return P("waves", "bodyweight", rows(nextReps, 0), highRiskBw ? Math.min(effortCap ?? 8, 8.5) : null, highRiskBw ? "Warm up first, then crisp reps stopping with 1–2 left." : "Add a rep to each set.");
      }
      const { tm, note } = wv;
      if (ctx.cycleWeeks >= 8) {
        const b = block(ctx.weekInCycle, ctx.cycleWeeks), s = blockScheme(b), l = rnd(tm * s.pct);
        return { ...P("waves", "percentage", rows(s.reps, l, s.sets), null, `${note}${s.sets} sets of ${s.reps}.`), wave: { tm, week: ctx.weekInCycle, reps: Array.from({ length: s.sets }, () => s.reps) } };
      }
      const wk = ctx.weekInCycle % 3;
      const plan = WAVE_WEEKS[wk].map(([pct, reps]) => ({ reps, weightLb: rnd(tm * pct) }));
      return { ...P("waves", "percentage", plan, null, `${note}Build up each set. On the last one, get as many good reps as you can.`), wave: { tm, week: wk, reps: plan.map(s => s.reps) } };
    }
  }
  return null;
}

// ---------- Weekly volume landmarks ----------
export const LANDMARKS = [
  { group: "Chest", mev: 8, mav: [12, 20], mrv: 22 }, { group: "Back", mev: 10, mav: [14, 22], mrv: 25 },
  { group: "Shoulders", mev: 8, mav: [16, 22], mrv: 26 }, { group: "Biceps", mev: 8, mav: [14, 20], mrv: 26 },
  { group: "Triceps", mev: 6, mav: [10, 14], mrv: 18 }, { group: "Quads", mev: 8, mav: [12, 18], mrv: 20 },
  { group: "Hamstrings", mev: 6, mav: [10, 16], mrv: 20 }, { group: "Glutes", mev: 4, mav: [8, 12], mrv: 16 },
  { group: "Calves", mev: 8, mav: [12, 16], mrv: 20 }, { group: "Core", mev: 4, mav: [10, 16], mrv: 25 },
];
export const landmark = g => LANDMARKS.find(l => l.group === g) || null;
export function groupForMuscle(m) {
  switch (String(m).toLowerCase()) {
    case "chest": case "pectorals": return "Chest";
    case "lats": case "middle back": case "lower back": case "traps": case "back": return "Back";
    case "shoulders": case "delts": return "Shoulders";
    case "biceps": case "forearms": return "Biceps";
    case "triceps": return "Triceps";
    case "quadriceps": case "quads": case "legs": return "Quads";
    case "hamstrings": return "Hamstrings";
    case "glutes": case "abductors": case "adductors": return "Glutes";
    case "calves": return "Calves";
    case "abdominals": case "abs": case "core": return "Core";
    default: return null;
  }
}
export function volumeStatus(group, sets) {
  const lm = landmark(group); if (!lm) return null;
  const s = (n) => (n === 1 ? "" : "s");
  if (sets < lm.mev) return { landmark: lm, sets, level: "under", advice: `${group} under target: add ${lm.mev - sets} set${s(lm.mev - sets)} this week.` };
  if (sets < lm.mav[0]) return { landmark: lm, sets, level: "maintenance", advice: `${group} at maintenance. ${lm.mav[0] - sets} more to grow.` };
  if (sets <= lm.mav[1]) return { landmark: lm, sets, level: "productive", advice: `${group} on target (${lm.mav[0]}–${lm.mav[1]}).` };
  if (sets <= lm.mrv) return { landmark: lm, sets, level: "high", advice: `${group} high. Fine for a block, watch recovery.` };
  return { landmark: lm, sets, level: "over", advice: `${group} over what most people recover from: cut ${sets - lm.mrv} set${s(sets - lm.mrv)}.` };
}
export { LB_PER_KG };
