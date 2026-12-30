// checkins.mjs — the short questions before and after a workout, and what they tell us about where the player is at.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
//
// Pure logic, no screens (views-checkin.mjs draws them). Every answer is optional and nothing here is medical advice.
//  - BEFORE: energy, sleep, soreness (muscles or joints, and where), stress, and anything going on today (headache,
//    migraine, dizzy, sleepy, sick, fever, nausea, congested, sore throat, allergies — 7.65.0). Energy/sleep/soreness/
//    stress become a readiness score; a low score trims today's loads a little and asks for one more rep in reserve
//    (adviceFor). Conditions alter the day by tier: mild trims further and caps intensity, moderate makes it light work
//    only (zone 2, mobility, easy technique), severe recommends rest with only very light movement left in. That day
//    only: the saved program and mesocycle are never rewritten.
//  - AFTER: how hard it felt, any pain (and where) and energy left. There is no "next time" question:
//    progression is the backend's call from the effort answer (brutal trims, easy pushes).
// Both are saved on the session (`session.checkin = { pre, post }`), synced in the cloud save's sessionsMeta, and read back
// here for the Progress card and the Program page notes (summarize, flags).
import { PAIN_AREAS } from "./pain-rules.mjs";
import { musclesOf } from "./smart-planner.mjs";

