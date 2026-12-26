// fatigue-limiters.mjs — opt-in "In-depth training" fatigue tracking: captures which muscle group (or systemic
// factor such as grip, lower back or breathing) fatigued to the logged RIR or RPE on each exercise, and turns recent
// logs into conservative adjustments for future exercise selection, weekly volume, reps, sets and rest.
// Pure (no DOM, no storage). Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import * as SP from "./smart-planner.mjs";
import { keysFor } from "./tools.mjs";

export const SYSTEM_LIMITERS = ["forearms", "lower back", "breathing"];
const DAY_MS = 864e5;
const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const MUSCLE_GROUP_MAP = {
  chest: "Chest", pectorals: "Chest", pecs: "Chest",
  back: "Back", lats: "Back", "middle back": "Back", "upper back": "Back", traps: "Back", rhomboids: "Back",
  shoulders: "Shoulders", delts: "Shoulders", deltoids: "Shoulders", "rear delts": "Shoulders", "front delts": "Shoulders",
  biceps: "Biceps",
  triceps: "Triceps",
  quads: "Quads", quadriceps: "Quads", legs: "Quads",
  hamstrings: "Hamstrings", hams: "Hamstrings",
  glutes: "Glutes", abductors: "Glutes", adductors: "Glutes",
  calves: "Calves", calf: "Calves",
  core: "Core", abs: "Core", abdominals: "Core", obliques: "Core",
};

const SYSTEM_TIPS = {
  forearms: "bring lifting straps",
  "lower back": "wear a belt and brace hard",
  breathing: "take longer rests between sets",
};

const DISPLAY_LABEL = {
  forearms: "Forearms",
  "lower back": "Lower back",
  breathing: "Breathing",
};

/** Maps a muscle name to one of the planner's 10 canonical muscle groups, or null for systemic limiters. */
export function limiterGroup(muscle) {
  const k = String(muscle || "").trim().toLowerCase();
  if (!k || SYSTEM_LIMITERS.includes(k)) return null;
  return MUSCLE_GROUP_MAP[k] || null;
}

