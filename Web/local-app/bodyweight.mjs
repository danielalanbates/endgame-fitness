// bodyweight.mjs — estimated user bodyweight memory and exercise-specific bodyweight warm-up algorithms.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Pure logic, no DOM. Remembers the player's estimated bodyweight without overwriting an unset profile field,
// calculates effective bodyweight load per exercise, enforces safe RIR floors on high-demand bodyweight
// movements (chin-ups, pull-ups, dips, muscle-ups, handstand push-ups, pistol squats, nordic curls), and
// builds staged exercise-specific warm-up ramps scaled by bodyweight, age, intensity, gear, pain history,
// and what worked in past sessions.

import { fmtWeight } from "./tools.mjs";

const KG_TO_LB = 2.20462;
const DAY_MS = 864e5;
const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const round1 = n => Math.round(n * 10) / 10;
const round5 = n => Math.max(5, Math.round(n / 5) * 5);
const validLb = v => { const n = Number(v); return Number.isFinite(n) && n >= 50 && n <= 1500 ? round1(n) : 0; };

/** Validated key for per-exercise warm-up memory. */
export const bwMoveKey = nameOrEx => norm(typeof nameOrEx === "string" ? nameOrEx : nameOrEx?.baseName || nameOrEx?.name || "");

/**
 * Exercise-specific biomechanical load share of total bodyweight and warm-up requirements.
 * Ordered most-specific first so "Weighted Chin-ups", "Incline Push-ups", and "Ring Dips" resolve accurately.
 */
const BW_MOVE_RULES = [
  { re: /\bmuscle.?ups?\b/i, category: "muscleUp", fraction: 1.0, highRisk: true, requiresRamp: true, joints: ["Shoulder", "Elbow", "Wrist"], label: "Muscle-up" },
  { re: /\b(handstand\s*push.?ups?|hspu)\b/i, category: "hspu", fraction: 0.95, highRisk: true, requiresRamp: true, joints: ["Shoulder", "Elbow", "Wrist", "Neck"], label: "Handstand push-up" },
  { re: /\bnordic\b/i, category: "nordic", fraction: 0.80, highRisk: true, requiresRamp: true, joints: ["Knee", "Hamstring"], label: "Nordic curl" },
  { re: /\bchin.?ups?\b/i, category: "chinup", fraction: 0.95, highRisk: true, requiresRamp: true, joints: ["Shoulder", "Elbow", "Biceps"], label: "Chin-up" },
  { re: /\b(?!australian\b)(?:band.?assisted\s+|weighted\s+|chest.?to.?bar\s+|strict\s+|assisted\s+)?pull.?ups?\b/i, category: "pullup", fraction: 0.95, highRisk: true, requiresRamp: true, joints: ["Shoulder", "Elbow"], label: "Pull-up" },
  { re: /\bring\s*dips?\b/i, category: "ringDip", fraction: 0.95, highRisk: true, requiresRamp: true, joints: ["Shoulder", "Elbow", "Chest"], label: "Ring dip" },
  { re: /\b(?<!jerk\s)(?<!hip\s)(?:weighted\s+|assisted\s+|bar\s+|parallel\s+bar\s+|bench\s+)?dips?\b/i, category: "dip", fraction: 0.95, highRisk: true, requiresRamp: true, joints: ["Shoulder", "Elbow", "Chest"], label: "Dip" },
  { re: /\bpistol\b/i, category: "pistol", fraction: 0.85, highRisk: true, requiresRamp: true, joints: ["Knee", "Ankle", "Hip"], label: "Pistol squat" },
  { re: /\bpike\s*push.?ups?\b/i, category: "pike", fraction: 0.75, highRisk: true, requiresRamp: true, joints: ["Shoulder", "Elbow", "Wrist"], label: "Pike push-up" },
  { re: /\b(archer|ring|weighted)\s*push.?ups?\b/i, category: "archerPushUp", fraction: 0.78, highRisk: true, requiresRamp: true, joints: ["Shoulder", "Elbow", "Wrist"], label: "Hard push-up" },
  { re: /\b(feet.?elevated|decline)\s*push.?ups?\b/i, category: "feetElevatedPushUp", fraction: 0.72, highRisk: false, requiresRamp: false, joints: ["Shoulder", "Wrist"], label: "Decline push-up" },
  { re: /\b(incline|wall)\s*push.?ups?\b/i, category: "inclinePushUp", fraction: 0.42, highRisk: false, requiresRamp: false, joints: ["Shoulder", "Wrist"], label: "Incline push-up" },
  { re: /\bpush.?ups?\b/i, category: "pushUp", fraction: 0.64, highRisk: false, requiresRamp: false, joints: ["Shoulder", "Elbow", "Wrist"], label: "Push-up" },
  { re: /\b(inverted|suspension|ring|trx|australian|body(?:weight)?|doorframe|towel)\s*(rows?|pull.?ups?)\b/i, category: "row", fraction: 0.55, highRisk: false, requiresRamp: false, joints: ["Shoulder", "Elbow"], label: "Bodyweight row" },
  { re: /\b(single.?leg\s*(?:squat|rdl|hip\s*hinge)|shrimp\s*squat)\b/i, category: "singleLeg", fraction: 0.75, highRisk: false, requiresRamp: false, joints: ["Knee", "Hip"], label: "Single-leg move" },
  { re: /\b(bodyweight|air|box)\s*squats?\b/i, category: "bwLower", fraction: 0.50, highRisk: false, requiresRamp: false, joints: ["Knee", "Hip"], label: "Bodyweight squat" },
];

