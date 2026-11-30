// program-generator.mjs — priority-weighted custom programs and mesocycles on top of the SmartPlanner port.
// Takes the onboarding answers (ranked priorities, age, sex, training age, injuries, equipment, days, session
// length) and builds one week of sessions plus a single mesocycle. Also merges several catalog programs and/or
// the generated one into one editable program, never letting a muscle go over its (age-adjusted) MRV.
// See Docs/PROGRAMMING_MODEL.md for every rule and constant.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import * as SP from "./smart-planner.mjs";
import { LANDMARKS, coachContext, prescribe } from "./smart-coach.mjs";
import { CATALOG as PROGRAM_CATALOG, planFor, parseTarget, newId } from "./programs.mjs";

// ---------- Questions ----------
export const PRIORITIES = [
  { id: "muscle", label: "Build muscle", goal: "Build Muscle", icon: "💪" },
  { id: "strength", label: "Get stronger", goal: "Get Stronger", icon: "🏋️" },
  { id: "longevity", label: "Longevity & healthspan", goal: "Longevity", icon: "🛡️" },
  { id: "mobility", label: "Mobility & range of motion", goal: "Increase Flexibility", icon: "🤸" },
  { id: "fatloss", label: "Lose fat", goal: "Lose Weight", icon: "🔥" },
  { id: "conditioning", label: "Conditioning & endurance", goal: "Improve Endurance", icon: "🏃" },
  { id: "sport", label: "Sport performance", goal: "General Fitness", icon: "⚡" },
];
export const PRIORITY_IDS = PRIORITIES.map(p => p.id);
export const INJURY_AREAS = ["Shoulder", "Knee", "Low back", "Wrist", "Hip", "Neck", "Elbow"];
export const SEXES = [["male", "Male"], ["female", "Female"], ["unspecified", "Prefer not to say"]];
export const DECAY = 0.6;

/** Lifts the Swift catalog does not tag for these areas (Swift tags only Shoulder, Knee and Low back). */
export const EXTRA_FLAGS = (() => {
  const t = {
    Wrist: ["Push-ups", "Incline Push-ups", "Archer Push-ups", "Diamond Push-ups", "Pike Push-ups", "Incline Pike Push-ups", "Front Squats", "Barbell Curls", "Skull Crushers", "Ab Wheel Rollouts", "Plank", "Side Plank"],
    Elbow: ["Skull Crushers", "Overhead Dumbbell Extensions", "Weighted Dips", "Diamond Push-ups", "Barbell Curls", "Chin-ups"],
    Neck: ["Back Squats", "Barbell Box Squats", "Overhead Press", "Pike Push-ups", "Incline Pike Push-ups"],
    Hip: ["Pistol Squats", "Bulgarian Split Squats", "Deadlifts", "Kettlebell Swings", "Front Squats", "Walking Lunges"],
  };
  const out = {};
  for (const [area, names] of Object.entries(t)) for (const n of names) (out[n] ||= []).push(area);
  return out;
})();

export function defaultAnswers() {
  return { priorities: [...PRIORITY_IDS], age: 35, sex: "unspecified", trainingYears: 1, injuries: [], equipment: "Full Gym", daysPerWeek: 4, sessionLength: 60 };
}
export function normalizeAnswers(a = {}) {
  const d = defaultAnswers(), o = { ...d, ...a };
  const pr = (o.priorities || []).filter(id => PRIORITY_IDS.includes(id));
  o.priorities = [...new Set([...pr, ...PRIORITY_IDS])];
  o.age = clamp(Math.round(Number(o.age) || d.age), 13, 100);
  o.trainingYears = clamp(Number(o.trainingYears) || 0, 0, 60);
  o.injuries = (o.injuries || []).filter(x => INJURY_AREAS.includes(x));
  o.daysPerWeek = clamp(Math.round(Number(o.daysPerWeek) || d.daysPerWeek), 2, 7);
  o.sessionLength = clamp(Math.round(Number(o.sessionLength) || d.sessionLength), 20, 120);
  if (!["Full Gym", "Home Gym", "Minimal", "Bodyweight"].includes(o.equipment)) o.equipment = d.equipment;
  if (!SEXES.some(([v]) => v === o.sex)) o.sex = "unspecified";
  return o;
}
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const r1 = v => Math.round(v * 10) / 10;

/** Rank-decaying weights: 0.6^rank, normalised to sum 1. */
export function priorityWeights(order) {
  const ids = normalizeAnswers({ priorities: order }).priorities;
  const raw = ids.map((_, i) => DECAY ** i), sum = raw.reduce((a, b) => a + b, 0);
  return Object.fromEntries(ids.map((id, i) => [id, raw[i] / sum]));
}
export function experienceFor(years) {
  return years < 1 ? "Beginner" : years < 3 ? "Intermediate" : years < 6 ? "Advanced" : "Expert";
}
/** Age tiers: recovery/volume factor, MRV factor, loading weeks before a deload, joint-safe selection. */
export function ageTier(age) {
  if (age >= 55) return { id: "55+", volume: 0.8, mrv: 0.8, maxLoadingWeeks: 3, jointSafe: true, preferLongevity: true, minRir: 2, balance: true };
  if (age >= 40) return { id: "40+", volume: 0.9, mrv: 0.9, maxLoadingWeeks: 4, jointSafe: false, preferLongevity: true, minRir: 1, balance: false };
  return { id: "under40", volume: 1, mrv: 1, maxLoadingWeeks: 6, jointSafe: false, preferLongevity: false, minRir: 0, balance: false };
}
/** Modest sex adjustments: women tolerate a little more volume and recover faster between sets at the same relative load. */
export function sexFactors(sex) {
  return sex === "female" ? { volumeHi: 1.1, mrv: 1.1, isoRepBonus: 2 } : { volumeHi: 1, mrv: 1, isoRepBonus: 0 };
}