/** Human-friendly label for any muscle or systemic limiter. */
export function limiterLabel(muscle) {
  const raw = String(muscle || "").trim();
  if (!raw) return "";
  const low = raw.toLowerCase();
  if (DISPLAY_LABEL[low]) return DISPLAY_LABEL[low];
  const g = limiterGroup(raw);
  if (g) return g;
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

/** True when an exercise supports "What fatigued?" tracking (excludes warm-ups, rehab, stretches and holds). */
export function canTrackFatigue(ex) {
  if (!ex || ex.ramp || ex.kind === "warmup" || ex.kind === "rehab" || ex.kind === "mobility" || ex.kind === "stability" || ex.kind === "balance") return false;
  if (/^(warm-?up|skill|rehab):/i.test(ex.name || "")) return false;
  return ex.tracking === "weighted" || ex.tracking === "bodyweight";
}

function catalogEntry(ex) {
  const base = norm(ex?.baseName || ex?.name);
  if (!base) return null;
  return SP.CATALOG.find(m => norm(m.name) === base)
    || SP.CATALOG.find(m => base.endsWith(" " + norm(m.name)) || norm(m.name).endsWith(" " + base))
    || null;
}

/** Returns { primary: string[], secondary: string[] } muscle groups for an exercise. */
export function exerciseMuscles(ex) {
  const cat = catalogEntry(ex);
  const primary = [], secondary = [];
  const push = (arr, v) => { if (v && !arr.includes(v)) arr.push(v); };
  if (cat?.muscles) {
    for (const [g, w] of Object.entries(cat.muscles)) {
      if (w >= 0.75) push(primary, g);
      else if (w > 0) push(secondary, g);
    }
  }
  for (const m of ex?.primaryMuscles || []) {
    const g = limiterGroup(m);
    if (g) push(primary, g);
  }
  return { primary, secondary: secondary.filter(g => !primary.includes(g)) };
}

/** Classifies a chosen limiter against an exercise as "target", "secondary" or "systemic". */
export function classifyLimiter(muscle, ex) {
  const raw = String(muscle || "").trim();
  const low = raw.toLowerCase();
  const group = limiterGroup(raw);
  const { primary, secondary } = exerciseMuscles(ex);
  const rawPrimary = (ex?.primaryMuscles || []).map(x => String(x).toLowerCase());
  const isTarget = rawPrimary.includes(low) || (group != null && primary.includes(group));
  if (isTarget) return { muscle: raw, group, role: "target" };
  if (group != null && secondary.includes(group)) return { muscle: raw, group, role: "secondary" };
  return { muscle: raw, group, role: "systemic" };
}

/** Ordered unique limiter choices for an exercise card or sheet: targets, synergists, then common bottlenecks. */
export function limiterOptions(ex) {
  const { primary, secondary } = exerciseMuscles(ex);
  const seen = new Set(), out = [];
  const add = (id, role) => {
    const key = String(id || "").trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push({ id: String(id).trim(), label: limiterLabel(id), role });
  };
  for (const g of primary) add(g, "target");
  for (const m of ex?.primaryMuscles || []) if (!limiterGroup(m)) add(m, "target");
  for (const g of secondary) add(g, "secondary");
  for (const s of SYSTEM_LIMITERS) add(s, "systemic");
  add("Core", primary.includes("Core") ? "target" : secondary.includes("Core") ? "secondary" : "systemic");
  return out;
}

/** Extracts the RIR or RPE reached on an exercise from its completed sets (latest rated set wins). */
export function exerciseRating(ex) {
  const done = (ex?.sets || []).filter(s => s && s.completed !== false);
  for (let i = done.length - 1; i >= 0; i--) {
    const s = done[i];
    if (s.rir != null && Number.isFinite(Number(s.rir)) && ex?.tracking !== "timed") {
      const rir = Math.max(0, Math.min(5, Math.round(Number(s.rir))));
      return { mode: "rir", value: rir, rir };
    }
    if (s.rpe != null && Number.isFinite(Number(s.rpe))) {
      const rpe = Math.max(5, Math.min(10, Math.round(Number(s.rpe))));
      return { mode: "rpe", value: rpe, rir: Math.max(0, 10 - rpe) };
    }
  }
  if (Number(ex?.effort) > 0) {
    const rpe = Math.max(1, Math.min(10, Math.round(Number(ex.effort))));
    return { mode: "rpe", value: rpe, rir: Math.max(0, Math.min(5, 10 - rpe)) };
  }
  return null;
}

/** Validates/normalizes a stored fatigue record, returning null when invalid. */
export function normalizeFatigue(raw, fallbackMuscle = null) {
  const muscle = String(raw?.muscle ?? fallbackMuscle ?? "").trim().slice(0, 40);
  if (!muscle) return null;
  const mode = raw?.mode === "rpe" ? "rpe" : raw?.mode === "rir" ? "rir" : null;
  const num = raw?.value != null && Number.isFinite(Number(raw.value)) ? Number(raw.value) : null;
  let value = null, rir = null;
  if (mode === "rir" && num != null) {
    value = Math.max(0, Math.min(5, Math.round(num)));
    rir = value;
  } else if (mode === "rpe" && num != null) {
    value = Math.max(1, Math.min(10, Math.round(num)));
    rir = Math.max(0, Math.min(5, 10 - value));
  } else if (raw?.rir != null && Number.isFinite(Number(raw.rir))) {
    rir = Math.max(0, Math.min(5, Math.round(Number(raw.rir))));
  }
  const role = raw?.role === "target" || raw?.role === "secondary" || raw?.role === "systemic" ? raw.role : null;
  return {
    muscle,
    ...(mode && value != null ? { mode, value } : {}),
    ...(rir != null ? { rir } : {}),
    ...(role ? { role } : {}),
    ...(typeof raw?.target === "boolean" ? { target: raw.target } : {}),
  };
}

/** Formats "Forearms (0 RIR)" or "Triceps (RPE 9)" or "Forearms". */
export function formatFatigue(fatigue, fallbackMuscle = null) {
  const f = normalizeFatigue(fatigue, fallbackMuscle);
  if (!f) return "";
  const label = limiterLabel(f.muscle);
  if (f.mode === "rir" && f.value != null) return `${label} (${f.value} RIR)`;
  if (f.mode === "rpe" && f.value != null) return `${label} (RPE ${f.value})`;
  return label;
}

/** Compact status text for exercise chips and History detail. */
export const formatFatigueChip = (fatigue, fallbackMuscle = null) => {
  const text = formatFatigue(fatigue, fallbackMuscle);
  return text ? `Fatigued: ${text}` : "";
};

function keyOf(e) {
  return e?.key || e?.exerciseID || norm(e?.baseName || e?.name);
}

/**
 * Analyzes recent sessions for logged fatigue limiters and builds a deterministic backend profile.
 * Empty sessions or sessions without limiters return { empty: true, ... } so programs stay unchanged.
 */
export function analyzeFatigue(sessions, { windowDays = 42, now = Date.now() } = {}) {
  const emptyGroup = () => ({ targetHits: 0, highFatigueHits: 0, limitedHits: 0, avgLimitRir: null, volumeFactor: 1 });
  const byGroup = Object.fromEntries(SP.MUSCLE_GROUPS.map(g => [g, emptyGroup()]));
  const systemic = Object.fromEntries(SYSTEM_LIMITERS.map(k => [k, 0]));
  const byLift = {};
  const avoidMoves = {};
  const cutoff = now - windowDays * DAY_MS;

  const recent = (sessions || [])
    .map(s => ({ s, at: typeof s?.date === "number" ? s.date * 1000 : Date.parse(s?.date) }))
    .filter(x => Number.isFinite(x.at) && x.at >= cutoff && x.at <= now + DAY_MS)
    .sort((a, b) => b.at - a.at); // newest first

  const liftHistory = new Map();
  for (const { s, at } of recent) {
    for (const e of s.exercises || []) {
      if (!e || e.tracking === "timed") continue;
      const k = keyOf(e);
      if (!k) continue;
      const list = liftHistory.get(k) || [];
      const f = normalizeFatigue(e.fatigue, e.limiter);
      const cls = f ? classifyLimiter(f.muscle, e) : null;
      const r = f ? { ...f, rir: f.rir ?? exerciseRating(e)?.rir ?? null, mode: f.mode ?? exerciseRating(e)?.mode ?? null, value: f.value ?? exerciseRating(e)?.value ?? null, group: cls.group, role: f.role || cls.role, at, name: e.baseName || e.name } : null;
      list.push(r);
      liftHistory.set(k, list);
    }
  }

  let any = false;
  const targetRirs = Object.fromEntries(SP.MUSCLE_GROUPS.map(g => [g, []]));

  for (const [k, entries] of liftHistory) {
    const newest = entries[0];
    if (!newest) continue; // a fresh session with no limiter clears the lift's active flag
    any = true;
    const isSame = x => x && x.muscle.toLowerCase() === newest.muscle.toLowerCase();
    let streak = 0;
    for (const e of entries) { if (isSame(e)) streak++; else break; }
    let highTargetStreak = 0;
    for (const e of entries) {
      if (e && e.role === "target" && e.rir != null && e.rir <= 0) highTargetStreak++;
      else break;
    }
    byLift[k] = { ...newest, streak, highTargetStreak };

    if (newest.role === "target" && newest.group && byGroup[newest.group]) {
      const g = byGroup[newest.group];
      g.targetHits++;
      if (newest.rir != null) {
        targetRirs[newest.group].push(newest.rir);
        if (newest.rir <= 1) g.highFatigueHits++;
      }
    } else if (newest.role !== "target") {
      if (newest.group && byGroup[newest.group]) byGroup[newest.group].limitedHits++;
      const sysKey = newest.muscle.toLowerCase();
      if (sysKey in systemic) systemic[sysKey]++;
      const cat = catalogEntry({ name: newest.name });
      if (cat && (streak >= 2 || (newest.rir != null && newest.rir <= 0 && sysKey in systemic))) {
        avoidMoves[cat.name] = newest.muscle;
      }
    }
  }

  for (const gName of SP.MUSCLE_GROUPS) {
    const g = byGroup[gName], rirs = targetRirs[gName];
    g.avgLimitRir = rirs.length ? Math.round((rirs.reduce((a, b) => a + b, 0) / rirs.length) * 10) / 10 : null;
    const overFatigued = g.targetHits >= 2 && g.highFatigueHits >= 2 && g.avgLimitRir != null && g.avgLimitRir <= 1;
    if (overFatigued) g.volumeFactor = 0.9;
    else if (g.limitedHits >= 2) g.volumeFactor = 1.1;
  }

  return { empty: !any, byLift, byGroup, systemic, avoidMoves };
}

/**
 * Sorting penalty for smart-planner.mjs ranked(): deprioritizes lifts repeatedly limited by a non-target muscle
 * and favors supported variations when lower back or grip is a recurring bottleneck.
 */
export function limiterPenalty(move, fatigue, intensity = "general") {
  if (!fatigue || fatigue.empty || !move) return 0;
  let score = 0;
  if (fatigue.avoidMoves?.[move.name]) score += 3;
  if ((fatigue.systemic?.["lower back"] || 0) >= 2) {
    if ((move.flags || []).includes("Low back")) score += 2;
    else if ((move.safeFor || []).includes("Low back")) score -= 1;
  }
  if ((fatigue.systemic?.forearms || 0) >= 2) {
    const gear = move.gear || [];
    const gripHeavy = gear.some(g => g === "barbell" || g === "dumbbell" || g === "kettlebell" || g === "pullupBar")
      && !gear.some(g => g === "machine" || g === "cable");
    if (gripHeavy && (move.pattern === "hPull" || move.pattern === "vPull" || move.pattern === "hinge" || move.pattern === "carry")) score += 1;
  }
  if ((fatigue.systemic?.breathing || 0) >= 2) {
    if (move.heavy && (move.pattern === "squat" || move.pattern === "hinge") && intensity !== "heavy") score += 1;
  }
  return score;
}

/**
 * Immediate next-workout adjustment for one exercise based on its newest logged limiter.
 * Preserves the exact wording of existing limiter tips for forearms, lower back and breathing.
 */
export function prescriptionAdjustment(ex, sessions, { now = Date.now() } = {}) {
  const none = { note: "", restDelta: 0, rirDelta: 0, repShift: 0, maxReps: null, trimSet: false, holdSetBump: false, limiter: null };
  if (!ex || !(sessions || []).length) return none;
  const keys = keysFor(ex.key);
  let best = null;
  for (const s of sessions || []) {
    const at = typeof s?.date === "number" ? s.date * 1000 : Date.parse(s?.date);
    if (!Number.isFinite(at) || at > now + DAY_MS) continue;
    const hit = (s.exercises || []).find(x => keys.includes(x.key));
    if (!hit) continue;
    if (!best || at > best.at) best = { at, ex: hit };
  }
  if (!best) return none;
  const f = normalizeFatigue(best.ex.fatigue, best.ex.limiter);
  if (!f) return none;
  const cls = classifyLimiter(f.muscle, ex);
  const low = f.muscle.toLowerCase();
  const rir = f.rir ?? exerciseRating(best.ex)?.rir ?? null;
  const ratedText = f.mode === "rir" && f.value != null ? ` (${f.value} RIR)` : f.mode === "rpe" && f.value != null ? ` (RPE ${f.value})` : "";

  if (cls.role === "target") {
    const prof = analyzeFatigue(sessions, { now });
    const st = prof.byLift[ex.key] || prof.byLift[best.ex.key];
    if (st?.highTargetStreak >= 2) {
      return { ...none, holdSetBump: true, limiter: { ...f, role: "target" }, note: `Your ${limiterLabel(f.muscle).toLowerCase()} hit failure twice in a row: holding set count steady today.` };
    }
    return { ...none, limiter: { ...f, role: "target" } };
  }

  if (SYSTEM_TIPS[low]) {
    const note = `Your ${f.muscle} gave out first last time: ${SYSTEM_TIPS[low]}.`;
    if (low === "lower back") {
      return { ...none, limiter: { ...f, role: "systemic" }, note, restDelta: 30, rirDelta: 1 };
    }
    if (low === "breathing") {
      return { ...none, limiter: { ...f, role: "systemic" }, note, restDelta: 30, maxReps: 10 };
    }
    return { ...none, limiter: { ...f, role: "systemic" }, note, maxReps: 10 };
  }

  if (cls.role === "secondary") {
    const note = rir === 0
      ? `Your ${limiterLabel(f.muscle).toLowerCase()} fatigued first${ratedText} last time: one fewer set today so your target muscle leads.`
      : `Your ${limiterLabel(f.muscle).toLowerCase()} fatigued first${ratedText} last time: slightly higher reps and controlled pace today.`;
    return { ...none, limiter: { ...f, role: "secondary" }, note, trimSet: rir === 0, repShift: rir === 0 ? 0 : 2 };
  }

  return { ...none, limiter: { ...f, role: "systemic" }, note: `Your ${limiterLabel(f.muscle).toLowerCase()} fatigued first${ratedText} last time: keep form strict so your target muscle leads.` };
}

/** Plain-words notes explaining what changed when a program rebuild responded to fatigue limiters. */
export function fatigueChanges(before, after, fatigue) {
  if (!before || !after || !fatigue || fatigue.empty) return [];
  const out = [];
  const listOf = p => (p.days || []).flatMap(d => (d.items || []).filter(it => it.kind === "lift").map(it => it.name));
  const was = new Set(listOf(before)), is = new Set(listOf(after));
  for (const [oldName, lim] of Object.entries(fatigue.avoidMoves || {})) {
    if (was.has(oldName) && !is.has(oldName)) {
      out.push(`Rotated away from ${oldName} after your ${limiterLabel(lim).toLowerCase()} fatigued first.`);
    }
  }
  for (const [g, info] of Object.entries(fatigue.byGroup || {})) {
    if (info.volumeFactor > 1) out.push(`Added focus to ${g.toLowerCase()} sets since it limited other lifts.`);
    else if (info.volumeFactor < 1) out.push(`Eased ${g.toLowerCase()} volume slightly to let it recover.`);
  }
  return out.slice(0, 4);
}