export const ENERGY = [[1, "😴", "Wiped"], [2, "🥱", "Low"], [3, "😐", "OK"], [4, "🙂", "Good"], [5, "⚡", "Great"]];
export const SLEEP = [["lt5", "Under 5 h"], ["5-6", "5 to 6 h"], ["7-8", "7 to 8 h"], ["9+", "9 h or more"]];
export const SORE = [["none", "Feeling fresh"], ["muscles", "Muscles sore"], ["joints", "Joints sore"]];
/** Muscle groups the pre-workout check-in offers when muscles (not joints) are sore. Exactly the catalog's muscle keys. */
export const MUSCLES = Object.freeze(["Chest", "Upper back", "Lower back", "Shoulders", "Biceps", "Triceps", "Quads", "Hamstrings", "Glutes", "Calves", "Core"]);
/** The check-in names the program's "Back" group by region; a saved "Back" from before the split counts as both. */
export const soreGroup = m => (m === "Upper back" || m === "Lower back" || m === "Back" ? "Back" : m);
/** True when a sore check-in name covers a program muscle group (either back region covers Back). */
export const soreCovers = (programMuscle, soreList) => (Array.isArray(soreList) ? soreList : []).some(m => m === programMuscle || (programMuscle === "Back" && (m === "Upper back" || m === "Lower back")));
/** Whole local days since the epoch: the gap between two workouts is counted in calendar days, not hours. */
const dayIndex = ms => { const d = new Date(ms); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
/** Hard work in the log: [{ day, muscles }] oldest first. A muscle was trained hard when one of its lifts had a completed
 *  set at 2 or fewer reps in reserve (or RPE 9+). Recovery sessions train nothing hard. */
function hardWork(sessions) {
  const out = [];
  for (const s of sessions || []) {
    if (!s || s.programName === "Recovery Session") continue;
    const at = new Date(s.date).getTime(), muscles = new Set();
    if (!Number.isFinite(at)) continue;
    for (const e of s.exercises || []) {
      if (!(e.sets || []).some(x => x?.completed && ((x.rir != null && x.rir <= 2) || (x.rpe != null && x.rpe >= 9)))) continue;
      for (const m of musclesOf(e.baseName || e.name)) muscles.add(m);
    }
    if (muscles.size) out.push({ day: dayIndex(at), muscles });
  }
  return out.sort((a, b) => a.day - b.day);
}
/** Days since `muscle` was last trained hard before `day` (1 = yesterday). Null when that was the same day or more than `within` days back. */
function gapSinceHard(hard, muscle, day, within = RECOVERY_MAX_DAYS) {
  let last = null;
  for (const h of hard) if (h.day < day && h.muscles.has(muscle)) last = h.day;
  return last != null && day - last <= within ? day - last : null;
}
export const RECOVERY_MAX_DAYS = 5, RECOVERY_WEEKS = 8, RECOVERY_CLEARS = 2;
/**
 * How long each muscle takes this player to recover, read from their own check-ins and nothing else.
 *  - A check-in that names a muscle as sore g days after its last hard work says g days were not enough.
 *  - A check-in g days after that says "Feeling fresh", or names other muscles only, says g days were enough.
 * Returns muscle → the longest gap in days (1 to RECOVERY_MAX_DAYS) it was still sore at, from the last RECOVERY_WEEKS
 * weeks. RECOVERY_CLEARS later check-ins that found it recovered at that gap or sooner bring the number down to under
 * the shortest of them. Training alone never puts a muscle here: the program already spaces its work, and a muscle is
 * held back only when the player has said the spacing was not enough.
 */
export function learnedRecovery(sessions, { now = Date.now(), weeks = RECOVERY_WEEKS } = {}) {
  const hard = hardWork(sessions), today = dayIndex(now), need = {}, clears = {};
  const days = new Map(); // one check-in a day: later workouts that day reuse the first one's answers
  for (const s of sessions || []) {
    const pre = s?.checkin?.pre, at = new Date(s?.date).getTime();
    if (!pre || !pre.sore || !Number.isFinite(at) || at > now) continue;
    const day = dayIndex(at);
    if (today - day > weeks * 7 || days.has(day)) continue;
    days.set(day, pre);
  }
  for (const day of [...days.keys()].sort((a, b) => a - b)) {
    const pre = days.get(day), named = soreMusclesOf(pre);
    if (musclesSore(pre) && !named.length) continue; // sore somewhere, nowhere named: says nothing about any one muscle
    for (const m of MUSCLES) {
      const gap = gapSinceHard(hard, soreGroup(m), day);
      if (gap == null) continue;
      if (named.includes(m)) { need[m] = Math.max(need[m] || 0, gap); clears[m] = []; }
      else if (need[m] && gap <= need[m]) {
        (clears[m] ||= []).push(gap);
        if (clears[m].length >= RECOVERY_CLEARS) { need[m] = Math.min(...clears[m]) - 1; clears[m] = []; if (need[m] < 1) delete need[m]; }
      }
    }
  }
  return need;
}
/** Muscles inside their own recovery time today: [{ muscle, days }] where `days` is the gap it was still sore at. */
export function recoveringMuscles(sessions, { now = Date.now() } = {}) {
  const need = learnedRecovery(sessions, { now }), hard = hardWork(sessions), today = dayIndex(now);
  return Object.keys(need).map(m => ({ muscle: m, days: need[m], gap: gapSinceHard(hard, m, today) })).filter(x => x.gap != null && x.gap <= x.days);
}
export const STRESS = [["low", "Low"], ["medium", "Medium"], ["high", "High"]];
export const EFFORT = [["easy", "Easy"], ["right", "About right"], ["hard", "Hard"], ["brutal", "Brutal"]];
export const PAIN = [["none", "No pain"], ["mild", "Mild ache"], ["sharp", "Sharp pain"]];
export const AFTER = [[1, "Drained"], [3, "OK"], [5, "Great"]];
export const AREAS = PAIN_AREAS;
/** The places "Joints sore" offers before a workout: the pain areas that are joints. */
export const JOINTS = Object.freeze(["Shoulder", "Elbow", "Wrist", "Hip", "Knee", "Ankle", "Neck", "Low back"]);
/**
 * "Anything going on today?" (7.65.0). Daniel: "select headache migraine dizzy sleepy sick and a variety of sick
 * conditions, to alter that days programming intelligently". Each condition has a tier; the highest selected tier
 * decides how the day changes (adviceFor, exerciseVerdict). The app never diagnoses anything: it only adjusts training.
 */
export const CONDITIONS = [
  ["headache", "Headache", "mild"],
  ["migraine", "Migraine", "moderate"],
  ["dizzy", "Dizzy", "severe"],
  ["sleepy", "Sleepy", "mild"],
  ["sick", "Sick", "moderate"],
  ["fever", "Fever", "severe"],
  ["nausea", "Nausea", "moderate"],
  ["congested", "Congested", "mild"],
  ["sore-throat", "Sore throat", "mild"],
  ["allergies", "Allergies", "mild"],
];
const CONDITION_TIER = Object.fromEntries(CONDITIONS.map(([id, , tier]) => [id, tier]));
/** The valid condition ids from anything, deduped and in catalog order. */
export const conditionsOf = v => CONDITIONS.map(c => c[0]).filter(id => Array.isArray(v) && v.includes(id));
/** Plain labels for the conditions on a "before" answer, in catalog order. */
export const conditionLabels = pre => conditionsOf(pre?.conditions).map(id => CONDITIONS.find(c => c[0] === id)[1]);
/** The tier that decides the day: "severe" beats "moderate" beats "mild"; null when nothing is selected. */
export function conditionTier(pre) {
  const cs = conditionsOf(pre?.conditions);
  if (!cs.length) return null;
  if (cs.some(id => CONDITION_TIER[id] === "severe")) return "severe";
  if (cs.some(id => CONDITION_TIER[id] === "moderate")) return "moderate";
  return "mild";
}

const has = (list, v) => list.some(x => x[0] === v);
const areasOf = v => [...new Set((Array.isArray(v) ? v : []).filter(a => AREAS.includes(a)))].slice(0, 8);
const musclesIn = v => [...new Set((Array.isArray(v) ? v : []).flatMap(a => (a === "Back" ? ["Upper back", "Lower back"] : [a])).filter(a => MUSCLES.includes(a)))].slice(0, 10);
/**
 * Sore muscles and sore joints are separate answers, and a check-in can give both, each with its own places.
 * Saved shape: `sore` is the worse of the two ("joints" over "muscles"), `areas` its places; when both are sore,
 * `soreMuscles: true` and `muscles` carry the muscle answer beside the joint one.
 */
export const jointsSore = pre => pre?.sore === "joints";
export const musclesSore = pre => pre?.sore === "muscles" || pre?.soreMuscles === true;
export const soreJointsOf = pre => (jointsSore(pre) && Array.isArray(pre.areas) ? pre.areas : []);
export const soreMusclesOf = pre => (pre?.sore === "muscles" ? (Array.isArray(pre.areas) ? pre.areas : []) : pre?.soreMuscles === true && Array.isArray(pre.muscles) ? pre.muscles : []);

/** The "before" answers, whitelisted: null when nothing was answered. */
export function normalizePre(x) {
  if (!x || typeof x !== "object") return null;
  const out = {};
  if (Number.isInteger(x.energy) && x.energy >= 1 && x.energy <= 5) out.energy = x.energy;
  if (has(SLEEP, x.sleep)) out.sleep = x.sleep;
  // The form sends soreKinds with a list for each kind; a saved check-in comes back in its saved shape.
  const kinds = new Set([...(Array.isArray(x.soreKinds) ? x.soreKinds : []), ...(x.sore === "muscles" || x.sore === "joints" ? [x.sore] : []), ...(x.soreMuscles === true ? ["muscles"] : [])]);
  const joints = areasOf(x.joints ?? (x.sore === "joints" ? x.areas : [])), muscles = musclesIn(x.muscles ?? (x.sore === "muscles" ? x.areas : []));
  if (kinds.has("joints")) {
    out.sore = "joints";
    if (joints.length) out.areas = joints;
    if (kinds.has("muscles")) { out.soreMuscles = true; if (muscles.length) out.muscles = muscles; }
  } else if (kinds.has("muscles")) {
    out.sore = "muscles";
    if (muscles.length) out.areas = muscles;
  } else if (x.sore === "none") out.sore = "none";
  if (has(STRESS, x.stress)) out.stress = x.stress;
  const conditions = conditionsOf(x.conditions);
  if (conditions.length) out.conditions = conditions;
  if (x.headacheLight === true && conditions.includes("headache")) out.headacheLight = true;
  if (Number.isFinite(x.trim) && x.trim > 0.5 && x.trim < 1) out.trim = Math.round(x.trim * 100) / 100; // loads were trimmed by this factor
  return Object.keys(out).some(k => k !== "trim") ? out : null;
}
/** The "after" answers, whitelisted: null when nothing was answered. */
export function normalizePost(x) {
  if (!x || typeof x !== "object") return null;
  const out = {};
  if (has(EFFORT, x.effort)) out.effort = x.effort;
  if (has(PAIN, x.pain)) out.pain = x.pain;
  if (out.pain && out.pain !== "none") { const a = areasOf(x.areas); if (a.length) out.areas = a; }
  if (Number.isInteger(x.energy) && AFTER.some(a => a[0] === x.energy)) out.energy = x.energy;
  if (typeof x.note === "string" && x.note.trim()) out.note = x.note.trim().slice(0, 200);
  return Object.keys(out).length ? out : null;
}
/** { pre, post } as saved on a session, or undefined when there is nothing to keep. */
export function normalizeCheckin(c) {
  if (!c || typeof c !== "object") return undefined;
  const pre = normalizePre(c.pre), post = normalizePost(c.post);
  return pre || post ? { ...(pre ? { pre } : {}), ...(post ? { post } : {}) } : undefined;
}

/** Local calendar day "YYYY-MM-DD" (same as calendar.mjs dayKey; kept here so this module stays dependency-free). */
export const localDay = ms => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
/** Any exercise actually done today: a completed set in the open workout, or in a session finished today. */
export function exercisesDoneToday(t, { now = Date.now() } = {}) {
  const done = w => (Array.isArray(w?.exercises) ? w.exercises : []).some(e => (Array.isArray(e?.sets) ? e.sets : []).some(s => s?.completed));
  if (done(t?.active)) return true;
  const today = localDay(now);
  return (Array.isArray(t?.sessions) ? t.sessions : []).some(s => s?.date && localDay(new Date(s.date).getTime()) === today && done(s));
}
/**
 * The "before" questions are asked once a day (7.41.0). Daniel: "it's asking me how i slept for my 2nd session of the day.
 * past the first session, the answers should just be saved and it should not ask questions again before the session".
 * A skip only sticks once exercises have been done (8.12.0). Daniel: "I pressed skip and now it's not popping up when I
 * go to start my workout. if the user had not done any exercises of a workout the questionnaire should come up again."
 * Returns what the day's first check-in said, or null when today has none yet (ask):
 *  - { pre }            answered today: reuse these answers (without the first workout's `trim`; each workout works out its own);
 *  - { skipped: true }  the questions were skipped today and exercises have been done since: don't ask again.
 * A skip with nothing done yet returns null, so the sheet comes up again at the next workout start.
 * Sources, newest first: `t.dayCheckin` ({ day, pre } | { day, skipped }, written when the sheet is answered or skipped), then a
 * session finished today that carries `checkin.pre` (covers a workout synced from another device or saved before 7.41.0).
 */
export function dayCheckin(t, { now = Date.now() } = {}) {
  const today = localDay(now), saved = t?.dayCheckin;
  const strip = p => { const pre = normalizePre(p); if (pre) delete pre.trim; return pre; };
  if (saved && saved.day === today) {
    const pre = strip(saved.pre);
    if (pre) return { pre };
    if (saved.skipped && exercisesDoneToday(t, { now })) return { skipped: true };
  }
  const sessions = Array.isArray(t?.sessions) ? t.sessions : [];
  const hit = sessions.filter(s => s?.checkin?.pre && s.date && localDay(new Date(s.date).getTime()) === today).sort((a, b) => new Date(a.date) - new Date(b.date))[0];
  const pre = hit ? strip(hit.checkin.pre) : null;
  return pre ? { pre } : null;
}
/** What to keep on the player after the sheet: the day and the answers (or that they were skipped). */
export function rememberDay(pre, { now = Date.now() } = {}) {
  const p = normalizePre(pre); if (p) delete p.trim;
  return p ? { day: localDay(now), pre: p } : { day: localDay(now), skipped: true };
}

const SLEEP_SCORE = { lt5: 0.1, "5-6": 0.55, "7-8": 1, "9+": 1 }, SORE_SCORE = { none: 1, muscles: 0.6, joints: 0.3 }, STRESS_SCORE = { low: 1, medium: 0.6, high: 0.2 };
/** Readiness 0 to 100 from whatever was answered (energy counts most), or null when nothing was. */
export function readiness(pre) {
  if (!pre) return null;
  const parts = [[0.4, pre.energy != null ? (pre.energy - 1) / 4 : null], [0.25, SLEEP_SCORE[pre.sleep]], [0.2, SORE_SCORE[pre.sore]], [0.15, STRESS_SCORE[pre.stress]]].filter(p => p[1] != null);
  if (!parts.length) return null;
  return Math.round(100 * parts.reduce((s, [w, v]) => s + w * v, 0) / parts.reduce((s, [w]) => s + w, 0));
}
/**
 * What today's readiness means for the workout. Low scores trim planned loads and add a rep in reserve; they never skip
 * anything and the player can change every number. { score, level: "good"|"ok"|"low", factor, rirAdd, text }
 * With conditions selected (7.65.0) the day changes by tier and the result also carries
 * { mode: "trim"|"light"|"rest", tier, conditions, rirFloor, headBelowHeart }:
 *  - mild (sleepy, headache, congested, sore throat, allergies): loads trimmed further than readiness alone (10% for
 *    one, a little more for each extra, 20% at most), at least 2 more reps in reserve and never fewer than 3 left,
 *    so top-end intensity is capped. Headache also takes head-below-heart moves out (exerciseVerdict).
 *  - moderate (migraine, sick, nausea): light work only. Heavy compounds, power work, metcons and hard intervals are
 *    skipped for today (exerciseVerdict); what stays is trimmed 40% with at least 4 reps in reserve.
 *  - severe (fever, dizzy): rest is the recommendation. Only very light movement (walk, mobility) stays in.
 * No conditions selected: exactly the readiness advice, unchanged.
 */
export function adviceFor(pre) {
  const tier = conditionTier(pre);
  if (!tier) return readinessAdvice(pre);
  const base = readinessAdvice(pre), conditions = conditionsOf(pre.conditions);
  const names = conditionLabels(pre).map(s => s.toLowerCase());
  const named = names.length > 2 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names.join(" and ");
  const headBelowHeart = conditions.includes("headache") || conditions.includes("migraine");
  const common = { score: base?.score ?? null, level: base?.level ?? (tier === "mild" ? "ok" : "low"), tier, conditions, headBelowHeart };
  if (tier === "mild") {
    const factor = Math.min(base?.factor ?? 1, Math.max(0.8, 0.9 - 0.025 * (conditions.length - 1)));
    return { ...common, mode: "trim", factor, rirAdd: Math.max(base?.rirAdd ?? 0, 2), rirFloor: 3,
      text: `${cap(named)} today: loads are trimmed ${Math.round((1 - factor) * 100)}% and every set should end with at least 3 reps in reserve.${headBelowHeart ? " Anything with your head below your heart is skipped for today." : ""} Keep it smooth, and stop if it gets worse.` };
  }
  if (tier === "moderate") {
    return { ...common, mode: "light", factor: Math.min(base?.factor ?? 1, 0.6), rirAdd: Math.max(base?.rirAdd ?? 0, 2), rirFloor: 4,
      text: `${cap(named)} today: today is light work only — zone 2, mobility and easy technique. Heavy lifts, hard intervals and max efforts are skipped for today${headBelowHeart ? ", and so is anything with your head below your heart" : ""}. Tomorrow goes back to your normal program. This is not medical advice; if it doesn't settle, see a clinician.` };
  }
  return { ...common, mode: "rest", factor: 0.5, rirAdd: Math.max(base?.rirAdd ?? 0, 2), rirFloor: 5,
    text: `${cap(named)} today: rest is the workout. If you move at all, keep it to an easy walk and gentle mobility — everything harder is skipped for today. Tomorrow goes back to your normal program. This is not medical advice; a fever or dizziness that doesn't settle needs a clinician.` };
}
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
/** Moves that put the head below the heart: out for the day when headache or migraine is selected. */
const HEAD_BELOW_HEART = /handstand|headstand|pike|inverted|downward|toe touch|good morning|jefferson|windmill|neck bridge/i;
export const headBelowHeart = name => HEAD_BELOW_HEART.test(String(name || ""));
/** Horizontal, supine, or prone positions that elevate cranial pressure during a headache or migraine. */
const HORIZONTAL_MOVE = /\b((bench|floor|decline|incline|flat)\s+(barbell\s+|dumbbell\s+|machine\s+|neutral-grip\s+)?press|chest press|skull ?crushers?|push-?ups?|ring dips?|weighted dips?|planks?|side planks?|burpees?|mountain climbers?|glute bridges?|hip thrusts?|dead bugs?|bird dogs?|superman|flutter kicks?|sit-?ups?|crunches?|ab wheel|roll ?outs?|nordic|lying\b|chest-supported|pec deck|pull-?overs?|chest fl(y|ye|yes|ies))\b/i;
const UPRIGHT_EXCEPT = /\b(shoulder press|overhead press|military press|arnold|seated.*curl|standing.*curl|landmine press)\b/i;
export const isHorizontalMove = name => {
  const s = String(name || "");
  return HORIZONTAL_MOVE.test(s) && !UPRIGHT_EXCEPT.test(s);
};
/** False when today's headache or migraine rules out this exercise (inverted always; horizontal unless headacheLight). */
export function headSafeMove(name, pre) {
  const cs = conditionsOf(pre?.conditions);
  const hasHeadache = cs.includes("headache"), hasMigraine = cs.includes("migraine");
  if (!hasHeadache && !hasMigraine) return true;
  if (headBelowHeart(name)) return false;
  if (hasMigraine) return !isHorizontalMove(name);
  return pre?.headacheLight === true ? true : !isHorizontalMove(name);
}
/** Plain-words explanation for swap sheets when headache or migraine filtering is active. */
export function headacheBlockedReason(pre) {
  const cs = conditionsOf(pre?.conditions);
  if (cs.includes("migraine")) return "Inverted and flat/horizontal moves are hidden today because you logged a migraine.";
  if (cs.includes("headache")) {
    return pre?.headacheLight === true
      ? "Inverted moves are hidden today for your headache. Flat/horizontal moves are shown because you marked the pain as very light."
      : "Inverted and flat/horizontal moves are hidden today because you logged a headache.";
  }
  return "";
}
/**
 * What happens to one exercise on a condition day: "keep" (trimmed by the advice factor) or "skip" (folded away for
 * today, undoable, not counted). No conditions, or a mild day without headache: everything stays.
 *  - rest (fever, dizzy): only very light movement stays — walk, mobility, balance, stability.
 *  - light (migraine, sick, nausea): no heavy compounds, power work, metcons or hard intervals, and no ramp-up sets
 *    for lifts that are out; zone 2, mobility, warm-ups and light technique stay.
 *  - headache or migraine at any tier: nothing head-below-heart.
 */
export function exerciseVerdict(e, advice) {
  if (!e || !advice?.mode) return "keep";
  if (advice.headBelowHeart && headBelowHeart(e.name)) return "skip";
  const kind = e.kind || "lift";
  if (advice.mode === "rest") return ["walk", "mobility", "balance", "stability"].includes(kind) ? "keep" : "skip";
  if (advice.mode === "light") {
    if (["power", "metcon", "intervals"].includes(kind)) return "skip";
    if (kind === "lift" && e.mechanic === "compound") return "skip";
    if (kind === "warmup" && /ramp-up sets/i.test(e.name || "")) return "skip";
  }
  return "keep";
}
function readinessAdvice(pre) {
  const score = readiness(pre);
  if (score == null) return null;
  if (score >= 70) return { score, level: "good", factor: 1, rirAdd: 0, text: `Readiness ${score}/100: you're good to go. Train as planned.` };
  const joints = jointsSore(pre) ? ` Go easy on the sore ${pre.areas?.length ? pre.areas.join(" and ").toLowerCase() : "joints"}; skip anything that hurts.` : "";
  if (score >= 45) return { score, level: "ok", factor: 0.95, rirAdd: 1, text: `Readiness ${score}/100: a bit run down. Loads are trimmed 5% and every set should end with one more rep in reserve.${joints}` };
  return { score, level: "low", factor: 0.9, rirAdd: 1, text: `Readiness ${score}/100: you're running low. Loads are trimmed 10%. Keep it smooth, stop sets early, or swap in a Recovery Session.${joints}` };
}

/**
 * The backend's progression call from the last workout's effort answer, applied once to the next programmed
 * workout. Brutal → loads 5% lighter and one more rep in reserve. Easy → loads 2.5% heavier and one rep closer
 * to failure (never closer than `floorRir`). Anything in between changes nothing.
 * Returns { id, factor, rirAdd, text } or null. `used` is the session already acted on.
 */
export function nextAdvice(sessions, { now = Date.now(), used = null } = {}) {
  const last = withCheckin(sessions).find(s => s.checkin.post?.effort);
  if (!last || last.id === used || now - new Date(last.date).getTime() > 10 * 864e5) return null;
  const { effort } = last.checkin.post;
  if (effort === "brutal")
    return { id: last.id, factor: 0.95, rirAdd: 1, text: "Last workout felt brutal: loads start 5% lighter today and every set should end with one more rep in reserve." };
  if (effort === "easy")
    return { id: last.id, factor: 1.025, rirAdd: -1, text: "Last one felt easy: loads start 2.5% heavier and each set can finish one rep closer to failure. Back off if form slips." };
  return null;
}
/** Two or more trims at once: the most cautious of each (lowest load, most reps in reserve). One trim alone comes back as it is. */
export const combineTrims = list => {
  const t = list.filter(Boolean);
  return t.length <= 1 ? (t[0] || null) : { factor: Math.min(...t.map(x => x.factor)), rirAdd: Math.max(...t.map(x => x.rirAdd)) };
};

/**
 * Everything the player told the app before the first set, as one adjustment for the day: a break, how the last workout felt,
 * a skipped day and today's check-in. Signals that ask for less never add up: the most cautious load and the most reps in
 * reserve win. A push ("the last one felt easy") stands only when nothing asks for less, so a tired day never starts heavier.
 * Returns { kind: "ease" | "push", factor, rirAdd, mode, advice, reasons, setAside } or null when the day is trained as planned.
 */
export function dayAdjust({ away = null, feedback = null, skipTrim = null, pre = null } = {}) {
  const advice = pre ? adviceFor(pre) : null;
  const tells = !!advice && (!!advice.mode || advice.factor < 1 || advice.rirAdd > 0 || pre.sore === "joints" || pre.sore === "muscles" || pre.stress === "high");
  const eases = [away && { ...away, why: "away" }, feedback?.factor < 1 && { ...feedback, why: "brutal" }, skipTrim && { ...skipTrim, why: "skip" },
    tells && { factor: advice.factor ?? 1, rirAdd: advice.rirAdd || 0, why: "checkin" }].filter(Boolean);
  const push = feedback?.factor > 1 ? feedback : null;
  if (!eases.length) return push ? { kind: "push", factor: push.factor, rirAdd: push.rirAdd || 0, mode: null, advice: null, reasons: ["easy"], setAside: null } : null;
  const factor = Math.min(...eases.map(e => e.factor ?? 1)), rirAdd = Math.max(...eases.map(e => e.rirAdd || 0));
  // The whole day is eased for a reason that covers the whole body. A sore joint or a named sore muscle on a day the
  // readiness number calls fine changes only the lifts that use it.
  const wholeDay = factor < 1 || rirAdd > 0 || !!advice?.mode || eases.some(e => e.why !== "checkin") || pre?.stress === "high" || (musclesSore(pre) && !soreMusclesOf(pre).length);
  return { kind: "ease", factor, rirAdd, mode: advice?.mode || null, wholeDay,
    advice: tells ? advice : null, reasons: eases.map(e => e.why), setAside: push ? "easy" : null };
}
const WHY_EASED = { away: "back from a break", brutal: "the last workout felt brutal", skip: "a day was skipped" };
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/**
 * The one line at the top of the workout: why the day changed and what was changed, counted from what was really done to
 * the lifts ({ skipped, stepped, trimmedSets, cardio }). A check-in for an illness keeps its own guidance in front.
 */
export function dayAdjustText(adj, did = {}) {
  if (!adj) return "";
  if (adj.kind === "push") return did.stepped || did.reps
    ? "Last one felt easy: today's lifts start one step heavier or one rep longer, and each set can finish one rep closer to failure. Back off if form slips."
    : "Last one felt easy: each set can finish one rep closer to failure today. Back off if form slips.";
  const why = adj.reasons.map(r => (r === "checkin" ? (adj.advice?.score != null ? `readiness ${adj.advice.score}/100` : "today's check-in") : WHY_EASED[r]));
  const bits = [];
  if (adj.wholeDay === false) {
    const local = [];
    if (did.skipped) local.push(`${count(did.skipped, "item")} left out`);
    if (did.stepped) local.push(`${count(did.stepped, "lift")} one step lighter`);
    if (did.trimmedSets) local.push(`a set off ${count(did.trimmedSets, "lift")}`);
    if (did.cardio) local.push("cardio shortened");
    const push = adj.setAside ? " The step up from last time's easy workout waits for a better day." : "";
    return local.length ? `Eased around what is sore: ${local.join(", ")}. Everything else is trained as planned.${push}`
      : `Nothing in this workout loads what is sore, so it is trained as planned.${push}`;
  }
  if (did.skipped) bits.push(`${count(did.skipped, "item")} left out`);
  if (did.stepped) bits.push(`${count(did.stepped, "lift")} one step lighter`);
  if (did.trimmedSets) bits.push(`a set off ${count(did.trimmedSets, "lift")}`);
  if (did.cardio) bits.push("cardio shortened");
  bits.push("more reps in reserve on every set");
  const lead = adj.mode && adj.advice?.text ? `${adj.advice.text} ` : "";
  return `${lead}Eased for today (${why.join(", ")}): ${bits.join(", ")}.${adj.setAside ? " The step up from last time's easy workout waits for a better day." : ""}`;
}

/**
 * The note for a day that changed only because of a muscle: one still inside the recovery time the player's check-ins
 * showed, or one with muscle pain logged in the last days. `r` is strategicAdjust's result. "" when no lift changed.
 */
export function muscleNote(r) {
  const n = new Set([...(r?.steppedDown || []), ...(r?.trimmedSets || []), ...(r?.heldWeight || [])]).size + (r?.skipped || []).length;
  if (!r || !n) return "";
  const list = xs => xs.join(" and ").toLowerCase(), parts = [];
  if (r.guarded?.length) parts.push(`pain was logged in your ${list(r.guarded)} in the last days`);
  if (r.recovering?.length) parts.push(`your ${list(r.recovering.map(x => x.muscle))} ${r.recovering.length === 1 && !/s$/.test(r.recovering[0].muscle) ? "has" : "have"} still been sore ${r.recovering[0].days === 1 ? "the day" : `${r.recovering[0].days} days`} after hard work`);
  return `Lighter on ${count(n, "lift")} today: ${parts.join(", and ")}. Everything else is trained as planned.${r.recovering?.length ? " Two check-ins that say fresh at that gap turn this off." : ""}`;
}

const EFFORT_RANK = { easy: 1, right: 2, hard: 3, brutal: 4 };
const withCheckin = sessions => (sessions || []).filter(s => s?.checkin && (s.checkin.pre || s.checkin.post)).sort((a, b) => new Date(b.date) - new Date(a.date));
/** Averages over the last `days` days of check-ins, for the Progress card. */
export function summarize(sessions, { now = Date.now(), days = 28 } = {}) {
  const list = withCheckin(sessions).filter(s => now - new Date(s.date).getTime() <= days * 864e5);
  const avg = xs => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const ready = list.map(s => readiness(s.checkin.pre)).filter(x => x != null);
  const effort = list.map(s => EFFORT_RANK[s.checkin.post?.effort]).filter(Boolean);
  const energy = list.map(s => s.checkin.post?.energy).filter(Boolean);
  const areas = {};
  for (const s of list) {
    const set = new Set([...(s.checkin.pre?.areas || []), ...(s.checkin.post?.pain && s.checkin.post.pain !== "none" ? s.checkin.post.areas || [] : [])]);
    for (const a of set) areas[a] = (areas[a] || 0) + 1;
  }
  const rough = list.filter(s => conditionsOf(s.checkin.pre?.conditions).length).length;
  const e = avg(effort);
  return { n: list.length, readiness: ready.length ? Math.round(avg(ready)) : null, readinessSeries: list.slice(0, 12).reverse().map(s => readiness(s.checkin.pre)),
    effort: e, effortLabel: e == null ? null : EFFORT[Math.min(3, Math.max(0, Math.round(e) - 1))][1], energyAfter: energy.length ? Math.round(avg(energy) * 10) / 10 : null,
    areas: Object.entries(areas).sort((a, b) => b[1] - a[1]).map(([area, n]) => ({ area, n })), rough };
}
/** Newest check-in session id, so a deload offer is only shown once per rough streak. */
export const deloadHead = sessions => withCheckin(sessions)[0]?.id || null;
/** How far a saved workout fell short of its plan: the share of its working sets that ended under the bottom of the lift's
 *  rep range. null when there is too little to judge (fewer than four such sets). */
export function shortfall(session) {
  let sets = 0, short = 0;
  for (const e of session?.exercises || []) {
    const lo = Number(e.targetRepMin);
    if (!(lo > 0) || e.ramp || e.skipped || e.kind === "warmup" || (e.kind && e.kind !== "lift")) continue;
    for (const x of e.sets || []) { if (x.completed === false || !(Number(x.reps) > 0)) continue; sets++; if (Number(x.reps) < lo) short++; }
  }
  return sets >= 4 ? short / sets : null;
}
/** The share of sets under the rep range that marks a workout as one that went badly. */
export const SHORT_WORKOUT = 0.4;
/**
 * Early-deload trigger: three workouts in a row went poorly, none older than the last automatic deload. What the player did
 * counts as much as what they said: "missed" when each of the last three programmed workouts left two sets in five or more
 * under the rep range; "hard" when the last three check-ins were all rated hard or brutal; "tired" when all three started
 * run down (readiness under 50). Returns "missed" | "hard" | "tired" | null.
 */
export function deloadDue(sessions, since = 0) {
  const after = s => new Date(s.date).getTime() > since;
  const lifted = [...(sessions || [])].filter(s => Number.isInteger(s.dayIndex) && !s.deload && after(s)).sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 3);
  if (lifted.length === 3 && lifted.every(s => (shortfall(s) ?? 0) >= SHORT_WORKOUT)) return "missed";
  const list = withCheckin(sessions).filter(after).slice(0, 3);
  if (list.length < 3) return null;
  if (list.every(s => ["hard", "brutal"].includes(s.checkin.post?.effort))) return "hard";
  if (list.every(s => (readiness(s.checkin.pre) ?? 100) < 50)) return "tired";
  return null;
}
/** Why the deload came early, in the player's words. */
export const deloadWhy = reason => (reason === "missed" ? "Three workouts in a row fell short of the planned reps" : reason === "tired" ? "Three workouts in a row started run down" : "Three rough ones in a row");
/** Plain-words notes for the Program page from the most recent check-ins. Each: { id, tone: "warn"|"info", text }. */
export function flags(sessions) {
  const list = withCheckin(sessions), last = list.slice(0, 5), out = [];
  const sharp = list.slice(0, 2).find(s => s.checkin.post?.pain === "sharp");
  if (sharp) out.push({ id: "sharp", tone: "warn", text: `You reported sharp pain${sharp.checkin.post.areas?.length ? ` in your ${sharp.checkin.post.areas.join(" and ").toLowerCase()}` : ""} after a recent workout. Stop any movement that hurts, log it on that lift so your program swaps it out, and have a clinician look at it if it doesn't settle.` });
  const tally = {};
  for (const s of last) for (const a of new Set([...(s.checkin.pre?.areas || []), ...(s.checkin.post?.pain && s.checkin.post.pain !== "none" ? s.checkin.post.areas || [] : [])])) tally[a] = (tally[a] || 0) + 1;
  const [area, n] = Object.entries(tally).sort((a, b) => b[1] - a[1])[0] || [];
  if (n >= 3 && last.length >= 3) out.push({ id: "area", tone: "warn", text: `Your ${area.toLowerCase()} has been sore or achy in ${n} of your last ${last.length} workouts. A lighter week usually helps, and a clinician can tell you what is safe to train.` });
  const three = list.slice(0, 3);
  if (three.length === 3 && three.every(s => ["hard", "brutal"].includes(s.checkin.post?.effort))) out.push({ id: "hard", tone: "warn", text: "Your last 3 workouts felt hard or brutal. Take an easier week or a deload before pushing again." });
  else if (three.length === 3 && three.every(s => s.checkin.post?.effort === "easy")) out.push({ id: "easy", tone: "info", text: "Your last 3 workouts felt easy. You can push harder: add load where your sets finish with reps to spare, or step up your goal level." });
  if (three.length === 3 && three.every(s => (readiness(s.checkin.pre) ?? 100) < 50)) out.push({ id: "tired", tone: "warn", text: "You've started 3 workouts in a row feeling run down. Sleep, food and stress count as much as another hard session." });
  return out;
}

