// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// batesai.org · help@batesai.org · See ../../LICENSE.
//
// Endgame training science: pure functions, no DOM, no storage, no imports.
// Documented in Docs/TRAINING_SCIENCE.md.

// ---------- Strength estimation ----------

const clampNum = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const finite = v => typeof v === "number" && Number.isFinite(v);

/** Multiplier m so that 1RM = weight * m for `r` reps-to-failure, blending Epley and Brzycki. */
export function oneRmFactor(r) {
  r = clampNum(r, 1, 30);
  if (r === 1) return 1;
  const epley = 1 + r / 30;
  const brzycki = 36 / (37 - r);
  // Brzycki is accurate at low reps and diverges above ~10; fade it out.
  const wB = r <= 10 ? 0.5 : Math.max(0, 0.5 - (r - 10) * 0.05);
  return wB * brzycki + (1 - wB) * epley;
}

/** RPE 10 scale to reps in reserve. */
export const rpeToRir = rpe => clampNum(10 - rpe, 0, 10);
export const rirToRpe = rir => clampNum(10 - rir, 0, 10);

/** Estimated 1RM from a set. RIR (default 0) is added to reps: a set of 8 @ 2 RIR ≈ 10RM. */
export function e1rm(weight, reps, rir = 0) {
  if (!finite(weight) || weight <= 0 || !finite(reps) || reps < 1) return 0;
  const r = reps + (finite(rir) ? clampNum(rir, 0, 6) : 0);
  return weight * oneRmFactor(r);
}

/** Best e1RM among completed sets. */
export function bestE1rm(sets = []) {
  return Math.max(0, ...sets.filter(s => s && s.done !== false).map(s => e1rm(s.weight, s.reps, s.rir ?? 0)));
}

/** Load that yields `reps` with `rir` in reserve for a given e1RM. */
export function loadFor(oneRm, reps, rir = 2) {
  if (!finite(oneRm) || oneRm <= 0) return 0;
  return oneRm / oneRmFactor(reps + clampNum(rir, 0, 6));
}

export const plateStep = (unit = "kg") => (unit === "kg" ? 2.5 : 5);
export const roundLoad = (w, unit = "kg") => {
  const step = plateStep(unit) / 2; // micro-loading: 1.25 kg / 2.5 lb
  return Math.max(0, Math.round(w / step) * step);
};

// ---------- Autoregulated double progression ----------

/**
 * Next prescription for one exercise from the last exposure's completed sets.
 * Combines double progression (build reps across [low, high], then add load) with RIR
 * autoregulation (the reported effort recalibrates load through the e1RM).
 */
export function prescribe({ sets = [], low = 8, high = 12, targetRir = 2, unit = "kg", lower = false } = {}) {
  const done = sets.filter(s => s && s.done !== false && s.reps > 0);
  if (!done.length) return { weight: 0, reps: low, rir: targetRir, e1rm: 0, action: "start",
    reason: "Choose a load you could lift for " + (high + targetRir) + " reps; stop at " + low + "–" + high + " with " + targetRir + " in reserve." };
  const weight = Math.max(...done.map(s => s.weight || 0));
  const working = done.filter(s => Math.abs((s.weight || 0) - weight) < 0.01);
  const oneRm = bestE1rm(working);
  const minReps = Math.min(...working.map(s => s.reps));
  const bestReps = Math.max(...working.map(s => s.reps));
  const rirs = working.map(s => (finite(s.rir) ? s.rir : targetRir));
  const meanRir = rirs.reduce((a, b) => a + b, 0) / rirs.length;
  const step = plateStep(unit) * (lower ? 2 : 1);
  if (weight <= 0) {
    // Bodyweight: rep progression only.
    if (minReps >= high) return { weight: 0, reps: high, rir: targetRir, e1rm: 0, action: "harder-variation",
      reason: "Top of the rep range at bodyweight: switch to a harder variation or add load." };
    return { weight: 0, reps: Math.min(high, bestReps + 1), rir: targetRir, e1rm: 0, action: "reps", reason: "Add a repetition." };
  }
  // Too hard: below range or grinding well past the target effort.
  if (minReps < low && meanRir < targetRir - 1) {
    const w = roundLoad(Math.min(weight * 0.95, loadFor(oneRm, low, targetRir)), unit);
    return { weight: w, reps: low, rir: targetRir, e1rm: oneRm, action: "reduce",
      reason: "Reps fell below range with little in reserve; load reduced to match today's strength." };
  }
  // Double progression trigger: every working set at the top with the target reserve.
  if (minReps >= high && meanRir >= targetRir - 0.5) {
    const byE1rm = loadFor(oneRm, low, targetRir);
    const w = roundLoad(Math.max(weight + step, Math.min(byE1rm, weight * 1.1)), unit);
    return { weight: w, reps: low, rir: targetRir, e1rm: oneRm, action: "load",
      reason: "All working sets reached " + high + " reps with reserve: load up, reps reset to " + low + "." };
  }
  // Sandbagging: far more reserve than prescribed → recalibrate from e1RM.
  if (meanRir >= targetRir + 2) {
    const w = roundLoad(Math.max(weight + step, Math.min(loadFor(oneRm, Math.min(high, bestReps), targetRir), weight * 1.1)), unit);
    return { weight: w, reps: Math.min(high, bestReps), rir: targetRir, e1rm: oneRm, action: "recalibrate",
      reason: "Sets felt much easier than prescribed; load recalibrated from your estimated max." };
  }
  return { weight, reps: Math.min(high, bestReps + 1), rir: targetRir, e1rm: oneRm, action: "reps",
    reason: "Keep the load and add a repetition (double progression)." };
}