// ---------- Weekly targets ----------
/** Blended weekly set range per group: Σ weight × SmartPlanner.targetRange(goal), then age/sex, capped at the adjusted MRV. */
export function volumeTargets(answers, weights = priorityWeights(answers.priorities)) {
  const a = normalizeAnswers(answers), exp = experienceFor(a.trainingYears), tier = ageTier(a.age), sx = sexFactors(a.sex);
  const out = {};
  for (const lm of LANDMARKS) {
    let lo = 0, hi = 0;
    for (const p of PRIORITIES) { const [l, h] = SP.targetRange(lm.group, { goal: p.goal, experience: exp }); lo += weights[p.id] * l; hi += weights[p.id] * h; }
    const cap = Math.floor(lm.mrv * tier.mrv * sx.mrv);
    hi = Math.min(cap, hi * tier.volume * sx.volumeHi);
    lo = Math.min(hi, lo * tier.volume);
    out[lm.group] = { lo: r1(lo), hi: r1(hi), mrv: cap };
  }
  return out;
}

// ---------- Session mix ----------
const KIND_CLASS = { strength: "strength", mixed: "strength", zone2: "cardio", intervals: "cardio", gentleIntervals: "cardio", mobility: "mobility", recovery: "mobility" };
/** Share of the week each session class should take, from the weights. */
export function mixTargets(w) {
  const strength = w.muscle + w.strength + 0.6 * w.longevity + 0.5 * w.fatloss + 0.6 * w.sport + 0.3 * w.conditioning + 0.4 * w.mobility;
  const cardio = 0.9 * w.conditioning + 0.5 * w.fatloss + 0.25 * w.longevity + 0.3 * w.sport;
  const mobility = 0.6 * w.mobility + 0.15 * w.longevity + 0.1 * w.sport;
  const sum = strength + cardio + mobility;
  return { strength: strength / sum, cardio: cardio / sum, mobility: mobility / sum };
}
function candidateFit(specs, t) {
  const n = specs.length, c = { strength: 0, cardio: 0, mobility: 0 };
  for (const s of specs) c[KIND_CLASS[s.kind]] += s.kind === "mixed" ? 0.85 : 1, s.kind === "mixed" && (c.cardio += 0.15);
  return Math.abs(c.strength / n - t.strength) + Math.abs(c.cardio / n - t.cardio) + Math.abs(c.mobility / n - t.mobility);
}
const INTENSITY_OF = { muscle: "hypertrophy", strength: "heavy", longevity: "foundation", fatloss: "circuit", conditioning: "endurance", sport: "general", mobility: "general" };
/** Daily-undulating intensities for k strength sessions by largest remainder over the weights. */
export function intensityMix(w, k, ordered) {
  // Undulate between the top two priorities on short weeks, the top three from five lifting days.
  const ids = ordered.filter(id => w[id] > 0).slice(0, k <= 4 ? 2 : 3);
  const tot = ids.reduce((s, id) => s + w[id], 0);
  const quota = ids.map(id => ({ id, q: w[id] / tot * k }));
  const base = quota.map(x => ({ id: x.id, n: Math.floor(x.q), r: x.q - Math.floor(x.q) }));
  let left = k - base.reduce((a, b) => a + b.n, 0);
  [...base].sort((a, b) => b.r - a.r || ids.indexOf(a.id) - ids.indexOf(b.id)).forEach(b => { if (left > 0) { b.n++; left--; } });
  const out = [];
  for (const b of base) for (let i = 0; i < b.n; i++) out.push(INTENSITY_OF[b.id]);
  return out.slice(0, k);
}

// ---------- Placement (greedy recovery cost; replaces SmartPlanner.place) ----------
function placeWeek(specs, sl) {
  const left = [...specs].sort((a, b) => SP.specFatigue(b).reduce((x, y) => x + y, 0) - SP.specFatigue(a).reduce((x, y) => x + y, 0));
  const out = new Array(sl.length).fill(null);
  const order = sl.map((s, i) => i).sort((a, b) => sl[b].restBefore - sl[a].restBefore || a - b);
  for (const i of order) {
    let best = 0, bestCost = Infinity;
    left.forEach((s, j) => {
      const prev = out[(i - 1 + sl.length) % sl.length], next = out[(i + 1) % sl.length];
      let cost = 0;
      if (prev && SP.overlap(SP.specFatigue(prev), SP.specFatigue(s))) cost += SP.decay(sl[i].restBefore) * 10;
      if (next && SP.overlap(SP.specFatigue(s), SP.specFatigue(next))) cost += SP.decay(sl[(i + 1) % sl.length].restBefore) * 10;
      if (prev && SP.isHard(prev) && SP.isHard(s)) cost += SP.decay(sl[i].restBefore) * 4;
      cost += j * 0.01;
      if (cost < bestCost) { bestCost = cost; best = j; }
    });
    out[i] = left.splice(best, 1)[0];
  }
  return out;
}

// ---------- Generation ----------
/** Spread training days through the week unless the user picked their own. */
export const SPREAD = { 2: ["Monday", "Thursday"], 3: ["Monday", "Wednesday", "Friday"], 4: ["Monday", "Tuesday", "Thursday", "Friday"], 5: ["Monday", "Tuesday", "Wednesday", "Friday", "Saturday"], 6: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], 7: SP.WEEK_ORDER };
export const trainingDays = a => (a.weekdays?.length === a.daysPerWeek ? a.weekdays : SPREAD[a.daysPerWeek]);
function plannerConfig(a, w, extra = {}) {
  const tier = ageTier(a.age), primary = PRIORITIES.find(p => p.id === a.priorities[0]).goal;
  const swiftKnown = a.injuries.filter(x => ["Shoulder", "Knee", "Low back"].includes(x));
  return { goal: primary, experience: experienceFor(a.trainingYears), equipment: a.equipment, injuries: [...swiftKnown, ...a.injuries.filter(x => !swiftKnown.includes(x))],
    sessionLength: a.sessionLength, includeDeload: true, mesocycleWeeks: 6,
    jointSafe: tier.jointSafe || w.longevity >= 0.3 || primary === "Longevity",
    preferLongevity: tier.preferLongevity || w.longevity >= 0.15, extraFlags: EXTRA_FLAGS, ...extra };
}
function powerBlock(ctx) {
  if (ctx.injuries.includes("Knee") || ctx.injuries.includes("Hip")) return SP.item({ kind: "power", name: "Medicine Ball Chest Pass", sets: 3, reps: "5", minutes: 4, muscles: {} });
  if (ctx.gear.includes("kettlebell") && !ctx.injuries.includes("Low back")) return SP.item({ kind: "power", name: "Kettlebell Swings (explosive)", sets: 3, reps: "8", minutes: 4, muscles: {} });
  return SP.item({ kind: "power", name: ctx.beginner ? "Low Box Jumps" : "Box Jumps", sets: 3, reps: "3", minutes: 4, muscles: {} });
}
const durationOf = it => (it.kind === "power" ? it.minutes : SP.duration(it));
export const minutesOf = s => s.items.reduce((a, it) => a + durationOf(it), 0);