/** The check-in as short lines for the summary and the workout detail. */
export function describe(c) {
  const out = [];
  const lab = (list, v) => (list.find(x => x[0] === v) || [])[1] ?? (list.find(x => x[0] === v) || [])[2];
  if (c?.pre) {
    const p = c.pre, bits = [];
    if (p.energy) bits.push(`energy ${ENERGY[p.energy - 1][2].toLowerCase()}`);
    if (p.sleep) bits.push(`slept ${lab(SLEEP, p.sleep).toLowerCase()}`);
    if (p.sore) bits.push(p.sore === "none" ? "felt fresh" : `${p.sore} sore${p.areas?.length ? ` (${p.areas.join(", ").toLowerCase()})` : ""}`);
    if (jointsSore(p) && musclesSore(p)) bits.push(`muscles sore${soreMusclesOf(p).length ? ` (${soreMusclesOf(p).join(", ").toLowerCase()})` : ""}`);
    if (p.stress) bits.push(`${p.stress} stress`);
    const cond = conditionLabels(p);
    if (cond.length) bits.push(`feeling ${cond.map(s => s.toLowerCase()).join(", ")}`);
    const r = readiness(p);
    out.push(`Before: ${bits.join(", ")}${r != null ? `. Readiness ${r}/100.` : "."}`);
  }
  if (c?.post) {
    const p = c.post, bits = [];
    if (p.effort) bits.push(`felt ${lab(EFFORT, p.effort).toLowerCase()}`);
    if (p.pain) bits.push(p.pain === "none" ? "no pain" : `${lab(PAIN, p.pain).toLowerCase()}${p.areas?.length ? ` (${p.areas.join(", ").toLowerCase()})` : ""}`);
    if (p.energy) bits.push(`energy after: ${lab(AFTER, p.energy).toLowerCase()}`);
    out.push(`After: ${bits.join(", ")}.${p.note ? ` “${p.note}”` : ""}`);
  }
  return out;
}