/** Returns exercise-specific bodyweight metadata, or null for non-bodyweight exercises. */
export function bwMoveSpec(nameOrEx) {
  const name = String(typeof nameOrEx === "string" ? nameOrEx : nameOrEx?.baseName || nameOrEx?.name || "");
  if (!name || /^\s*(warm-?up|skill|rehab)\s*:/i.test(name)) return null;
  if (/\b(pulldowns?|pull-?downs?|tricep|pushdowns?|cable|machine|lat\s+pull)\b/i.test(name) && !/\bassisted\b/i.test(name)) return null;
  const hit = BW_MOVE_RULES.find(r => r.re.test(name));
  if (!hit) return null;
  const assisted = /(^|[^a-z])assisted\b/i.test(name) || !!(typeof nameOrEx === "object" && nameOrEx?.assisted);
  const weighted = /^weighted\b/i.test(name) || (typeof nameOrEx === "object" && (nameOrEx?.sets || []).some(s => Number(s?.weight) > 0));
  const negative = /\bnegatives?\b/i.test(name);
  return { ...hit, assisted, weighted, negative, requiresRamp: hit.requiresRamp && (!assisted || hit.category === "muscleUp" || hit.category === "hspu" || hit.category === "nordic" || hit.category === "chinup" || hit.category === "pullup" || hit.category === "dip" || hit.category === "ringDip") };
}

/** True when an exercise is a high-demand bodyweight movement that must never start cold. */
export function requiresBodyweightRamp(nameOrEx) {
  const ex = typeof nameOrEx === "object" ? nameOrEx : null;
  if (ex && (ex.ramp || ex.kind === "warmup" || ex.kind === "metcon" || ex.targetSeconds)) return false;
  const spec = bwMoveSpec(nameOrEx);
  return !!spec?.requiresRamp;
}

/** Latest valid weigh-in entry `{ d, lb, at }` from `weighins`, or null. */
function latestWeighin(weighins) {
  if (!Array.isArray(weighins) || !weighins.length) return null;
  let best = null;
  for (const w of weighins) {
    if (!w || w.x === 1) continue;
    const lb = validLb(w.lb ?? w.weight);
    if (!lb) continue;
    const key = typeof w.d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(w.d) ? Date.parse(w.d + "T12:00:00Z") : 0;
    const at = Number.isFinite(w.at) && w.at > 0 ? w.at : key;
    if (!best || at >= best.at) best = { lb, at, d: w.d || "" };
  }
  return best;
}