/**
 * Builds a custom program from onboarding answers.
 * Returns { answers, weights, primaryGoal, experience, tier, targets, days:[{label, kind, items}], meso, audit }.
 */
export function generateProgram(answers) {
  const a = normalizeAnswers(answers), w = priorityWeights(a.priorities), tier = ageTier(a.age), sx = sexFactors(a.sex);
  const cfg = plannerConfig(a, w);
  const ctx = SP.makeCtx(cfg);
  const { slots: all } = SP.slots({ scheduleMode: "weekly", daysPerWeek: a.daysPerWeek, weekdays: trainingDays(a) });
  const week = all.filter(s => s.cycle === 0);
  // Candidates from the Swift goal templates of the top three priorities; the one that best fits the priority mix wins.
  const target = mixTargets(w);
  let best = null, bestFit = Infinity;
  for (const id of a.priorities.slice(0, 3)) {
    const goal = PRIORITIES.find(p => p.id === id).goal;
    const c = SP.makeCtx({ ...cfg, goal });
    for (const cand of SP.candidates(c, week, 7)) {
      const fit = candidateFit(cand, target) + 0.1 * a.priorities.indexOf(id);
      if (fit < bestFit - 1e-9) { bestFit = fit; best = cand; }
    }
  }
  // Undulating intensities by priority weight on the strength sessions.
  const strengthIdx = best.map((s, i) => (s.kind === "strength" || s.kind === "mixed" ? i : -1)).filter(i => i >= 0);
  const mix = intensityMix(w, strengthIdx.length, a.priorities);
  strengthIdx.forEach((i, k) => { best[i] = { ...best[i], intensity: mix[k] || best[i].intensity }; });
  const specs = SP.assignVariants(placeWeek(best, week));
  // Priority blocks bolted onto lifting days; their minutes come off the lifts.
  const mobMin = w.mobility >= 0.12 ? Math.round(clamp(w.mobility * 25, 5, 12)) : 0;
  const condMin = w.conditioning + w.fatloss >= 0.25 ? Math.round(clamp((w.conditioning + w.fatloss) * 20, 6, 15)) : 0;
  const power = w.sport >= 0.12;
  let prevNames = new Set();
  const days = specs.map((spec, i) => {
    const lifting = spec.kind === "strength" || spec.kind === "mixed";
    // Add-on blocks never take more than 30% of a lifting session.
    const room = Math.floor(a.sessionLength * 0.3);
    let mob = lifting ? mobMin : 0, cond = lifting && spec.kind === "strength" ? condMin : 0, pow = lifting && power && room >= 8;
    while (mob + cond + (pow ? 4 : 0) > room && (mob > 5 || cond > 6)) { if (cond > 6 && cond >= mob) cond--; else mob--; }
    if (mob + cond + (pow ? 4 : 0) > room) { if (w.mobility >= w.conditioning + w.fatloss) cond = 0; else mob = 0; }
    if (mob + cond + (pow ? 4 : 0) > room) mob = cond = 0;
    const extra = mob + cond + (pow ? 4 : 0);
    const c = SP.makeCtx({ ...cfg, sessionLength: Math.max(20, a.sessionLength - extra) });
    const s = SP.build(spec, c, prevNames);
    let items = s.items;
    if (lifting) {
      const used = new Set(items.map(it => it.name));
      if (pow) { const at = items.findIndex(it => it.kind === "lift"); items.splice(at < 0 ? items.length : at, 0, powerBlock(c)); }
      if (cond) items.push(w.conditioning >= w.fatloss ? SP.zone2(cond, c)
        : SP.item({ kind: "intervals", name: "Conditioning Finisher: 30 s hard / 30 s easy (bike, rower or brisk incline walk)", sets: cond, reps: `${cond}x30s`, minutes: cond, aerobic: cond * 1.5 }));
      if (mob) items = items.concat(SP.drills(mob, tier.balance || w.longevity >= 0.2, false, spec.variant * 3 + 1, c, used));
    }
    if (sx.isoRepBonus) for (const it of items) if (it.kind === "lift" && !SP.isCompound(it.pattern)) it.reps = bumpReps(it.reps, sx.isoRepBonus);
    prevNames = new Set(items.filter(it => it.kind === "lift").map(it => it.name));
    return { id: newId(), label: s.label, weekday: week[i]?.label.split(" · ")[0], day: week[i]?.day, kind: spec.kind, intensity: spec.intensity, fatigue: SP.specFatigue(spec), items };
  });
  addNeutralWristPush(days, a);
  const targets = timeScaled(volumeTargets(a, w), days, a.sessionLength);
  const program = { version: 1, source: "generated", answers: a, weights: w, primaryGoal: cfg.goal, experience: cfg.experience, tier: tier.id, targets, days, config: cfg };
  fitVolume(program);
  program.meso = buildMesocycle(a, w);
  program.audit = auditProgram(program);
  return program;
}
/** Floors scale down when the week has less lifting time than a 3 x 60 min week (time is a hard limit; the cap never moves). */
export function timeScaled(targets, days, len) {
  const liftDays = days.filter(d => d.kind === "strength").length + 0.5 * days.filter(d => d.kind === "mixed").length;
  const factor = Math.min(1, liftDays * Math.max(10, len - 15) / (3 * 45));
  if (factor >= 1) return targets;
  return Object.fromEntries(Object.entries(targets).map(([g, t]) => [g, { ...t, lo: r1(t.lo * factor), timeLimited: true }]));
}
/** Web-only guard (no Swift equivalent): a wrist injury with bodyweight-only gear leaves the planner no horizontal push
 *  (every push-up is wrist-flagged), so chest and triceps got zero sets and push:pull went 0:N. Add neutral-wrist push-ups
 *  (fists or handles keep the wrist straight) to the lifting days that have no push. */