// ---------- Strategic day-of autoregulation (replaces blind % weight multipliers) ----------
const toOwnedLb = (list, weightsUnit) => (Array.isArray(list) ? list : [])
  .map(Number).filter(n => Number.isFinite(n) && n > 0)
  .map(n => (weightsUnit === "kg" ? n * 2.20462 : n))
  .sort((a, b) => a - b);

/** Discrete owned-weight step (never produces an unowned dumbbell/kettlebell like 35 lb via % multiplication). */
export function stepOwnedWeight(weightLb, deltaSteps, { implement = null, ownedWeights = null, weightsUnit = "lb", unit = "lb", roundFallback = null } = {}) {
  const w = Number(weightLb) || 0;
  if (!(w > 0)) return w;
  const fixed = toOwnedLb(ownedWeights, weightsUnit);
  if (fixed.length && implement !== "barbell") {
    const idx = fixed.reduce((best, x, i) => (Math.abs(x - w) < Math.abs(fixed[best] - w) ? i : best), 0);
    const nextIdx = Math.max(0, Math.min(fixed.length - 1, idx + deltaSteps));
    // If deltaSteps < 0 and snapped weight was already strictly below w (e.g., snapping an unowned weight), keep it.
    if (deltaSteps < 0 && fixed[idx] < w - 0.01 && deltaSteps === -1) return Math.round(fixed[idx] * 100) / 100;
    if (deltaSteps > 0 && fixed[idx] > w + 0.01 && deltaSteps === 1) return Math.round(fixed[idx] * 100) / 100;
    return Math.round(fixed[nextIdx] * 100) / 100;
  }
  const stepLb = unit === "kg" ? 2.5 * 2.20462 : (implement === "dumbbell" || implement === "kettlebell" ? 5 : 5);
  const raw = Math.max(stepLb, w + deltaSteps * stepLb);
  return typeof roundFallback === "function" ? roundFallback(raw, unit, implement || "barbell") : Math.round(raw * 10) / 10;
}