/** Healthy BMI-midpoint estimate (lb) from height in inches and sex, or 0 when height is unavailable. */
function heightEstimateLb(heightIn, sex) {
  const h = Number(heightIn);
  if (!Number.isFinite(h) || h < 48 || h > 88) return 0;
  const m = h * 0.0254;
  const bmi = sex === "female" ? 22.0 : sex === "male" ? 23.5 : 22.75;
  return round1(bmi * m * m * KG_TO_LB);
}

/**
 * Estimates the user's bodyweight in pounds without mutating or filling an unset `profile.weight`.
 * Priority: latest weigh-in -> explicit profile weight -> remembered backend estimate ->
 * assumed profile weight -> height midpoint -> sex/population default.
 */
export function estimateBodyweight({ profile = null, weighins = null, answers = null, bwMemory = null } = {}) {
  const w = latestWeighin(weighins);
  if (w) return { lb: w.lb, source: "weighin", confidence: "exact", updatedAt: w.at || 0 };

  const profLb = validLb(profile?.weight || profile?.bodyWeight || profile?.initialWeight);
  const assumedProf = Array.isArray(profile?.assumed) && profile.assumed.includes("weight");
  if (profLb && !assumedProf) return { lb: profLb, source: "profile", confidence: "exact", updatedAt: 0 };

  const memLb = validLb(bwMemory?.lb);
  if (memLb && bwMemory?.source && bwMemory.source !== "default") {
    return { lb: memLb, source: "remembered", confidence: bwMemory.source === "weighin" || bwMemory.source === "profile" ? "exact" : "estimated", updatedAt: Number(bwMemory.updatedAt) || 0 };
  }

  if (profLb) return { lb: profLb, source: "profile-assumed", confidence: "estimated", updatedAt: 0 };

  const sex = answers?.sex || profile?.sex || "unspecified";
  const hLb = heightEstimateLb(profile?.height || profile?.heightInches || answers?.heightInches, sex);
  if (hLb) return { lb: hLb, source: "height", confidence: "estimated", updatedAt: 0 };

  const defLb = sex === "female" ? 145 : sex === "male" ? 180 : 165;
  return { lb: defLb, source: "default", confidence: "default", updatedAt: 0 };
}

/** Effective load (lb) moved on a bodyweight exercise, accounting for added weight or band/machine assistance. */
export function effectiveBodyweightLoad(nameOrEx, bwLb, { assistLb = 0, addedLb = 0 } = {}) {
  const spec = bwMoveSpec(nameOrEx);
  const baseBw = validLb(bwLb) || 165;
  const fraction = spec?.fraction ?? 0.65;
  const assist = Math.max(0, Number(assistLb) || 0);
  const added = Math.max(0, Number(addedLb) || 0);
  const effectiveLb = Math.max(0, round1(baseBw * fraction + added - assist));
  return { lb: effectiveLb, bwLb: baseBw, fraction, addedLb: added, assistLb: assist, category: spec?.category || "general" };
}

/**
 * Validates and bounds `t.bodyweightMemory` for local persistence and cross-device cloud sync.
 * Shape: `{ lb, source, updatedAt, movements: { [key]: { minWarmupSets, lastWarmupSets, workingTopReps, maxLoadLb, lastDoneAt } } }`
 */