export const NEUTRAL_WRIST_PUSH = "Neutral-Wrist Push-ups (on fists or push-up handles)";
function addNeutralWristPush(days, a) {
  if (!a.injuries.includes("Wrist")) return;
  const lifting = days.filter(d => d.kind === "strength" || d.kind === "mixed");
  if (!lifting.length || lifting.some(d => d.items.some(it => it.kind === "lift" && PUSH.has(it.pattern)))) return;
  for (const d of lifting) {
    const at = d.items.map(it => it.kind === "lift").lastIndexOf(true);
    d.items.splice(at + 1, 0, SP.item({ kind: "lift", name: NEUTRAL_WRIST_PUSH, sets: 3, reps: "6-15", pattern: "hPush", muscles: { Chest: 1, Triceps: 0.5, Shoulders: 0.5 }, perSet: 2.75, gear: ["bodyweight"] }));
  }
}
function bumpReps(r, n) {
  const m = /^(\d+)-(\d+)$/.exec(r);
  return m ? `${m[1]}-${Number(m[2]) + n}` : r;
}

// ---------- Volume fitter (MRV is a hard cap) ----------
export function weeklySets(program) {
  const out = Object.fromEntries(SP.MUSCLE_GROUPS.map(g => [g, 0]));
  for (const d of program.days) for (const it of d.items) if (it.kind === "lift") for (const [g, k] of Object.entries(it.muscles || {})) out[g] = (out[g] || 0) + it.sets * k;
  return out;
}
export function fitVolume(program) {
  const t = program.targets, ctx = SP.makeCtx(program.config), len = program.answers.sessionLength;
  const lifts = () => program.days.flatMap((d, di) => d.items.map((it, ii) => ({ it, di, ii })).filter(x => x.it.kind === "lift"));
  // 1. Cut every group to its cap: take sets off the item that loads it most, accessories first.
  for (let guard = 0; guard < 400; guard++) {
    const v = weeklySets(program);
    const over = SP.MUSCLE_GROUPS.find(g => v[g] > t[g].mrv + 1e-9 || v[g] > t[g].hi + 0.75);
    if (!over) break;
    const c = lifts().filter(x => (x.it.muscles[over] || 0) > 0).sort((a, b) => (a.it.essential - b.it.essential) || (b.it.muscles[over] - a.it.muscles[over]) || (b.it.sets - a.it.sets));
    if (!c.length) break;
    const x = c[0];
    x.it.sets--;
    if (x.it.sets <= 0) program.days[x.di].items.splice(x.ii, 1);
  }
  // 1b. Push:pull balance (>= 0.67): add sets to the short side, else take them off the long side.
  for (let guard = 0; guard < 40; guard++) {
    let push = 0, pull = 0;
    for (const x of lifts()) { if (PUSH.has(x.it.pattern)) push += x.it.sets; if (PULL.has(x.it.pattern)) pull += x.it.sets; }
    if (!push || !pull || Math.min(push, pull) / Math.max(push, pull) >= 0.67) break;
    const short = push < pull ? PUSH : PULL, long = push < pull ? PULL : PUSH;
    const grow = lifts().filter(x => short.has(x.it.pattern) && x.it.sets < ctx.maxSets && minutesOf(program.days[x.di]) + x.it.perSet <= len + 6
      && Object.entries(x.it.muscles).every(([g, k]) => weeklySets(program)[g] + k <= t[g].mrv)).sort((a, b) => a.it.sets - b.it.sets)[0];
    if (grow) { grow.it.sets++; continue; }
    const cut = lifts().filter(x => long.has(x.it.pattern) && x.it.sets > 1).sort((a, b) => b.it.sets - a.it.sets)[0];
    if (!cut) break;
    cut.it.sets--;
  }
  // 2. Fill groups under their floor while the session has time and no group goes over its cap.
  const fits = (it, delta) => { const v = weeklySets(program); return Object.entries(it.muscles).every(([g, k]) => v[g] + k * delta <= Math.min(t[g].mrv, t[g].hi + 0.75) + 1e-9); };
  const failed = new Set();
  for (let guard = 0; guard < 300; guard++) {
    const v = weeklySets(program);
    const under = SP.MUSCLE_GROUPS.filter(g => !failed.has(g) && v[g] < t[g].lo - 0.01).sort((a, b) => (v[a] - t[a].lo) - (v[b] - t[b].lo))[0];
    if (!under) break;
    let done = false;
    const cands = lifts().filter(x => (x.it.muscles[under] || 0) >= 0.5).sort((a, b) => b.it.muscles[under] - a.it.muscles[under] || a.it.sets - b.it.sets);
    for (const x of cands) {
      const cap = ctx.maxSets;
      if (x.it.sets < cap && minutesOf(program.days[x.di]) + x.it.perSet <= len + 6 && fits(x.it, 1)) { x.it.sets++; done = true; break; }
    }
    if (!done) {
      // Add an accessory for that group to the lifting day with the most time left.
      const dayIdx = program.days.map((d, i) => i).filter(i => ["strength", "mixed"].includes(program.days[i].kind)).sort((a, b) => minutesOf(program.days[a]) - minutesOf(program.days[b]))[0];
      if (dayIdx == null) { failed.add(under); continue; }
      const d = program.days[dayIdx], used = new Set(d.items.map(it => it.name));
      let m = null;
      for (const p of SP.isoPattern(under)) { m = SP.pick(p, 0, ctx, d.intensity || "general", used); if (m) break; }
      if (!m) { failed.add(under); continue; }
      const it = SP.makeItem(m, 2, d.intensity || "general", ctx);
      if (minutesOf(d) + SP.duration(it) > len + 8 || !fits({ muscles: it.muscles }, 2)) { failed.add(under); continue; }
      const before = d.items.findIndex(x => x.kind !== "lift" && x.kind !== "warmup" && x.kind !== "power" && d.items.indexOf(x) > d.items.findIndex(y => y.kind === "lift"));
      d.items.splice(before < 0 ? d.items.length : before, 0, it);
    }
  }
  return program;
}