const isRecoveryKind = k => ["walk", "mobility", "balance", "stability", "rehab"].includes(k);
const isHardCardio = k => ["power", "metcon", "intervals"].includes(k);
const isCompoundLift = e => e?.mechanic === "compound" || (e?.kind === "lift" && /\b(squat|deadlift|bench press|overhead press|barbell row|pull-?up|chin-?up|dip|clean|snatch|jerk|thruster|lunge|hip thrust)\b/i.test(e?.name || ""));
const appendNote = (e, msg) => { if (msg && !String(e.coachNote || "").includes(msg)) e.coachNote = [e.coachNote, msg].filter(Boolean).join(" ").trim(); };

/**
 * Strategically adapts today's exercises to the user's check-in response instead of running a blind
 * percentage multiplier across all weights. Decides per exercise what to keep, reduce in volume (sets),
 * strip of failure intensifiers, step down discretely (owned weights only), or skip for today.
 */
export function strategicAdjust(exercises, pre, { advice = null, ownedFor = null, weightsUnit = "lb", unit = "lb", flagsOf = () => [], roundFallback = null, sessions = [], painMuscles = [], now = Date.now() } = {}) {
  const list = Array.isArray(exercises) ? exercises : [];
  const res = { skipped: [], trimmedSets: [], trimmedCardio: [], heldWeight: [], steppedDown: [], strippedIntensifiers: [], keptUntouched: 0, summary: "", guarded: [], recovering: [] };
  const adv = advice || adviceFor(pre) || {};

  const score = adv.score ?? readiness(pre);
  const energy = pre?.energy ?? null;
  const sleep = pre?.sleep ?? null;
  const sore = pre?.sore ?? "none";
  const soreAreas = soreJointsOf(pre);
  // Muscles held back today: the ones named sore in the check-in, and the ones with muscle pain logged in the last days.
  const soreMusclesHit = [...new Set([...soreMusclesOf(pre), ...painMuscles])];
  // Muscles inside the recovery time the player's own check-ins showed. "Feeling fresh" today is the newer answer and wins.
  const recovering = pre?.sore === "none" ? [] : recoveringMuscles(sessions, { now });
  const memHard = recovering.map(x => x.muscle);
  const highStress = pre?.stress === "high";
  // Tired is what the readiness number says, so a day is never trimmed for an answer the number called fine.
  const tired = score != null && score < 70;
  const wiped = (energy === 1 && sleep === "lt5") || (score != null && score < 30);
  const soreMuscles = musclesSore(pre);
  const mode = adv.mode || null;
  // A reason that covers the whole body changes every lift. A sore joint, a named muscle or a muscle still recovering
  // changes only the lifts that use it.
  const wholeDay = !!mode || tired || highStress || (soreMuscles && !soreMusclesOf(pre).length);
  const needEase = wholeDay || soreAreas.length > 0 || soreMusclesHit.length > 0 || memHard.length > 0;
  res.guarded = soreMusclesHit; res.recovering = recovering;
  if (!needEase) { res.summary = adv.text || "Ready to go: train as planned."; return res; }

  const owned = e => (typeof ownedFor === "function" ? ownedFor(e.implement) : null);
  const snapIfUnowned = e => {
    const ow = toOwnedLb(owned(e), weightsUnit);
    if (!ow.length || e.implement === "barbell") return;
    for (const s of e.sets || []) {
      if (s.completed || !(s.weight > 0)) continue;
      if (!ow.some(x => Math.abs(x - s.weight) <= 0.5)) {
        const under = ow.filter(x => x <= s.weight + 0.01);
        s.weight = Math.round((under.length ? Math.max(...under) : ow[0]) * 100) / 100;
      }
    }
  };
  const dropOneSet = e => {
    const open = (e.sets || []).filter(s => !s.completed);
    if ((e.sets || []).length >= 3 && open.length >= 2) {
      const idx = e.sets.map((s, i) => (!s.completed ? i : -1)).filter(i => i >= 0).pop();
      if (idx >= 0) { e.sets.splice(idx, 1); e.targetSets = e.sets.length; if (Number.isFinite(e.sets0)) e.sets0 = Math.max(0, e.sets.length); return true; }
    }
    return false;
  };
  const skipEx = (e, reason) => {
    if (e.skipped || (e.sets || []).some(s => s.completed)) return false;
    e.skipped = true; e.skipReason = "conditions"; e.closed = true;
    appendNote(e, reason);
    res.skipped.push(e.name);
    return true;
  };
  const addRir = (e, add, floor = 0) => {
    const prev = e.targetRir != null ? e.targetRir : 2;
    const next = Math.min(5, Math.max(prev + add, floor));
    if (next !== prev) e.targetRir = next;
  };
  const trimCardioBlock = (e, { half = false, maxRpe = 5, label = "low energy" } = {}) => {
    const isWalk = /\bwalk\b/i.test(e.name || "");
    const open = (e.sets || []).filter(s => !s.completed);
    const oldSecs = Math.max(0, ...(open.map(s => Number(s.durationSecs) || 0)), Number(e.targetSeconds) || 0, (Number(e.minutes) || 0) * 60);
    const prevRpe = Number(e.effort) || 0;
    if (oldSecs >= 600 && !(isWalk && !half && oldSecs <= 1200)) {
      const targetMin = oldSecs / 60 * (half ? 0.5 : 0.72);
      const nextMin = Math.max(10, targetMin >= 15 ? Math.round(targetMin / 5) * 5 : Math.round(targetMin));
      const nextSecs = Math.min(oldSecs, nextMin * 60);
      if (nextSecs < oldSecs) {
        for (const s of open) if (Number(s.durationSecs) >= 600) s.durationSecs = nextSecs;
        if (Number(e.targetSeconds) >= 600) e.targetSeconds = nextSecs;
        if (Number(e.minutes) >= 10) e.minutes = nextMin;
        const nextRpe = prevRpe > 0 ? Math.min(prevRpe, maxRpe) : maxRpe;
        e.effort = nextRpe;
        for (const s of open) if (s.rpe != null) s.rpe = Math.min(s.rpe, nextRpe);
        const fromMin = Math.round(oldSecs / 60);
        appendNote(e, half
          ? `Very tired today (${label}): shortened cardio from ${fromMin} to ${nextMin} min at an easy recovery pace (RPE ${nextRpe}). Stop early if drained.`
          : `Adjusted (${label}): shortened cardio from ${fromMin} to ${nextMin} min at an easier pace (RPE ${nextRpe}).`);
        res.trimmedCardio.push(e.name);
        return true;
      }
    }
    if (prevRpe > maxRpe) {
      e.effort = maxRpe;
      for (const s of open) if (s.rpe != null) s.rpe = Math.min(s.rpe, maxRpe);
      appendNote(e, `Adjusted (${label}): kept pace easy (RPE ${maxRpe}).`);
      res.trimmedCardio.push(e.name);
      return true;
    }
    return false;
  };
  const whyLabel = mode === "light" ? "sick/light day"
    : mode === "mild" || mode === "trim" ? "feeling under the weather"
    : wiped ? "very low energy"
    : tired ? "low energy"
    : soreMuscles ? "sore muscles"
    : highStress ? "high stress"
    : "recovery";

  // When truly wiped, drop the single lowest-ROI final isolation lift if enough main lifts remain.
  const openIsolations = list.filter(e => !e.skipped && !e.ramp && (e.kind === "lift" || !e.kind) && !isCompoundLift(e) && !(e.sets || []).some(s => s.completed));
  const openLifts = list.filter(e => !e.skipped && !e.ramp && (e.kind === "lift" || !e.kind));
  const dropIso = wiped && !mode && openLifts.length >= 3 && openIsolations.length ? openIsolations.at(-1) : null;

  for (const e of list) {
    if (e.skipped || (e.sets || []).some(s => s.completed)) continue;
    if (e.ramp) continue; // handled after target lifts so it mirrors skipped/adjusted lifts
    const kind = e.kind || "lift";
    const name = e.baseName || e.name;

    if (!headSafeMove(name, pre)) {
      skipEx(e, headBelowHeart(name) ? "Skipped today: keeps your head above your heart." : "Skipped today: avoids flat/horizontal strain with a headache.");
      continue;
    }
    if (mode === "rest") {
      if (!isRecoveryKind(kind)) skipEx(e, "Skipped today: rest is the priority.");
      else res.keptUntouched++;
      continue;
    }
    if (mode === "light") {
      if (isHardCardio(kind) || (kind === "lift" && isCompoundLift(e))) {
        skipEx(e, "Skipped today: keeping the session light.");
        continue;
      }
      if (kind === "lift") {
        if (e.protocol === "myo" || e.protocol === "restpause") { delete e.protocol; res.strippedIntensifiers.push(e.name); }
        while ((e.sets || []).length > 2 && dropOneSet(e)) res.trimmedSets.push(e.name);
        let moved = false;
        for (const s of e.sets || []) if (!s.completed && s.weight > 0) {
          const next = stepOwnedWeight(s.weight, -1, { implement: e.implement, ownedWeights: owned(e), weightsUnit, unit, roundFallback });
          if (Math.abs(next - s.weight) > 0.01) { s.weight = next; moved = true; }
        }
        addRir(e, 2, adv.rirFloor || 4);
        appendNote(e, moved ? "Light day: eased down one owned step, capped at 2 sets." : "Light day: kept easy, capped at 2 sets.");
        if (moved) res.steppedDown.push(e.name); else res.heldWeight.push(e.name);
      } else {
        res.keptUntouched++;
      }
      continue;
    }
    if (isRecoveryKind(kind) || kind === "warmup") {
      res.keptUntouched++;
      continue;
    }
    if (kind === "cardio") {
      const jointCardioHit = soreAreas.length > 0 && flagsOf(name).some(f => soreAreas.includes(f));
      if (jointCardioHit && (wiped || energy === 1)) {
        skipEx(e, `Skipped today: protects your sore ${soreAreas.join(" and ").toLowerCase()}.`);
      } else if (wiped) {
        if (!trimCardioBlock(e, { half: true, maxRpe: 4, label: whyLabel })) res.keptUntouched++;
      } else if (tired || mode === "trim" || (highStress && (Number(e.effort) || 0) >= 7) || jointCardioHit) {
        if (!trimCardioBlock(e, { half: false, maxRpe: 5, label: jointCardioHit ? `sore ${soreAreas.join("/").toLowerCase()}` : whyLabel })) res.keptUntouched++;
      } else {
        res.keptUntouched++;
      }
      continue;
    }

    const jointHit = soreAreas.length > 0 && flagsOf(name).some(f => soreAreas.includes(f));
    // Tender from two days ago counts the same as a sore joint today: the muscle's lifts are protected, not repeated into.
    const muscleHit = !jointHit && soreMusclesHit.length > 0 && musclesOf(name).some(m => soreCovers(m, soreMusclesHit));
    const hitNames = jointHit ? soreAreas.filter(a => flagsOf(name).includes(a)) : [...new Set(musclesOf(name).flatMap(m => soreMusclesHit.filter(h => h === m || (m === "Back" && (h === "Upper back" || h === "Lower back")))))];
    // A muscle still inside its own recovery time eases off without being asked about (never skipped, just eased).
    const memHit = !jointHit && !muscleHit && musclesOf(name).some(m => soreCovers(m, memHard));
    const memNames = memHit ? recovering.filter(x => musclesOf(name).some(m => x.muscle === m || (m === "Back" && (x.muscle === "Upper back" || x.muscle === "Lower back")))) : [];
    if (isHardCardio(kind)) {
      if (jointHit || tired || wiped || (highStress && kind === "metcon")) {
        skipEx(e, jointHit ? `Skipped today: protects your sore ${soreAreas.join(" and ").toLowerCase()}.` : `Skipped today (${whyLabel}): saves recovery for your main lifts.`);
      } else {
        res.keptUntouched++;
      }
      continue;
    }

    if (kind !== "lift") { res.keptUntouched++; continue; }

    if (jointHit || muscleHit || memHit) {
      const slow = memNames.length ? `${memNames.map(x => x.muscle).join(" and ").toLowerCase()} still recovering: sore ${memNames[0].days === 1 ? "the day" : `${memNames[0].days} days`} after hard work before` : "";
      const why = (jointHit || muscleHit) ? `protects your sore ${hitNames.join(" and ").toLowerCase()}` : slow;
      if (energy === 1 || wiped) {
        skipEx(e, `Skipped today: ${why}.`);
      } else {
        if (e.protocol === "myo" || e.protocol === "restpause") { delete e.protocol; res.strippedIntensifiers.push(e.name); }
        const cut = dropOneSet(e);
        let moved = false;
        for (const s of e.sets || []) if (!s.completed && s.weight > 0) {
          const next = stepOwnedWeight(s.weight, -1, { implement: e.implement, ownedWeights: owned(e), weightsUnit, unit, roundFallback });
          if (Math.abs(next - s.weight) > 0.01) { s.weight = next; moved = true; }
        }
        addRir(e, 2, 3);
        const bits = [`${(jointHit || muscleHit) ? `protects sore ${hitNames.join("/").toLowerCase()}` : slow}`, ...(cut ? ["dropped 1 set"] : []), ...(moved ? ["1 step lighter"] : []), "+2 RIR"];
        appendNote(e, `Adjusted (${bits[0]}): ${bits.slice(1).join(", ")}.`);
        if (cut) res.trimmedSets.push(e.name);
        if (moved) res.steppedDown.push(e.name); else res.heldWeight.push(e.name);
      }
      continue;
    }

    if (e === dropIso) {
      skipEx(e, "Skipped today (very low energy): trims low-priority fatigue so main lifts stay sharp.");
      continue;
    }

    // Nothing that covers the whole body: a lift that uses none of what is sore or recovering is trained as planned.
    if (!wholeDay) { res.keptUntouched++; continue; }
    // No sore joint hit and not sick/severe: hold owned working weights and manage fatigue strategically via sets, intensifiers, RIR, and rest.
    snapIfUnowned(e);
    const changes = [];
    if ((tired || soreMuscles || highStress || mode === "trim") && (e.protocol === "myo" || e.protocol === "restpause")) {
      delete e.protocol;
      res.strippedIntensifiers.push(e.name);
      changes.push("straight sets (no failure finisher)");
    }
    const comp = isCompoundLift(e);
    const shouldDropSet = tired || soreMuscles || mode === "trim" || (highStress && comp && (e.sets || []).length >= 4);
    if (shouldDropSet && dropOneSet(e)) {
      res.trimmedSets.push(e.name);
      changes.push("dropped 1 set");
    }
    let stepped = false;
    // Only step load down one discrete increment on heavy axial barbell compounds when truly wiped (never blind % on dumbbells!).
    if (wiped && comp && e.implement === "barbell") {
      for (const s of e.sets || []) if (!s.completed && s.weight > 0) {
        const next = stepOwnedWeight(s.weight, -1, { implement: e.implement, ownedWeights: owned(e), weightsUnit, unit, roundFallback });
        if (Math.abs(next - s.weight) > 0.01) { s.weight = next; stepped = true; }
      }
      if (stepped) { res.steppedDown.push(e.name); changes.push("1 step lighter for bar speed"); }
    }
    if (!stepped && (e.sets || []).some(s => s.weight > 0)) {
      res.heldWeight.push(e.name);
      changes.push("kept working weight");
    }
    const rirBump = mode === "trim" ? Math.max(adv.rirAdd || 0, 2) : (wiped || (highStress && tired) ? 2 : 1);
    addRir(e, rirBump, adv.rirFloor || 0);
    changes.push(`+${rirBump} RIR`);
    if (wiped && comp && Number.isFinite(e.restSec)) e.restSec = Math.min(300, e.restSec + 30);
    appendNote(e, `Adjusted (${whyLabel}): ${changes.join(", ")}.`);
  }

  // Build plain-words summary describing the exact strategic choices made.
  const parts = [];
  if (res.skipped.length) parts.push(`skipped ${res.skipped.length} item${res.skipped.length === 1 ? "" : "s"}`);
  if (res.trimmedSets.length) parts.push(`dropped a set on ${new Set(res.trimmedSets).size} lift${new Set(res.trimmedSets).size === 1 ? "" : "s"}`);
  if (res.trimmedCardio.length) parts.push(`shortened/eased cardio (${new Set(res.trimmedCardio).size})`);
  if (res.heldWeight.length) parts.push(`kept weights on ${new Set(res.heldWeight).size} lift${new Set(res.heldWeight).size === 1 ? "" : "s"}`);
  if (res.steppedDown.length) parts.push(`eased ${new Set(res.steppedDown).size} lift${new Set(res.steppedDown).size === 1 ? "" : "s"} by 1 owned step`);
  if (res.strippedIntensifiers.length) parts.push(`removed failure finishers`);
  res.summary = parts.length
    ? `Strategic adjustment (${whyLabel}): ${parts.join(", ")}.`
    : (adv.text || "Session adjusted for today.");
  return res;
}