export function cleanBodyweightMemory(raw) {
  if (!raw || typeof raw !== "object") return null;
  const lb = validLb(raw.lb);
  if (!lb) return null;
  const srcOk = new Set(["weighin", "profile", "profile-assumed", "remembered", "height", "default"]);
  const source = srcOk.has(raw.source) ? raw.source : "remembered";
  const updatedAt = Number.isSafeInteger(raw.updatedAt) && raw.updatedAt > 0 ? raw.updatedAt : 0;
  const movements = {};
  if (raw.movements && typeof raw.movements === "object") {
    const entries = Object.entries(raw.movements)
      .filter(([k, v]) => k && k.length <= 64 && v && typeof v === "object")
      .sort((a, b) => (Number(b[1].lastDoneAt) || 0) - (Number(a[1].lastDoneAt) || 0))
      .slice(0, 60);
    for (const [k, v] of entries) {
      const m = {};
      if (Number.isFinite(v.minWarmupSets) && v.minWarmupSets >= 1) m.minWarmupSets = Math.min(6, Math.round(v.minWarmupSets));
      if (Number.isFinite(v.lastWarmupSets) && v.lastWarmupSets >= 0) m.lastWarmupSets = Math.min(6, Math.round(v.lastWarmupSets));
      if (Number.isFinite(v.workingTopReps) && v.workingTopReps >= 0) m.workingTopReps = Math.min(200, Math.round(v.workingTopReps));
      if (Number.isFinite(v.maxLoadLb) && v.maxLoadLb >= 0) m.maxLoadLb = Math.min(2000, round1(v.maxLoadLb));
      if (Number.isSafeInteger(v.lastDoneAt) && v.lastDoneAt > 0) m.lastDoneAt = v.lastDoneAt;
      if (Object.keys(m).length) movements[k] = m;
    }
  }
  return { lb, source, updatedAt, ...(Object.keys(movements).length ? { movements } : {}) };
}

/**
 * Updates `t.bodyweightMemory` from current profile/weigh-ins and optional active/finished exercises
 * (recording how many warm-up sets were actually completed for each bodyweight movement).
 * Returns the cleaned memory object (never mutates `t.profile.weight`).
 */
export function rememberBodyweight(t, { exercises = null, now = Date.now() } = {}) {
  if (!t || typeof t !== "object") return null;
  const est = estimateBodyweight({
    profile: t.profile,
    weighins: t.weighins,
    answers: t.customProgram?.answers || t.programming,
    bwMemory: t.bodyweightMemory,
  });
  const prev = cleanBodyweightMemory(t.bodyweightMemory);
  const movements = { ...(prev?.movements || {}) };
  if (Array.isArray(exercises)) {
    const completedRamps = new Map();
    for (const e of exercises) {
      if (e?.ramp && e.rampFor) {
        const k = bwMoveKey(e.rampFor);
        const done = (e.sets || []).filter(s => s && s.completed !== false).length;
        if (k && done > 0) completedRamps.set(k, (completedRamps.get(k) || 0) + done);
      }
    }
    for (const e of exercises) {
      if (!e || e.ramp || e.kind === "warmup" || e.skipped) continue;
      const spec = bwMoveSpec(e);
      if (!spec) continue;
      const k = bwMoveKey(e);
      if (!k) continue;
      const done = (e.sets || []).filter(s => s && s.completed !== false && Number(s.reps) > 0);
      const warmDone = completedRamps.get(k) || 0;
      if (!done.length && !warmDone) continue;
      const cur = { ...(movements[k] || {}) };
      if (warmDone > 0) {
        cur.lastWarmupSets = Math.min(6, warmDone);
        // Remember the highest warm-up set count the user actually ran (for high-demand moves) so future sessions respect it.
        if (spec.highRisk) cur.minWarmupSets = Math.min(6, Math.max(cur.minWarmupSets || 0, warmDone));
      }
      if (done.length) {
        const maxReps = Math.max(...done.map(s => Number(s.reps) || 0));
        const maxLoad = Math.max(...done.map(s => Math.max(0, Number(s.weight) || 0)));
        if (maxReps > 0) cur.workingTopReps = Math.max(cur.workingTopReps || 0, maxReps);
        if (maxLoad > 0) cur.maxLoadLb = Math.max(cur.maxLoadLb || 0, round1(maxLoad));
        cur.lastDoneAt = Math.round(now);
      }
      movements[k] = cur;
    }
  }
  const next = cleanBodyweightMemory({
    lb: est.lb,
    source: est.source,
    updatedAt: est.updatedAt || Math.round(now),
    movements,
  });
  if (next) t.bodyweightMemory = next;
  return next;
}

/**
 * Safety RIR floor for high-demand bodyweight movements.
 * Prevents cold max-effort chin-ups, pull-ups, dips, muscle-ups, HSPUs, and nordic curls.
 */