// ---------- Mesocycle ----------
const LOADING_BASE = { muscle: 5, strength: 4, longevity: 5, mobility: 4, fatloss: 4, conditioning: 4, sport: 4 };
const TEMPLATE_GOAL = { muscle: "Muscle", strength: "Strength", longevity: "Longevity", mobility: "Longevity", fatloss: "Fat loss", conditioning: "Athletic", sport: "Athletic" };
const PHASE_RECIPES = {
  Muscle: [["Accumulation", 2, "10-15", "Higher volume, moderate weight, controlled tempo.", "💎"], ["Hypertrophy", 2, "8-12", "Add load each week while keeping reps clean.", "📈"], ["Intensification", 1, "6-8", "Heavier sets to lift the ceiling for the next cycle.", "⚔️"]],
  Strength: [["Base", 1, "6-8", "Build work capacity on the main lifts.", "🧱"], ["Strength", 2, "3-5", "Heavy compound lifts, long rests.", "⚔️"], ["Peak", 1, "1-3", "Low volume, top singles and doubles.", "🏔️"]],
  "Fat loss": [["Circuit", 1, "12-15", "Short rests, full-body circuits.", "🔥"], ["Strength Retention", 1, "6-8", "Keep the heavy lifts while in a calorie deficit.", "🛡️"], ["Conditioning", 1, "15+", "Higher reps and extra conditioning work.", "🏃"]],
  Athletic: [["General Prep", 1, "8-12", "Movement quality and base strength.", "🧱"], ["Strength", 1, "3-5", "Heavy compound lifts.", "⚔️"], ["Power", 1, "3-5", "Fast, explosive reps and jumps.", "⚡"]],
  Longevity: [["Foundation", 1, "10-15", "Joint-friendly volume and mobility.", "🌱"], ["Strength", 1, "6-10", "Moderate-heavy lifts for bone and muscle health.", "💪"], ["Capacity", 1, "12-20", "Endurance, balance and zone 2 work.", "🫀"]],
};
/** MesoPhase.template(goal:weeks:) share split (same arithmetic as ProgramsMeso.swift). */
export function phaseSplit(goal, weeks) {
  const recipe = PHASE_RECIPES[goal], total = Math.max(recipe.length, weeks), shareSum = recipe.reduce((s, r) => s + r[1], 0);
  const split = recipe.map(r => Math.max(1, Math.floor(total * r[1] / shareSum)));
  const sum = () => split.reduce((x, y) => x + y, 0);
  let i = 0;
  while (sum() < total) { split[i % split.length]++; i++; }
  while (sum() > total) { let j = -1; split.forEach((v, k) => { if (v > 1) j = k; }); if (j < 0) break; split[j]--; }
  return recipe.map((r, k) => ({ name: r[0], weeks: split[k], repRange: r[2], focus: r[3], emoji: r[4] }));
}
/** One mesocycle: loading weeks with a volume ramp and falling RIR, then a deload. */
export function buildMesocycle(answers, w = priorityWeights(answers.priorities)) {
  const a = normalizeAnswers(answers), tier = ageTier(a.age), exp = experienceFor(a.trainingYears);
  let loading = Math.round(PRIORITY_IDS.reduce((s, id) => s + w[id] * LOADING_BASE[id], 0));
  if (exp === "Beginner") loading += 1;
  loading = clamp(loading, 3, tier.maxLoadingWeeks);
  const growth = w.muscle + 0.5 * w.strength + 0.3 * w.sport;
  const rampEnd = 1 + (tier.id === "55+" ? 0.5 : 1) * 0.3 * growth;
  const startRir = 3;
  const endRir = Math.max(tier.minRir, Math.round(3 - 2.2 * (w.muscle + w.strength + 0.5 * w.sport) - (exp === "Beginner" ? 0 : 0.3)), 1);
  const weeks = [];
  for (let i = 0; i < loading; i++) {
    const t = loading === 1 ? 1 : i / (loading - 1);
    weeks.push({ week: i + 1, volumeFactor: r1(0.85 + (rampEnd - 0.85) * t), rir: Math.round(startRir + (endRir - startRir) * t), deload: false });
  }
  weeks.push({ week: loading + 1, volumeFactor: 0.5, rir: 4, deload: true });
  const tg = TEMPLATE_GOAL[a.priorities[0]];
  const phases = phaseSplit(tg, loading).map(p => ({ id: newId(), ...p }));
  phases.push({ id: newId(), name: "Deload", weeks: 1, repRange: "same reps, half the sets", focus: "Half the sets, 4 reps in reserve: let fatigue clear before the next cycle.", emoji: "🌙" });
  return { loadingWeeks: loading, deloadWeeks: 1, totalWeeks: loading + 1, deloadEvery: loading + 1, startRir, endRir, rampEnd: r1(rampEnd), weeks, phases, templateGoal: tg };
}
/** A day as prescribed in mesocycle week `week` (1-based): sets scaled by the volume factor, RIR target attached. */
export function dayForWeek(program, dayIndex, week) {
  const wk = program.meso.weeks[(week - 1) % program.meso.weeks.length], d = program.days[dayIndex];
  const v = weeklySets(program), t = program.targets;
  const items = d.items.map(it => {
    if (it.kind !== "lift") return { ...it };
    let sets = Math.max(1, Math.round(it.sets * wk.volumeFactor));
    // Ramp never pushes a group past its cap.
    while (sets > it.sets && Object.entries(it.muscles).some(([g, k]) => v[g] + (sets - it.sets) * k > t[g].mrv)) sets--;
    return { ...it, sets, rir: wk.rir };
  });
  return { ...d, items, week: wk };
}
/** Next-session targets via SmartCoach.prescribe with the mesocycle week as the coach context. */
export function nextTargets(program, exercise, history, { week = 1, unit = "lb", now } = {}) {
  const ctx = coachContext({ experience: program.experience, goal: program.primaryGoal, unit, weekInCycle: week - 1, cycleWeeks: program.meso.loadingWeeks, deloadEnabled: true });
  return prescribe(exercise, history, ctx, now ? { now } : {});
}