/**
 * Strategic trim for start-of-workout signals (return from break, post-workout "brutal"/"easier", skip trims).
 * Never applies blind percentage multipliers onto fixed-size dumbbells or kettlebells.
 */
export function strategicTrim(exercises, trim, { ownedFor = null, weightsUnit = "lb", unit = "lb", roundFallback = null, rirFloor = 0 } = {}) {
  const list = Array.isArray(exercises) ? exercises : [];
  if (!trim) return { trimmedSets: 0, stepped: 0, held: 0 };
  const owned = e => (typeof ownedFor === "function" ? ownedFor(e.implement) : null);
  const ease = trim.factor < 1, push = trim.factor > 1;
  const heavyEase = trim.factor <= 0.88;
  let trimmedSets = 0, trimmedCardio = 0, stepped = 0, held = 0, reps = 0;

  for (const e of list) {
    if (e.skipped || e.ramp) continue;
    if (e.kind === "cardio") {
      if (ease && heavyEase) {
        const open = (e.sets || []).filter(s => !s.completed);
        const oldSecs = Math.max(0, ...(open.map(s => Number(s.durationSecs) || 0)), Number(e.targetSeconds) || 0, (Number(e.minutes) || 0) * 60);
        if (oldSecs >= 900) {
          const nextMin = Math.max(10, Math.round((oldSecs / 60 * 0.72) / 5) * 5);
          const nextSecs = nextMin * 60;
          if (nextSecs < oldSecs) {
            for (const s of open) if (Number(s.durationSecs) >= 900) s.durationSecs = nextSecs;
            if (Number(e.targetSeconds) >= 900) e.targetSeconds = nextSecs;
            if (Number(e.minutes) >= 15) e.minutes = nextMin;
            if (Number(e.effort) > 5) e.effort = 5;
            appendNote(e, `Eased back: shortened cardio from ${Math.round(oldSecs / 60)} to ${nextMin} min at an easy pace.`);
            trimmedCardio++;
          }
        }
      }
      continue;
    }
    if (e.kind && e.kind !== "lift") continue;
    const comp = isCompoundLift(e);
    if (ease) {
      if (e.protocol === "myo" || e.protocol === "restpause") delete e.protocol;
      const open = (e.sets || []).filter(s => !s.completed);
      if ((heavyEase ? (e.sets || []).length >= 3 : (e.sets || []).length >= 4) && open.length >= 2) {
        const idx = e.sets.map((s, i) => (!s.completed ? i : -1)).filter(i => i >= 0).pop();
        if (idx >= 0) { e.sets.splice(idx, 1); e.targetSets = e.sets.length; if (Number.isFinite(e.sets0)) e.sets0 = Math.max(0, e.sets.length); trimmedSets++; }
      }
      // Step down 1 discrete owned increment only on heavier ease trims or barbell compounds; hold fixed-size dumbbell weights on mild ease trims.
      const allowStep = heavyEase || e.implement === "barbell";
      let moved = false;
      for (const s of e.sets || []) {
        if (s.completed || !(s.weight > 0)) continue;
        const ow = toOwnedLb(owned(e), weightsUnit);
        const unowned = ow.length && e.implement !== "barbell" && !ow.some(x => Math.abs(x - s.weight) <= 0.5);
        if (allowStep || unowned) {
          const next = stepOwnedWeight(s.weight, -1, { implement: e.implement, ownedWeights: owned(e), weightsUnit, unit, roundFallback });
          if (Math.abs(next - s.weight) > 0.01) { s.weight = next; moved = true; }
        }
      }
      if (moved) stepped++; else if ((e.sets || []).some(s => s.weight > 0)) held++;
      if (e.targetRir != null) e.targetRir = Math.min(5, e.targetRir + Math.max(0, trim.rirAdd || 0));
      appendNote(e, moved ? "Eased back 1 step with extra RIR." : (comp ? "Held working weight; trimmed fatigue with extra RIR." : "Held working weight with extra RIR."));
    } else if (push) {
      let moved = false, longer = false;
      for (const s of e.sets || []) {
        if (s.completed) continue;
        if (s.weight > 0 && comp) {
          const next = stepOwnedWeight(s.weight, 1, { implement: e.implement, ownedWeights: owned(e), weightsUnit, unit, roundFallback });
          if (Math.abs(next - s.weight) > 0.01) { s.weight = next; moved = true; }
        } else if (s.reps > 0) {
          // One more rep while the set is inside the lift's rep range; at the top of it the weight goes up instead.
          const cap = Number(e.targetRepMax) || 0;
          if (!cap || s.reps < cap) { s.reps += 1; longer = true; }
          else if (s.weight > 0) {
            const next = stepOwnedWeight(s.weight, 1, { implement: e.implement, ownedWeights: owned(e), weightsUnit, unit, roundFallback });
            if (Math.abs(next - s.weight) > 0.01) { s.weight = next; moved = true; }
          }
        }
      }
      if (moved) stepped++;
      if (longer) reps++;
      if (e.targetRir != null) e.targetRir = Math.max(Math.min(rirFloor, e.targetRir), e.targetRir + (trim.rirAdd || 0));
    }
  }
  return { trimmedSets, trimmedCardio, stepped, held, reps };
}