// ---------- Volume landmarks ----------

/** Weekly hard sets per muscle (intermediate lifter), after Israetel et al. / Schoenfeld dose-response. */
export const VOLUME_LANDMARKS = Object.freeze({
  chest: { mv: 4, mev: 8, mav: [12, 18], mrv: 22 },
  back: { mv: 6, mev: 10, mav: [14, 20], mrv: 25 },
  shoulders: { mv: 4, mev: 8, mav: [14, 20], mrv: 26 },
  legs: { mv: 6, mev: 8, mav: [12, 18], mrv: 20 },
  posterior: { mv: 3, mev: 6, mav: [10, 16], mrv: 20 },
  calves: { mv: 6, mev: 8, mav: [10, 14], mrv: 18 },
  core: { mv: 0, mev: 4, mav: [8, 16], mrv: 25 },
  arms: { mv: 2, mev: 6, mav: [10, 16], mrv: 22 },
});
export const REQUIRED_MUSCLES = ["chest", "back", "shoulders", "legs", "posterior", "calves", "core"];
const LEVEL_SCALE = { beginner: 0.8, intermediate: 1, advanced: 1.15 };

export function landmarks(muscle, level = "intermediate") {
  const base = VOLUME_LANDMARKS[muscle];
  if (!base) return null;
  const k = LEVEL_SCALE[level] ?? 1;
  const r = v => Math.round(v * k);
  return { mv: r(base.mv), mev: r(base.mev), mav: [r(base.mav[0]), r(base.mav[1])], mrv: r(base.mrv) };
}

/**
 * Mesocycle plan: accumulation weeks ramp from MEV toward the top of MAV (never past MRV),
 * RIR falls 3→1, then a deload week at ~half volume, RIR 4, 90 % load.
 */
export function mesocycle({ weeks = 5, goal = "muscle" } = {}) {
  weeks = clampNum(Math.round(weeks), 3, 8);
  const acc = weeks - 1;
  const out = [];
  for (let w = 1; w <= acc; w++) {
    const t = acc === 1 ? 1 : (w - 1) / (acc - 1);
    out.push({ week: w, deload: false, volume: +t.toFixed(3), rir: Math.max(goal === "strength" ? 1 : 0, Math.round(3 - 2 * t)), loadScale: 1 });
  }
  out.push({ week: weeks, deload: true, volume: -1, rir: 4, loadScale: 0.9 });
  return out;
}

/** Weekly sets for a muscle in a given mesocycle week (volume fraction t in [0,1], -1 = deload). */
export function weeklySetsFor(muscle, t, level = "intermediate") {
  const L = landmarks(muscle, level);
  if (!L) return 0;
  if (t < 0) return Math.max(L.mv, Math.round(L.mev / 2));
  return Math.min(L.mrv - 1, Math.round(L.mev + (L.mav[1] - L.mev) * clampNum(t, 0, 1)));
}

// ---------- Deloads ----------

/**
 * Scheduled + fatigue-triggered deload decision.
 * signals: { week, mesoWeeks, readiness (1–5, recent mean), rirDrift (target − performed, mean),
 *            e1rmDropPct (vs. mesocycle best, %), missedRepSessions (consecutive) }
 */
export function shouldDeload(sig = {}) {
  const reasons = [];
  if (sig.mesoWeeks && sig.week >= sig.mesoWeeks) reasons.push("Scheduled deload week.");
  if (finite(sig.readiness) && sig.readiness <= 2) reasons.push("Readiness has been low.");
  if (finite(sig.rirDrift) && sig.rirDrift >= 2) reasons.push("Sets are much harder than prescribed at the same load.");
  if (finite(sig.e1rmDropPct) && sig.e1rmDropPct >= 5) reasons.push("Estimated strength has dropped " + Math.round(sig.e1rmDropPct) + "%.");
  if (finite(sig.missedRepSessions) && sig.missedRepSessions >= 2) reasons.push("Missed rep targets in consecutive sessions.");
  const scheduled = reasons[0] === "Scheduled deload week.";
  return { deload: reasons.length > 0, scheduled, fatigue: reasons.length > (scheduled ? 1 : 0), reasons };
}