// ---------- Audit (adapted from the v7 science audit on main@682a997) ----------
const PUSH = new Set(["hPush", "vPush"]), PULL = new Set(["hPull", "vPull"]);
export function auditProgram(program) {
  const t = program.targets, v = weeklySets(program), w = program.weights || priorityWeights(program.answers.priorities), deficiencies = [];
  const scores = {};
  const groups = SP.MUSCLE_GROUPS.filter(g => t[g].lo > 0);
  scores.volume = avg(groups.map(g => {
    if (v[g] > t[g].mrv + 1e-9) { deficiencies.push(`${g}: ${r1(v[g])} weekly sets is over the recoverable maximum (${t[g].mrv}).`); return 0; }
    if (v[g] < t[g].lo - 0.01) { deficiencies.push(`${g}: ${r1(v[g])} weekly sets is under the target floor (${t[g].lo}).`); return clamp(v[g] / t[g].lo, 0, 1); }
    return 1;
  }));
  const liftDays = program.days.filter(d => d.items.some(it => it.kind === "lift"));
  const need = Math.min(2, liftDays.length);
  scores.frequency = avg(SP.MAJOR_GROUPS.filter(g => t[g].lo > 0).map(g => {
    const f = liftDays.filter(d => d.items.some(it => it.kind === "lift" && (it.muscles[g] || 0) >= 0.5)).length;
    if (f < need) deficiencies.push(`${g} trained ${f}× a week; ${need}× gets more from each set.`);
    return need ? Math.min(1, f / need) : 1;
  }));
  let push = 0, pull = 0;
  for (const d of program.days) for (const it of d.items) if (it.kind === "lift") { if (PUSH.has(it.pattern)) push += it.sets; if (PULL.has(it.pattern)) pull += it.sets; }
  const ratio = (x, y) => (x && y ? Math.min(x, y) / Math.max(x, y) : x || y ? 0 : 1);
  const pp = ratio(push, pull), qp = ratio(v.Quads, v.Hamstrings + v.Glutes * 0.5);
  if (pp < 0.67) deficiencies.push(`Push:pull sets ${push}:${pull} is unbalanced.`);
  if (qp < 0.5) deficiencies.push(`Quads:posterior chain ${r1(v.Quads)}:${r1(v.Hamstrings + v.Glutes * 0.5)} is unbalanced.`);
  scores.balance = (Math.min(1, pp / 0.67) + Math.min(1, qp / 0.5)) / 2;
  const inj = program.answers.injuries || [], lifts = program.days.flatMap(d => d.items.filter(it => it.kind === "lift"));
  const unsafe = lifts.filter(it => injuryFlags(it.name).some(f => inj.includes(f)));
  unsafe.forEach(it => deficiencies.push(`${it.name} loads an injured area.`));
  scores.safety = lifts.length ? 1 - unsafe.length / lifts.length : 1;
  let clash = 0;
  program.days.forEach((d, i) => {
    const n = program.days[(i + 1) % program.days.length];
    if (program.days.length < 2 || !d.fatigue || !n.fatigue || !SP.overlap(d.fatigue, n.fatigue)) return;
    const gap = d.day != null && n.day != null ? (n.day - d.day + 7) % 7 : 1;
    if (gap === 1) clash++;
  });
  if (clash) deficiencies.push(`${clash} back-to-back day${clash === 1 ? "" : "s"} load the same region hard.`);
  scores.recovery = Math.max(0, 1 - clash / Math.max(1, program.days.length)) * (program.meso?.deloadWeeks ? 1 : 0.7);
  const mobility = program.days.reduce((s, d) => s + d.items.filter(it => ["mobility", "balance", "stability"].includes(it.kind)).reduce((x, it) => x + it.minutes, 0), 0);
  const aerobic = program.days.reduce((s, d) => s + d.items.reduce((x, it) => x + (it.aerobic || 0), 0), 0);
  const hasPower = program.days.some(d => d.items.some(it => it.kind === "power"));
  const has = id => ({
    muscle: Math.min(1, (v.Chest + v.Back + v.Quads) / Math.max(1, t.Chest.lo + t.Back.lo + t.Quads.lo)),
    strength: lifts.some(it => /^[3-6](-[4-8])?$/.test(it.reps)) ? 1 : 0.6,
    longevity: Math.min(1, (mobility >= 10 ? 0.4 : mobility / 25) + (aerobic >= 45 ? 0.3 : aerobic / 150) + 0.3),
    mobility: Math.min(1, mobility / 20),
    fatloss: Math.min(1, aerobic / 40 * 0.5 + (lifts.length ? 0.5 : 0)),
    conditioning: Math.min(1, aerobic / 60),
    sport: hasPower ? 1 : 0.5,
  })[id];
  const top = program.answers.priorities.slice(0, 3);
  const tw = top.reduce((s, id) => s + w[id], 0);
  scores.priorityFit = top.reduce((s, id) => s + w[id] * has(id), 0) / tw;
  top.forEach(id => { if (has(id) < 0.75) deficiencies.push(`"${PRIORITIES.find(p => p.id === id).label}" is ranked high but the week covers it lightly.`); });
  const W8 = { volume: 0.3, frequency: 0.15, balance: 0.15, safety: 0.15, recovery: 0.1, priorityFit: 0.15 };
  const score = Math.round(100 * Object.entries(W8).reduce((s, [k, x]) => s + x * scores[k], 0));
  return { score, scores: Object.fromEntries(Object.entries(scores).map(([k, x]) => [k, Math.round(x * 100)])), deficiencies };
}
const avg = xs => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 1);
/** Injury flags for any lift name: Swift catalog tags + EXTRA_FLAGS + keyword rules for catalog-program names. */
export function injuryFlags(name) {
  const m = SP.CATALOG.find(x => x.name === name);
  const out = new Set([...(m?.flags || []), ...(EXTRA_FLAGS[name] || [])]);
  if (!m) for (const [rx, areas] of KEYWORD_FLAGS) if (rx.test(name)) areas.forEach(a => out.add(a));
  return [...out];
}
const KEYWORD_FLAGS = [
  [/overhead press|military|push press|behind.the.neck|snatch|jerk/i, ["Shoulder", "Neck"]], [/bench press(?!.*dumbbell)|dips?\b/i, ["Shoulder"]],
  [/deadlift|good morning|barbell row|bent.over|clean/i, ["Low back"]], [/back squat|^squats?$|front squat/i, ["Knee", "Low back"]],
  [/lunge|jump|pistol|leg extension|split squat/i, ["Knee"]], [/skull|close.grip|tricep extension/i, ["Elbow"]],
  [/^(?!neutral-wrist).*(push.?up|handstand|burpee|plank)/i, ["Wrist"]], [/shrug/i, ["Neck"]], [/hip thrust|sumo/i, ["Hip"]],
];