export function safeBodyweightRir(ex, plannedRir = 2, { hasRecentHistory = true, bwConfidence = "exact", isMaxTest = false } = {}) {
  const base = Number.isFinite(plannedRir) ? plannedRir : 2;
  const spec = bwMoveSpec(ex);
  if (!spec?.highRisk) return base;
  if (isMaxTest) return Math.max(1, base);
  // First time doing the movement or bodyweight is only estimated: stay at least 2 reps short of failure.
  if (!hasRecentHistory || bwConfidence !== "exact") return Math.max(2, base);
  // Never program unassisted high-risk bodyweight sets to 0 RIR / failure.
  return Math.max(1, base);
}

/** Snap a target assistance value (lb) to the closest owned band when owned bands are provided. */
function snapBand(targetLb, ownedBandsLb = []) {
  const own = (ownedBandsLb || []).map(Number).filter(n => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
  if (!own.length) return 0;
  return own.reduce((best, b) => (Math.abs(b - targetLb) < Math.abs(best - targetLb) ? b : best), own[0]);
}

function ownedBandsInLb(answers, unit = "lb") {
  const raw = answers?.weights?.band;
  if (!Array.isArray(raw) || !raw.length) return [];
  const f = (answers?.weightsUnit || unit) === "kg" ? KG_TO_LB : 1;
  return raw.map(Number).filter(n => Number.isFinite(n) && n > 0).map(n => round1(n * f));
}

function hasBandGear(answers, gear) {
  if (ownedBandsInLb(answers).length) return true;
  if (Array.isArray(gear) && (gear.includes("bandLoop") || gear.includes("band"))) return true;
  if (Array.isArray(answers?.gear) && (answers.gear.includes("bandLoop") || answers.gear.includes("band"))) return true;
  return answers?.equipment === "Home Gym" || answers?.equipment === "Minimal";
}

function hasRecentExposure(sessions, moveName, now = Date.now()) {
  const key = bwMoveKey(moveName);
  if (!key || !Array.isArray(sessions) || !sessions.length) return false;
  for (const s of sessions) {
    const at = typeof s?.date === "number" ? s.date * 1000 : Date.parse(s?.date || "");
    if (!Number.isFinite(at) || now - at > 21 * DAY_MS) continue;
    if ((s.exercises || []).some(e => bwMoveKey(e) === key && (e.sets || []).some(x => x && x.completed !== false && x.reps > 0))) return true;
  }
  return false;
}

/**
 * Exercise-specific warm-up algorithm for bodyweight (and assisted / weighted bodyweight) movements.
 * Computes the number of progressive stages and exact warm-up sets from:
 * - movement category (chin-up, pull-up, dip, ring dip, muscle-up, HSPU, pike, nordic, pistol, push-up, row)
 * - estimated effective bodyweight load (`bwLb * fraction + addedLb - assistLb`)
 * - user age, target RIR (effort proximity), joint injuries/pain flags, and remembered per-exercise warm-up history
 * - available band/machine assistance (never prescribes bands the user does not own)
 */
export function bodyweightWarmupPlan(ex, {
  unit = "lb",
  profile = null,
  weighins = null,
  answers = null,
  bwMemory = null,
  bodyweightLb = 0,
  age = null,
  pain = "clear",
  injuries = null,
  gear = null,
  sessions = null,
  now = Date.now(),
} = {}) {
  const spec = bwMoveSpec(ex);
  if (!spec) return null;

  const est = validLb(bodyweightLb)
    ? { lb: validLb(bodyweightLb), source: profile?.assumed?.includes("weight") ? "profile-assumed" : "profile", confidence: profile?.assumed?.includes("weight") ? "estimated" : "exact" }
    : estimateBodyweight({ profile, weighins, answers, bwMemory });

  const workingSets = (ex?.sets || []).filter(s => s && !s.completed);
  const firstSet = workingSets[0] || ex?.sets?.[0] || {};
  const addedLb = Math.max(0, Number(firstSet.weight) || 0);
  const assistLb = spec.assisted ? Math.max(0, Number(firstSet.assistLb) || 0) : 0;
  const eff = effectiveBodyweightLoad(ex, est.lb, { assistLb, addedLb });
  const workReps = Math.max(1, Number(firstSet.reps) || Number(ex?.targetRepMin) || Number(ex?.targetRepMax) || 6);
  const targetRir = Number.isFinite(ex?.targetRir) ? ex.targetRir : 2;
  const effAge = Number(age ?? answers?.age ?? profile?.age) || 35;
  const mem = cleanBodyweightMemory(bwMemory)?.movements?.[bwMoveKey(ex)] || null;
  const recent = hasRecentExposure(sessions, ex?.baseName || ex?.name, now);
  const hurtJoints = new Set([...(Array.isArray(injuries) ? injuries : []), ...(Array.isArray(answers?.injuries) ? answers.injuries : [])]);
  const jointSensitive = pain === "watch" || pain === "stop" || spec.joints.some(j => hurtJoints.has(j));

  // Risk & demand score determines how many progressive warm-up stages are needed.
  let stageCount = spec.highRisk ? 2 : 1;
  if (spec.category === "muscleUp" || spec.category === "hspu" || spec.category === "nordic") stageCount = 3;
  if (eff.lb >= 175 && spec.highRisk) stageCount = Math.max(stageCount, 3);
  if (effAge >= 40 && spec.highRisk) stageCount = Math.max(stageCount, 3);
  if (targetRir <= 1 || spec.weighted || addedLb > 0 || workReps <= 5) stageCount = Math.max(stageCount, 3);
  if (jointSensitive && spec.highRisk) stageCount = Math.max(stageCount, 3);
  if (!recent && spec.highRisk && (eff.lb >= 165 || effAge >= 35 || est.confidence !== "exact")) stageCount = Math.max(stageCount, 3);
  if ((spec.category === "muscleUp" || (spec.weighted && addedLb >= 35)) && (effAge >= 40 || jointSensitive || workReps <= 5)) stageCount = 4;
  if (mem?.minWarmupSets && mem.minWarmupSets > stageCount) stageCount = Math.min(4, mem.minWarmupSets);
  stageCount = clamp(stageCount, 1, 4);

  const bands = ownedBandsInLb(answers, unit);
  const canBand = !spec.assisted && hasBandGear(answers, gear);
  const bandAt = pct => {
    if (!canBand) return 0;
    const want = round5(eff.lb * pct);
    return bands.length ? snapBand(want, bands) : 0; // only prescribe an exact assist lb when the player has listed bands
  };
  const easyReps = (share, floor = 2, cap = 5) => clamp(Math.round(workReps * share), floor, Math.max(floor, Math.min(cap, Math.max(floor, workReps - 1))));
  const mk = (reps, { label, cue, assist = 0, weight = 0 } = {}) => ({
    reps,
    weight,
    ...(assist > 0 ? { assistLb: assist } : {}),
    rir: 5,
    completed: false,
    ...(label ? { label } : {}),
    ...(cue ? { cue } : {}),
  });

  const sets = [];
  switch (spec.category) {
    case "chinup":
    case "pullup": {
      const pullWord = spec.category === "chinup" ? "chin-up" : "pull-up";
      sets.push(mk(5, {
        label: "Scapular activation",
        cue: `15-20s dead hang + 5 gentle scapular ${pullWord}s (straight arms, depress shoulders).`,
      }));
      const b1 = spec.assisted ? Math.max(assistLb + 15, round5(assistLb * 1.4)) : bandAt(0.45);
      sets.push(mk(spec.assisted || b1 > 0 ? Math.min(5, Math.max(3, Math.ceil(workReps * 0.5))) : easyReps(0.35, 1, 3), {
        assist: b1,
        label: b1 > 0 ? `Easy assisted ${pullWord}s` : `Submax ${pullWord} primer`,
        cue: b1 > 0
          ? `Band/machine assisted (${fmtWeight(b1, unit)} help): smooth controlled reps, zero strain.`
          : canBand
            ? `Use a light-medium band (or chair toe-assist) for smooth controlled ${pullWord}s.`
            : `Controlled partial-to-full reps stopping far short of fatigue (or jump-up slow lowers if needed).`,
      }));
      if (stageCount >= 3) {
        const b2 = spec.assisted ? assistLb : bandAt(0.22);
        sets.push(mk(addedLb > 0 ? 2 : easyReps(0.45, 2, 3), {
          assist: b2,
          label: addedLb > 0 ? "Bodyweight rehearsal" : "Crisp rehearsal",
          cue: addedLb > 0
            ? `Unweighted crisp reps at full ROM before adding ${fmtWeight(addedLb, unit)}.`
            : b2 > 0
              ? `Lighter band (${fmtWeight(b2, unit)} help) for crisp full-ROM reps.`
              : `2-3 crisp full-ROM reps, smooth elbows, 4+ reps in reserve.`,
        }));
      }
      if (stageCount >= 4) {
        sets.push(mk(addedLb > 0 ? 1 : 2, {
          weight: addedLb > 0 ? round5(addedLb * 0.5) : 0,
          label: addedLb > 0 ? "Half-load weighted rep" : "Extra groove rehearsal",
          cue: addedLb > 0
            ? `1 smooth weighted rep at ~50% added load (${fmtWeight(round5(addedLb * 0.5), unit)}).`
            : `2 slow, controlled full-ROM ${pullWord}s before starting working sets.`,
        }));
      }
      break;
    }
    case "muscleUp": {
      sets.push(mk(5, { label: "Dead hang + scap pulls", cue: "20s dead hang + 5 scapular pulls + wrist circles." }));
      sets.push(mk(3, { assist: bandAt(0.35), label: "Strict pull-up primer", cue: "3 smooth strict pull-ups stopping well short of fatigue." }));
      sets.push(mk(2, { label: "Explosive high pulls", cue: "2 crisp chest-to-bar pulls to groove speed and pull height." }));
      if (stageCount >= 4) sets.push(mk(2, { label: "Dip support + transition", cue: "15s top support hold + 2 gentle low-transition reps." }));
      break;
    }
    case "dip":
    case "ringDip": {
      const ring = spec.category === "ringDip";
      sets.push(mk(5, { label: "Support hold + scap dips", cue: `${ring ? "15s turned-out ring support hold" : "15s straight-arm support hold"} + 5 scapular depressions.` }));
      const b1 = spec.assisted ? Math.max(assistLb + 15, round5(assistLb * 1.4)) : bandAt(0.4);
      sets.push(mk(easyReps(0.45, 2, 4), {
        assist: b1,
        label: b1 > 0 ? "Assisted shallow dips" : "Controlled partial dips",
        cue: "Smooth shallow-to-mid ROM, elbows tucked, zero front-shoulder pinch.",
      }));
      if (stageCount >= 3) {
        sets.push(mk(addedLb > 0 ? 2 : easyReps(0.5, 2, 3), {
          assist: spec.assisted ? assistLb : 0,
          label: addedLb > 0 ? "Bodyweight rehearsal" : "Crisp full-ROM rehearsal",
          cue: addedLb > 0 ? `Crisp bodyweight reps before adding ${fmtWeight(addedLb, unit)}.` : "2-3 smooth full-ROM reps, stopping well short of failure.",
        }));
      }
      if (stageCount >= 4 && addedLb > 0) sets.push(mk(1, { weight: round5(addedLb * 0.5), label: "Half-load weighted rep", cue: "1 smooth weighted dip at ~50% added load." }));
      break;
    }
    case "hspu":
    case "pike": {
      sets.push(mk(6, { label: "Wrist + scapular prep", cue: "Gentle wrist rocks + 6 scapular push-ups on knees/floor." }));
      sets.push(mk(4, { label: "Pike / elevated press", cue: "4 easy pike or incline shoulder presses to warm shoulders overhead." }));
      if (stageCount >= 3) sets.push(mk(2, { label: "Partial-ROM rehearsal", cue: "2 smooth controlled half-range reps with stacked ribs, zero grind." }));
      break;
    }
    case "nordic": {
      sets.push(mk(8, { label: "Glute bridge primer", cue: "8 controlled glute bridges with a 2-second squeeze at top." }));
      sets.push(mk(4, { label: "Easy hip hinge", cue: "4 slow bodyweight good mornings / hinges to warm hamstrings." }));
      if (stageCount >= 3) sets.push(mk(2, { label: "Short-ROM eccentric", cue: "2 partial lowers (top 30-40% only), catching smoothly." }));
      break;
    }
    case "pistol":
    case "singleLeg": {
      sets.push(mk(6, { label: "Two-leg squat primer", cue: "6 easy full-ROM bodyweight squats, knees tracking toes." }));
      sets.push(mk(3, { label: "Supported partial reps", cue: "3 assisted/box partial reps per leg to warm knees, ankles and hips." }));
      if (stageCount >= 3) sets.push(mk(2, { label: "Crisp single-leg rehearsal", cue: "2 smooth reps per leg, controlled bottom, zero wobble." }));
      break;
    }
    case "pushUp":
    case "archerPushUp":
    case "feetElevatedPushUp":
    case "inclinePushUp": {
      sets.push(mk(6, { label: "Scapular push-ups", cue: "6 scapular push-ups + wrist circles." }));
      if (stageCount >= 2) sets.push(mk(easyReps(0.4, 3, 5), { label: "Easy submax set", cue: "Easy smooth push-ups (hands elevated if needed) stopping well short of fatigue." }));
      if (stageCount >= 3) sets.push(mk(easyReps(0.5, 2, 4), { label: "Crisp rehearsal", cue: "Full-ROM rehearsal reps at working angle, 4+ reps in reserve." }));
      break;
    }
    case "row": {
      sets.push(mk(6, { label: "Scapular rows", cue: "Steep angle: 6 straight-arm scapular retractions." }));
      if (stageCount >= 2) sets.push(mk(easyReps(0.45, 3, 5), { label: "Easy rehearsal", cue: "Controlled rows stopping 4+ reps short of fatigue." }));
      break;
    }
    default: {
      sets.push(mk(easyReps(0.45, 3, 6), { label: "Easy rehearsal", cue: "Smooth controlled reps at about half your working volume." }));
      if (stageCount >= 2) sets.push(mk(easyReps(0.5, 2, 4), { label: "Crisp build-up", cue: "2-4 crisp reps to groove the pattern before working sets." }));
      break;
    }
  }

  const bwLabel = est.confidence === "exact"
    ? `${fmtWeight(est.lb, unit)} bodyweight`
    : `~${fmtWeight(est.lb, unit)} est. bodyweight`;
  const effLabel = `${fmtWeight(eff.lb, unit)} effective${addedLb > 0 ? ` (+${fmtWeight(addedLb, unit)})` : assistLb > 0 ? ` (−${fmtWeight(assistLb, unit)} help)` : ""}`;
  const noteReasons = [];
  if (eff.lb >= 175 && spec.highRisk) noteReasons.push("full-body load");
  if (effAge >= 40) noteReasons.push("joint protection");
  if (targetRir <= 1) noteReasons.push("hard working sets");
  if (jointSensitive) noteReasons.push("sensitive joint history");
  if (mem?.minWarmupSets && mem.minWarmupSets > 2) noteReasons.push("your remembered preference");
  const why = noteReasons.length ? ` (${noteReasons.join(", ")})` : "";
  const coachNote = `Warm up before ${spec.label.toLowerCase()}s — ${bwLabel}, ${effLabel}${why}. ${sets.length} easy stage${sets.length === 1 ? "" : "s"}, never a grind. Stop if a joint pinches.`;

  return {
    spec,
    estimate: est,
    effectiveLb: eff.lb,
    addedLb,
    assistLb,
    stages: sets.length,
    sets,
    restOverride: sets.length >= 3 ? 60 : 45,
    coachNote,
  };
}