// ---------- Daily undulating periodization ----------

export const DUP = Object.freeze({
  strength: [[3, 6], [6, 8], [8, 12]],
  muscle: [[6, 10], [10, 15], [8, 12]],
  balanced: [[5, 8], [8, 12], [12, 15]],
});
export const dupRange = (goal, exposure) => {
  const set = DUP[goal] || DUP.balanced;
  return set[((exposure % set.length) + set.length) % set.length];
};

// ---------- Exercise metadata, selection, injuries ----------

const NAME_RULES = [
  [/calf/i, "calf", "calves"],
  [/plank|dead bug|bird dog|hollow|leg raise|ab wheel|core|mountain|side plank/i, "core", "core"],
  [/curl(?!.*leg)|hammer/i, "arms", "arms", "pull"],
  [/leg curl|nordic/i, "hinge", "posterior"],
  [/tricep|pushdown|skull|close-grip/i, "arms", "arms", "push"],
  [/lateral|rear delt|face pull|shrug/i, "vertical", "shoulders"],
  [/overhead press|shoulder press|strict press|push press|pike|military|jerk/i, "vertical", "shoulders"],
  [/bench|push-up|pushup|dip|fly|flye|chest|floor press|dumbbell press/i, "push", "chest"],
  [/row|pull-up|pullup|chin|pulldown|pull down|inverted|prone/i, "pull", "back"],
  [/deadlift|rdl|romanian|hinge|bridge|hip thrust|good morning|back extension|clean|snatch|swing|kettlebell/i, "hinge", "posterior"],
  [/squat|lunge|leg press|step-up|split|thruster|pistol/i, "squat", "legs"],
];
/** Infer {pattern, muscle} from an exercise name when the library has no metadata. */
export function inferMeta(name = "") {
  for (const [re, pattern, muscle, family] of NAME_RULES) if (re.test(name)) return { pattern, muscle, family: family || pattern };
  return { pattern: "", muscle: "", family: "" };
}

/** Indirect (fractional) volume credited to other muscles. */
export const SECONDARY = Object.freeze({ push: { shoulders: 0.5, arms: 0.5 }, pull: { arms: 0.5 }, squat: { posterior: 0.5 }, vertical: { arms: 0.25 } });

/** Joints each library movement loads heavily; used to exclude movements for an injury. */
export const JOINT_STRESS = Object.freeze({
  bench: ["shoulder"], dbpress: ["shoulder"], ohp: ["shoulder"], machinepress: ["shoulder"], pike: ["shoulder", "wrist"],
  pushup: ["wrist"], bsquat: ["knee", "lowBack"], squat: ["knee"], split: ["knee"], deadlift: ["lowBack"], rdl: ["lowBack"],
});
export const INJURIES = ["shoulder", "knee", "lowBack", "wrist"];

export const allowedEquipment = equipment =>
  equipment === "gym" ? ["gym", "dumbbells", "bodyweight"] : equipment === "dumbbells" ? ["dumbbells", "bodyweight"] : ["bodyweight"];

const RANK = { gym: 0, dumbbells: 1, bodyweight: 2 };
/**
 * Candidates for a pattern, best first: available equipment, not contraindicated, heaviest-loadable first.
 * Returns [] when nothing safe exists.
 */
export function candidates(library, pattern, { equipment = "gym", injuries = [] } = {}) {
  const ok = allowedEquipment(equipment);
  return library
    .filter(e => e.pattern === pattern && ok.includes(e.equipment))
    .filter(e => !(JOINT_STRESS[e.id] || []).some(j => injuries.includes(j)))
    .sort((a, b) => (RANK[a.equipment] ?? 3) - (RANK[b.equipment] ?? 3));
}
export function selectExercise(library, pattern, opts = {}) {
  return candidates(library, pattern, opts)[0] || null;
}

// ---------- Plateaus ----------

/**
 * history: chronological e1RMs (numbers) or {e1rm} objects for one exercise, one per exposure.
 * Plateau = the best of the last `window` exposures fails to beat the prior best by `minGainPct`.
 */
export function detectPlateau(history = [], { window = 4, minGainPct = 1 } = {}) {
  const xs = history.map(h => (typeof h === "number" ? h : h?.e1rm)).filter(v => finite(v) && v > 0);
  if (xs.length < window + 2) return { plateau: false, reason: "Not enough history yet.", exposures: xs.length };
  const before = Math.max(...xs.slice(0, -window));
  const recent = Math.max(...xs.slice(-window));
  const gainPct = ((recent - before) / before) * 100;
  return { plateau: gainPct < minGainPct, gainPct: +gainPct.toFixed(2), exposures: xs.length,
    reason: gainPct < minGainPct ? "No meaningful e1RM gain in the last " + window + " exposures." : "Still progressing." };
}