// ---------- Catalog programs → planner sessions ----------
const NAME_RULES = [
  [/curl(?!.*leg)/i, "biceps", { Biceps: 1 }], [/leg curl|nordic/i, "hamIso", { Hamstrings: 1 }], [/tricep|skull|pushdown|close.grip|diamond|dip/i, "triceps", { Triceps: 1, Chest: 0.5 }],
  [/lateral raise|upright row/i, "lateral", { Shoulders: 1 }], [/face pull|rear delt|reverse fly/i, "rearDelt", { Shoulders: 0.5, Back: 0.5 }],
  [/fly|flye|pec deck|crossover/i, "chestIso", { Chest: 1 }], [/overhead|shoulder press|military|push press|pike|handstand|arnold/i, "vPush", { Shoulders: 1, Triceps: 0.5 }],
  [/bench|chest press|push.?up|press$|floor press/i, "hPush", { Chest: 1, Triceps: 0.5, Shoulders: 0.5 }],
  [/pull.?up|chin.?up|pulldown|muscle.up/i, "vPull", { Back: 1, Biceps: 0.5 }], [/row|shrug/i, "hPull", { Back: 1, Biceps: 0.5 }],
  [/romanian|rdl|deadlift|good morning|swing|clean|snatch|hyperextension|back extension/i, "hinge", { Hamstrings: 1, Glutes: 1, Back: 0.5 }],
  [/hip thrust|glute|bridge/i, "glute", { Glutes: 1, Hamstrings: 0.5 }], [/lunge|split squat|step.up/i, "lunge", { Quads: 1, Glutes: 1 }],
  [/leg extension|wall sit/i, "quadIso", { Quads: 1 }], [/squat|leg press|thruster/i, "squat", { Quads: 1, Glutes: 0.5 }],
  [/calf/i, "calf", { Calves: 1 }], [/plank|crunch|ab |abs|core|leg raise|russian|pallof|dead bug|bird dog|sit.?up|hollow|rollout/i, "core", { Core: 1 }],
  [/carry|farmer/i, "carry", { Core: 0.5, Back: 0.5 }],
];
export function classifyLift(name) {
  const m = SP.CATALOG.find(x => x.name.toLowerCase() === name.toLowerCase());
  if (m) return { pattern: m.pattern, muscles: { ...m.muscles }, gear: [...m.gear] };
  for (const [rx, pattern, muscles] of NAME_RULES) if (rx.test(name)) return { pattern, muscles: { ...muscles }, gear: [] };
  return null;
}
const goalToPriority = { "Muscle Building": "muscle", "Strength & Size": "muscle", Strength: "strength", Power: "strength", "Fat Loss": "fatloss", Athleticism: "sport", "General Fitness": "longevity", Longevity: "longevity" };
export function catalogSessions(program) {
  return program.days.map(d => {
    const items = d.plan.map(p => {
      const cls = classifyLift(p.name);
      const reps = p.repMin != null ? (p.repMax != null && p.repMax !== p.repMin ? `${p.repMin}-${p.repMax}` : `${p.repMin}`) : p.seconds ? `${p.seconds}s` : "10";
      if (!cls || p.seconds >= 300) return SP.item({ kind: p.seconds >= 300 ? "cardio" : "other", name: p.name, sets: p.sets || 1, reps, minutes: p.seconds ? Math.round(p.seconds / 60) || 3 : 4, aerobic: p.seconds >= 300 ? p.seconds / 60 : 0 });
      const compound = SP.isCompound(cls.pattern);
      return SP.item({ kind: "lift", name: p.name, sets: p.sets || 3, reps, pattern: cls.pattern, muscles: cls.muscles, perSet: compound ? 2.75 : 2, gear: cls.gear });
    });
    return { id: newId(), label: d.workoutType, kind: "strength", items, source: program.name, fatigue: fatigueFromItems(items) };
  });
}
function fatigueFromItems(items) {
  const f = [0, 0, 0];
  for (const it of items) if (it.kind === "lift") { const r = SP.region(it.pattern); if (r === 0 || r === 1) f[0] = Math.min(3, f[0] + 1); if (r === 2) { f[1] = Math.min(3, f[1] + 1.5); } f[2] = Math.min(3, f[2] + (SP.isCompound(it.pattern) ? 0.5 : 0.2)); }
  return f.map(x => Math.round(x));
}

// ---------- Combiner ----------
/**
 * Merges several sources into ONE program with a single mesocycle.
 * sources: [{ type: "catalog", name }, { type: "generated" }] in the user's order of preference.
 */