/** Swap to the next safe variation of the same pattern (rotates through candidates). */
export function swapExercise(library, id, opts = {}) {
  const current = library.find(e => e.id === id);
  if (!current) return null;
  const list = candidates(library, current.pattern, opts).filter(e => e.id !== id);
  return list[0] || null;
}

/**
 * Outcome telemetry: strength rate per lift from app sessions
 * ({date, exercises:[{key|name, sets:[{weight, reps, completed, rir}]}]}).
 * Compares the best e1RM of the recent window against the best of the preceding window and
 * annualises the change per 30 days. Lifts without history in both windows are skipped.
 * Returns [{key, name, exposures, spanDays, older, recent, pct30}] sorted by exposures desc.
 */
export function strengthRates(sessions = [], { windowDays = 84, recentDays = 28, now = Date.now() } = {}) {
  const byKey = new Map();
  for (const s of sessions || []) {
    const at = Date.parse(s?.date);
    if (!finite(at)) continue;
    for (const e of s.exercises || []) {
      const key = e?.key || e?.exerciseID || e?.name;
      if (!key) continue;
      const best = Math.max(0, ...(e.sets || [])
        .filter(x => x && x.completed !== false && x.reps > 0 && x.weight > 0)
        .map(x => e1rm(x.weight, x.reps, x.rir ?? 0)));
      if (best > 0) {
        if (!byKey.has(key)) byKey.set(key, []);
        byKey.get(key).push({ at, e1rm: best, name: e.name || key });
      }
    }
  }
  const out = [];
  for (const [key, xs] of byKey) {
    xs.sort((a, b) => a.at - b.at);
    const recent = xs.filter(x => now - x.at <= recentDays * 864e5);
    const older = xs.filter(x => now - x.at > recentDays * 864e5 && now - x.at <= windowDays * 864e5);
    if (!recent.length || !older.length) continue;
    const spanDays = Math.max(1, Math.round((xs.at(-1).at - xs[0].at) / 864e5));
    if (spanDays < 14) continue;
    const top = list => list.reduce((b, x) => (x.e1rm > b.e1rm ? x : b)), rBest = top(recent), oBest = top(older), r = rBest.e1rm, o = oBest.e1rm;
    const between = Math.max(14, (rBest.at - oBest.at) / 864e5); // the gain happened between these two sessions, not over the whole history
    if (!(o > 0)) continue;
    out.push({ key, name: xs.at(-1).name, exposures: xs.length, spanDays,
      older: +o.toFixed(1), recent: +r.toFixed(1), pct30: +(((r / o) - 1) * (30 / between) * 100).toFixed(1) });
  }
  return out.sort((a, b) => b.exposures - a.exposures || b.spanDays - a.spanDays);
}

/**
 * Outcome telemetry: share of the last `weeks` rolling 7-day windows holding at least one
 * training session. `isTraining` defaults to a name check; the app passes its recovery filter.
 * Returns {active, total, pct}.
 */
export function adherenceWeeks(sessions = [], { weeks = 12, now = Date.now(),
  isTraining = s => !/recovery/i.test(s?.programName || s?.name || "") } = {}) {
  const days = new Set();
  for (const s of sessions || []) {
    const at = Date.parse(s?.date);
    if (!finite(at) || at > now) continue;
    if (!isTraining(s)) continue;
    days.add(Math.floor((now - at) / (7 * 864e5)));
  }
  const active = Array.from({ length: weeks }, (_, i) => i).filter(i => days.has(i)).length;
  return { active, total: weeks, pct: Math.round((active / weeks) * 100) };
}

/**
 * Outcome nutrition (WORLD_CLASS_GAPS Objective 3): trend from dated weigh-ins
 * ([{d: "YYYY-MM-DD", lb}] — also accepts {date, weight}). Median of entries in the last 10 days
 * vs median of entries 10–28 days ago, as %/week. Needs ≥2 entries in each window over a ≥21-day
 * span, else null (not enough data).
 */
export function weighinTrend(weighins = [], { now = Date.now() } = {}) {
  const pts = [];
  for (const w of weighins || []) {
    const at = Date.parse(w?.d || w?.date);
    const lb = Number(w?.lb ?? w?.weight);
    if (!finite(at) || !(lb > 0) || at > now) continue;
    pts.push({ at, lb });
  }
  pts.sort((a, b) => a.at - b.at);
  if (pts.length < 4 || pts.at(-1).at - pts[0].at < 21 * 864e5) return null;
  const med = xs => { const s = xs.map(x => x.lb).sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
  const recent = pts.filter(p => now - p.at <= 10 * 864e5), prior = pts.filter(p => now - p.at > 10 * 864e5 && now - p.at <= 28 * 864e5);
  if (recent.length < 2 || prior.length < 2) return null;
  const medAt = xs => { const s = xs.map(x => x.at).sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
  const gapWeeks = (medAt(recent) - medAt(prior)) / (7 * 864e5);
  if (!(gapWeeks > 0)) return null;
  const r = med(recent), o = med(prior);
  if (!(o > 0)) return null;
  return { recent: +r.toFixed(1), prior: +o.toFixed(1), pctPerWeek: +((((r / o) - 1) * 100) / gapWeeks).toFixed(2),
    entries: pts.length, spanDays: Math.round((pts.at(-1).at - pts[0].at) / 864e5) };
}
/**
 * Adaptive calorie loop: compare the measured trend against the goal band and move 10 %.
 * goal: "loss" (band −1.0…−0.5 %/wk), "maintain" (±0.25), "gain" (+0.1…+0.5).
 * A cut stalled for 6+ weeks of data (trend above −0.2 %/wk) becomes a 1–2 week diet break at +15 %.
 * Never returns below `floor` (default 1500). Without a trend it holds and says to keep logging.
 */
export function recommendCalories({ calories, goal = "loss", trend, floor = 1500 } = {}) {
  const cal = Math.round(Number(calories) || 0);
  const hold = note => ({ calories: cal, action: "hold", note });
  if (!(cal > 0)) return hold("Enter your current daily calories to get a target.");
  if (!trend) return hold("Log weigh-ins for a few weeks and the target adjusts itself.");
  const step = v => Math.max(floor, Math.round(v / 10) * 10);
  const t = trend.pctPerWeek, span = trend.spanDays || 0;
  if (goal === "loss" && t > -0.2 && span >= 42) return { calories: step(cal * 1.15), action: "diet-break", note: "Loss stalled 6+ weeks: eat at this higher target for 1–2 weeks, then resume the cut." };
  if (t >= -1 && t <= -0.5 && goal === "loss") return hold("Right on track: hold these calories.");
  if (Math.abs(t) <= 0.25 && goal === "maintain") return hold("Weight is stable: hold these calories.");
  if (t >= 0.1 && t <= 0.5 && goal === "gain") return hold("Gaining lean: hold these calories.");
  const tooSlow = (goal === "loss" && t > -0.5) || (goal === "maintain" && t < -0.25) || (goal === "gain" && t < 0.1);
  if (tooSlow) return { calories: step(cal * (goal === "loss" ? 0.9 : 1.1)), action: goal === "loss" ? "cut" : "add", note: goal === "loss" ? "Loss is slower than target: 10% less." : "Below target: 10% more." };
  const tooFast = (goal === "loss" && t < -1) || (goal === "maintain" && t > 0.25) || (goal === "gain" && t > 0.5);
  if (tooFast) return { calories: step(cal * (goal === "loss" ? 1.1 : 0.9)), action: goal === "loss" ? "add" : "cut", note: goal === "loss" ? "Losing faster than target: 10% more to protect muscle." : "Above target: 10% less." };
  return hold("Right on track: hold these calories.");
}

/** Plateau check from logged sessions ({finished, exercises:[{id, sets}]}). */
export function e1rmHistory(sessions = [], id) {
  return sessions
    .filter(s => s.exercises?.some(e => e.id === id))
    .sort((a, b) => (a.finished || 0) - (b.finished || 0))
    .map(s => bestE1rm(s.exercises.filter(e => e.id === id).flatMap(e => e.sets || [])))
    .filter(v => v > 0);
}

// ---------- Program generator ----------

const PATTERN_FOR = { chest: "push", back: "pull", shoulders: "vertical", legs: "squat", posterior: "hinge", calves: "calf", core: "core" };
const COMPOUND = new Set(["push", "pull", "vertical", "squat", "hinge"]);
const MAX_SETS_PER_SESSION_PER_MUSCLE = 6;
const MIN_PER_SET = 2.5; // minutes incl. rest, average

/**
 * Generate an evidence-based program.
 * profile: { goal: strength|muscle|balanced, equipment: gym|dumbbells|bodyweight, days 2–6, minutes, level, injuries[] }
 * Output is compatible with engine.makePlan's {sessions:[{name, exercises:[{id,sets,low,high,rest}]}]} and adds
 * rir, muscle, and a `science` block (mesocycle, progression model, deload rules).
 */
export function generateProgram(library, profile = {}, { week = 1, mesoWeeks = 5 } = {}) {
  const goal = DUP[profile.goal] ? profile.goal : "balanced";
  const days = clampNum(Math.round(profile.days || 3), 2, 6);
  const minutes = clampNum(profile.minutes || 45, 15, 120);
  const level = LEVEL_SCALE[profile.level] ? profile.level : "intermediate";
  const injuries = (profile.injuries || []).filter(i => INJURIES.includes(i));
  const equipment = ["gym", "dumbbells", "bodyweight"].includes(profile.equipment) ? profile.equipment : "bodyweight";
  const meso = mesocycle({ weeks: mesoWeeks, goal });
  const wk = meso[clampNum(week, 1, meso.length) - 1];
  const sessionBudget = Math.max(6, Math.floor(minutes / MIN_PER_SET));
  // Targets per muscle for this week, scaled to fit the time budget (core trimmed first).
  let targets = Object.fromEntries(REQUIRED_MUSCLES.map(m => [m, weeklySetsFor(m, wk.volume, level)]));
  const total = () => Object.values(targets).reduce((a, b) => a + b, 0);
  const budget = sessionBudget * days;
  if (total() > budget) {
    const k = budget / total();
    targets = Object.fromEntries(Object.entries(targets).map(([m, v]) => [m, Math.max(m === "core" ? 2 : 4, Math.floor(v * k))]));
  }
  const sessions = Array.from({ length: days }, (_, i) => ({ name: "", exercises: [], load: 0, exposures: {} }));
  const notes = [];
  for (const muscle of REQUIRED_MUSCLES) {
    const ex = selectExercise(library, PATTERN_FOR[muscle], { equipment, injuries });
    if (!ex) { notes.push("No safe " + muscle + " movement for current injuries/equipment."); continue; }
    const target = targets[muscle];
    const freq = clampNum(Math.ceil(target / MAX_SETS_PER_SESSION_PER_MUSCLE), Math.min(2, days), days);
    // Spread exposures evenly across the week, starting at the least-loaded session.
    const start = sessions.reduce((bi, s, i) => (s.load < sessions[bi].load ? i : bi), 0);
    const slots = Array.from({ length: freq }, (_, k) => (start + Math.round((k * days) / freq)) % days);
    const unique = [...new Set(slots)];
    const base = Math.floor(target / unique.length);
    let extra = target - base * unique.length;
    unique.forEach((si, k) => {
      const sets = Math.max(1, base + (extra-- > 0 ? 1 : 0));
      const exposure = k + (muscle.length % 3); // offset so muscles don't share the same DUP phase
      const [low, high] = muscle === "core" || muscle === "calves" ? [10, 15] : dupRange(goal, exposure);
      const s = sessions[si];
      s.exercises.push({ id: ex.id, sets, low, high, rir: wk.rir,
        rest: !COMPOUND.has(ex.pattern) ? 60 : high <= 6 ? 180 : high <= 10 ? 120 : 90, muscle, pattern: ex.pattern });
      s.load += sets;
    });
  }
  sessions.forEach((s, i) => {
    s.exercises.sort((a, b) => Number(COMPOUND.has(b.pattern)) - Number(COMPOUND.has(a.pattern)) || a.low - b.low);
    s.name = (days <= 3 ? "Full body " : "Session ") + String.fromCharCode(65 + i);
    if (wk.deload) s.exercises.forEach(e => { e.sets = Math.max(1, Math.ceil(e.sets / 2)); });
    for (const e of s.exercises) delete e.pattern;
    delete s.load; delete s.exposures;
  });
  return {
    split: (days <= 3 ? "Full body" : "Distributed full body") + " · evidence-based",
    sessions: sessions.filter(s => s.exercises.length),
    explanation: days + " sessions/week, every muscle ≥2×/week, week " + wk.week + " of a " + meso.length +
      "-week mesocycle (" + (wk.deload ? "deload" : "target " + wk.rir + " RIR") + "). Rep ranges undulate across the week; load rises by double progression and is recalibrated from your reported reps in reserve.",
    science: {
      goal, level, days, minutes, equipment, injuries, week: wk.week, mesocycle: meso,
      weeklySets: targets, progression: "double+rir", autoregulation: "rir", dup: true,
      deload: { scheduled: true, fatigueTriggered: true }, plateauDetection: true, notes,
    },
  };
}

// ---------- Program audit ----------

const WEIGHTS = { volume: 18, frequency: 14, balance: 8, repRanges: 5, undulation: 8, progression: 14, autoregulation: 10, periodization: 10, plateau: 5, selection: 8 };
export const AUDIT_WEIGHTS = Object.freeze({ ...WEIGHTS });

/**
 * Score any program 0–100 on ten evidence-based dimensions and list concrete deficiencies.
 * program: { sessions:[{name, exercises:[{id|name, sets, low, high, rest?, rir?, muscle?}]}], science? }
 * ctx: { library, daysPerWeek (default sessions.length), equipment, injuries, level, progression }
 *   progression overrides inference: "none" | "linear" | "double" | "double+rir".
 */
export function auditProgram(program, ctx = {}) {
  const library = ctx.library || [];
  const lib = new Map(library.map(e => [e.id, e]));
  const sessionsIn = Array.isArray(program?.sessions) ? program.sessions : [];
  const perWeek = clampNum(ctx.daysPerWeek || program?.science?.days || sessionsIn.length || 1, 1, 14);
  // One calendar week = the first `perWeek` sessions of the rotation (repeated if shorter).
  const week = Array.from({ length: perWeek }, (_, i) => sessionsIn[i % Math.max(1, sessionsIn.length)]).filter(Boolean);
  const level = ctx.level || program?.science?.level || "intermediate";
  const equipment = ctx.equipment || program?.science?.equipment;
  const injuries = ctx.injuries || program?.science?.injuries || [];
  const deficiencies = [];
  const meta = e => {
    const known = lib.get(e.id);
    const name = e.name || known?.name || String(e.id || "").replace(/^catalog:/, "");
    const inferred = inferMeta(name);
    return { id: e.id, name, equipment: known?.equipment, pattern: known?.pattern || inferred.pattern,
      muscle: e.muscle || known?.muscle || inferred.muscle, family: inferred.family || known?.pattern };
  };
  const volume = {}, freq = {}, ranges = {}, family = { push: 0, pull: 0 };
  const exList = [];
  week.forEach((s, si) => {
    for (const e of s.exercises || []) {
      const m = meta(e), sets = Math.max(0, Number(e.sets) || 0);
      exList.push({ ...e, ...m, sets });
      if (!m.muscle) continue;
      volume[m.muscle] = (volume[m.muscle] || 0) + sets;
      (freq[m.muscle] ||= new Set()).add(si);
      (ranges[m.muscle] ||= new Set()).add((e.low ?? "?") + "-" + (e.high ?? "?"));
      for (const [mm, k] of Object.entries(SECONDARY[m.pattern] || {})) volume[mm] = (volume[mm] || 0) + sets * k;
      if (m.family === "push" || m.pattern === "vertical") family.push += sets;
      if (m.family === "pull") family.pull += sets;
    }
  });
  const scores = {};
  // 1. Volume vs landmarks.
  {
    const per = REQUIRED_MUSCLES.map(mu => {
      const L = landmarks(mu, level), v = volume[mu] || 0;
      if (v < L.mev) { deficiencies.push({ dimension: "volume", text: mu + ": " + round1(v) + " weekly sets is below MEV (" + L.mev + ")." }); return clampNum(v / L.mev, 0, 1) * (mu === "core" ? 1 : 0.9); }
      if (v > L.mrv) { deficiencies.push({ dimension: "volume", text: mu + ": " + round1(v) + " weekly sets exceeds MRV (" + L.mrv + ") — recovery debt." }); return clampNum(1 - (v - L.mrv) / L.mrv, 0, 1); }
      return 1;
    });
    scores.volume = pct(per.reduce((a, b) => a + b, 0) / per.length);
  }
  // 2. Frequency ≥2×/muscle/week.
  {
    const trained = REQUIRED_MUSCLES.filter(m => m !== "core" && m !== "calves");
    const per = trained.map(m => {
      const f = freq[m]?.size || 0;
      if (f < 2) deficiencies.push({ dimension: "frequency", text: m + " trained " + f + "×/week; 2×/week yields more growth per set." });
      return f >= 2 ? 1 : f === 1 ? 0.25 : 0;
    });
    scores.frequency = pct(per.reduce((a, b) => a + b, 0) / per.length);
  }
  // 3. Balance: push:pull, quads:posterior.
  {
    const ratio = (a, b) => (a && b ? Math.min(a, b) / Math.max(a, b) : 0);
    const pp = ratio(family.push, family.pull), lq = ratio(volume.legs || 0, volume.posterior || 0);
    if (pp < 0.67) deficiencies.push({ dimension: "balance", text: "Push:pull set ratio " + round1(family.push) + ":" + round1(family.pull) + " is unbalanced (shoulder-health risk)." });
    if (lq < 0.5) deficiencies.push({ dimension: "balance", text: "Quad:posterior-chain ratio " + round1(volume.legs || 0) + ":" + round1(volume.posterior || 0) + " is unbalanced." });
    scores.balance = pct((Math.min(1, pp / 0.67) + Math.min(1, lq / 0.5)) / 2);
  }
  // 4. Rep ranges: sane bounds and room to progress.
  {
    let good = 0;
    for (const e of exList) {
      const lo = Number(e.low), hi = Number(e.high);
      good += lo >= 1 && hi <= 30 ? (hi - lo >= 2 ? 1 : hi > lo ? 0.6 : 0.2) : 0;
    }
    if (exList.some(e => Number(e.high) - Number(e.low) < 2)) deficiencies.push({ dimension: "repRanges", text: "Fixed rep targets (e.g. 3×10) leave no room for double progression." });
    scores.repRanges = exList.length ? pct(good / exList.length) : 0;
  }
  // 5. Undulation: each multi-exposure muscle sees ≥2 rep ranges.
  {
    const multi = Object.keys(freq).filter(m => freq[m].size >= 2 && m !== "core" && m !== "calves");
    const und = multi.filter(m => ranges[m].size >= 2).length;
    const anyRanges = new Set(exList.map(e => e.low + "-" + e.high)).size;
    if (!multi.length) scores.undulation = anyRanges >= 2 ? 30 : 0;
    else scores.undulation = pct(und / multi.length);
    if (scores.undulation < 100) deficiencies.push({ dimension: "undulation", text: "Rep ranges do not vary across a muscle's weekly exposures (no daily undulation)." });
  }
  // 6. Progression model.
  {
    const declared = ctx.progression || program?.science?.progression;
    const allRange = exList.length && exList.every(e => Number(e.high) > Number(e.low));
    const model = declared || (allRange ? "double" : "none");
    scores.progression = { "double+rir": 100, double: 65, linear: 50, none: 0 }[model] ?? 0;
    if (scores.progression < 100) deficiencies.push({ dimension: "progression", text: model === "none" ? "No progressive overload: same sets, reps and load every week." : "Progression (" + model + ") is not recalibrated from effort (RIR/e1RM)." });
  }
  // 7. Autoregulation / proximity to failure.
  {
    const withRir = exList.filter(e => finite(e.rir) && e.rir >= 0 && e.rir <= 4).length;
    scores.autoregulation = exList.length ? pct(0.2 + 0.8 * (withRir / exList.length)) : 0;
    if (withRir < exList.length) deficiencies.push({ dimension: "autoregulation", text: "No reps-in-reserve targets: effort is uncontrolled (junk volume or burnout)." });
  }
  // 8. Periodization: mesocycle ramp + scheduled + fatigue deloads.
  {
    const s = program?.science || {};
    const ramp = Array.isArray(s.mesocycle) && s.mesocycle.some(w => !w.deload && w.volume > 0);
    const sched = !!s.deload?.scheduled || (Array.isArray(s.mesocycle) && s.mesocycle.some(w => w.deload));
    const fat = !!s.deload?.fatigueTriggered;
    scores.periodization = (ramp ? 40 : 0) + (sched ? 35 : 0) + (fat ? 25 : 0);
    if (!ramp) deficiencies.push({ dimension: "periodization", text: "No mesocycle volume ramp (MEV → MAV)." });
    if (!sched) deficiencies.push({ dimension: "periodization", text: "No scheduled deload." });
    if (!fat) deficiencies.push({ dimension: "periodization", text: "No fatigue-triggered deload." });
  }
  // 9. Plateau handling.
  scores.plateau = program?.science?.plateauDetection ? 100 : 0;
  if (!scores.plateau) deficiencies.push({ dimension: "plateau", text: "No plateau detection or exercise rotation." });
  // 10. Selection: equipment fit, injuries, rest periods.
  {
    let good = 0;
    for (const e of exList) {
      let s = 1;
      if (equipment && e.equipment && !allowedEquipment(equipment).includes(e.equipment)) { s = 0; deficiencies.push({ dimension: "selection", text: e.name + " needs equipment you don't have." }); }
      if ((JOINT_STRESS[e.id] || []).some(j => injuries.includes(j))) { s = 0; deficiencies.push({ dimension: "selection", text: e.name + " loads an injured joint." }); }
      if (finite(e.rest) && COMPOUND.has(e.pattern) && e.rest < 60) { s *= 0.5; deficiencies.push({ dimension: "selection", text: e.name + ": " + e.rest + "s rest is too short for a compound lift." }); }
      if (!e.muscle) s *= 0.7;
      good += s;
    }
    scores.selection = exList.length ? pct(good / exList.length) : 0;
  }
  const score = Math.round(Object.entries(WEIGHTS).reduce((a, [k, w]) => a + (scores[k] * w) / 100, 0));
  return { score, scores, deficiencies: dedupe(deficiencies), weeklySets: Object.fromEntries(Object.entries(volume).map(([k, v]) => [k, round1(v)])) };
}

const pct = x => Math.round(clampNum(x, 0, 1) * 100);
const round1 = x => Math.round(x * 10) / 10;
const dedupe = list => { const seen = new Set(); return list.filter(d => !seen.has(d.text) && seen.add(d.text)); };