export function combinePrograms(sources, answers) {
  const a = normalizeAnswers(answers);
  const n = a.daysPerWeek;
  const pools = sources.map(s => {
    if (s.type === "generated") return { name: "My priorities", sessions: generateProgram(a).days.filter(d => d.items.some(it => it.kind === "lift" || it.kind === "cardio" || it.kind === "mobility")), priority: a.priorities[0] };
    const p = PROGRAM_CATALOG.find(x => x.name === s.name);
    if (!p) throw Error(`Unknown program: ${s.name}`);
    return { name: p.name, sessions: catalogSessions(p), priority: goalToPriority[p.goal] || "muscle" };
  }).filter(p => p.sessions.length);
  if (!pools.length) throw Error("Pick at least one program.");
  // Blend priorities: the user's ranking plus each chosen program's goal pulled toward the front.
  const sourceIds = [...new Set(pools.map(p => p.priority))];
  const mergedOrder = [...new Set([a.priorities[0], ...sourceIds, ...a.priorities])];
  const w = priorityWeights(mergedOrder);
  const merged = { ...a, priorities: mergedOrder };
  // Round-robin days from each source in the user's order; extra sources' sessions fold into existing days.
  const picked = [], cursor = pools.map(() => 0);
  for (let k = 0; picked.length < n && k < n * pools.length * 4; k++) {
    const pi = k % pools.length, pool = pools[pi];
    const s = pool.sessions[cursor[pi]++ % pool.sessions.length];
    picked.push(clone({ ...s, id: newId(), label: pools.length > 1 ? `${s.label} (${pool.name})` : s.label }));
  }
  if (pools.length > n) pools.slice(n).forEach((pool, j) => {
    const target = picked[j % picked.length];
    for (const it of pool.sessions[0].items.filter(x => x.kind === "lift")) if (!target.items.some(y => y.name === it.name)) target.items.push(clone(it));
    target.label += ` + ${pool.name}`;
  });
  const cfg = plannerConfig(merged, w);
  const ctx = SP.makeCtx(cfg);
  // Injuries and equipment: swap flagged lifts for the planner's best safe pick of the same pattern.
  for (const d of picked) {
    const used = new Set(d.items.map(it => it.name));
    d.items = d.items.flatMap(it => {
      if (it.kind !== "lift") return [it];
      const blocked = injuryFlags(it.name).some(f => a.injuries.includes(f));
      const known = SP.CATALOG.find(x => x.name === it.name);
      const noGear = known && !known.gear.some(g => ctx.gear.includes(g));
      if (!blocked && !noGear) return [it];
      const m = SP.pick(it.pattern, 0, ctx, "general", used);
      if (!m) return [];
      used.add(m.name);
      return [{ ...SP.makeItem(m, it.sets, "general", ctx), reps: it.reps, swappedFrom: it.name }];
    });
    d.fatigue = fatigueFromItems(d.items);
    // Session length: drop the lowest-value accessories first.
    while (minutesOf(d) > a.sessionLength + 5) {
      const idx = d.items.map((it, i) => [it, i]).filter(([it]) => it.kind === "lift" && !SP.isCompound(it.pattern)).map(([, i]) => i).pop();
      if (idx == null) { const li = d.items.map((it, i) => [it, i]).filter(([it]) => it.kind === "lift" && it.sets > 2).map(([, i]) => i).pop(); if (li == null) break; d.items[li].sets--; } else d.items.splice(idx, 1);
    }
  }
  const { slots: all } = SP.slots({ scheduleMode: "weekly", daysPerWeek: n, weekdays: trainingDays(a) });
  const week = all.filter(s => s.cycle === 0);
  picked.forEach((d, i) => { d.weekday = week[i]?.label.split(" · ")[0]; d.day = week[i]?.day; });
  const program = { version: 1, source: "combined", sources: pools.map(p => p.name), answers: merged, weights: w, primaryGoal: cfg.goal, experience: cfg.experience, tier: ageTier(a.age).id,
    targets: volumeTargets(merged, w), days: picked, config: cfg };
  fitVolume(program);
  program.meso = buildMesocycle(merged, w);
  program.audit = auditProgram(program);
  return program;
}
const clone = o => JSON.parse(JSON.stringify(o));

// ---------- Editing (every edit keeps each muscle at or under its cap) ----------
export function editProgram(program, op) {
  const p = clone(program), d = p.days[op.day];
  let warning = null;
  switch (op.type) {
    case "setSets": {
      const it = d.items[op.index];
      let sets = clamp(Math.round(op.sets), 1, 10);
      const v = weeklySets(p);
      while (sets > it.sets && Object.entries(it.muscles || {}).some(([g, k]) => v[g] + (sets - it.sets) * k > p.targets[g].mrv + 1e-9)) sets--;
      if (sets < op.sets) warning = `Capped at ${sets} sets: more would take a muscle past what it can recover from in a week.`;
      it.sets = sets;
      break;
    }
    case "setReps": d.items[op.index].reps = String(op.reps); break;
    case "remove": d.items.splice(op.index, 1); break;
    case "add": {
      const cls = classifyLift(op.name) || { pattern: null, muscles: {}, gear: [] };
      const it = SP.item({ kind: "lift", name: op.name, sets: 0, reps: op.reps || "8-12", pattern: cls.pattern, muscles: cls.muscles, perSet: SP.isCompound(cls.pattern) ? 2.75 : 2, gear: cls.gear });
      if (injuryFlags(op.name).some(f => p.answers.injuries.includes(f))) warning = `${op.name} loads an area you marked as injured.`;
      d.items.push(it);
      const r = editProgram(p, { type: "setSets", day: op.day, index: d.items.length - 1, sets: op.sets || 3 });
      if (r.program.days[op.day].items.at(-1).sets < 1 || r.warning) warning = r.warning || warning;
      return { program: { ...r.program, audit: auditProgram(r.program) }, warning };
    }
    case "moveDay": { const [x] = p.days.splice(op.day, 1); p.days.splice(clamp(op.to, 0, p.days.length), 0, x); break; }
    case "rename": d.label = String(op.label).slice(0, 60); break;
    case "removeDay": p.days.splice(op.day, 1); break;
    default: throw Error(`Unknown edit: ${op.type}`);
  }
  p.audit = auditProgram(p);
  return { program: p, warning };
}

// ---------- Schedule for the app ----------
export function toSchedule(program) {
  const weeks = program.days.length;
  return program.days.map((d, i) => {
    const exercises = d.items.map(it => (it.kind === "power" ? `${it.name} ${it.sets}x${it.reps}` : it.kind === "other" ? `${it.name} ${it.sets}x${it.reps}` : SP.itemText(it)));
    return { id: newId(), dayOfWeek: d.weekday || `Day ${i + 1}`, workoutType: d.label, exercises, estimatedDuration: Math.round(minutesOf(d)) || program.answers.sessionLength,
      completed: false, plan: exercises.map(e => planFor(e, "3x8-12")), rir: program.meso.weeks[0].rir, rotation: weeks };
  });
}
export function mesoPhasesFor(program) { return program.meso.phases.map(p => ({ ...p })); }
export { parseTarget };
