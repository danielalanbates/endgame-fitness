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
//  - AFTER: how hard it felt, any pain (and where), energy left, and what the player wants next time.
// Both are saved on the session (`session.checkin = { pre, post }`), synced in the cloud save's sessionsMeta, and read back
// here for the Progress card and the Program page notes (summarize, flags).
import { PAIN_AREAS } from "./pain-rules.mjs";

export const ENERGY = [[1, "😴", "Wiped"], [2, "🥱", "Low"], [3, "😐", "OK"], [4, "🙂", "Good"], [5, "⚡", "Great"]];
export const SLEEP = [["lt5", "Under 5 h"], ["5-6", "5 to 6 h"], ["7-8", "7 to 8 h"], ["9+", "9 h or more"]];
export const SORE = [["none", "Feeling fresh"], ["muscles", "Muscles sore"], ["joints", "Joints sore"]];
export const STRESS = [["low", "Low"], ["medium", "Medium"], ["high", "High"]];
export const EFFORT = [["easy", "Easy"], ["right", "About right"], ["hard", "Hard"], ["brutal", "Brutal"]];
export const PAIN = [["none", "No pain"], ["mild", "Mild ache"], ["sharp", "Sharp pain"]];
export const AFTER = [[1, "Drained"], [3, "OK"], [5, "Great"]];
export const NEXT = [["easier", "Easier"], ["same", "The same"], ["harder", "Harder"]];
export const AREAS = PAIN_AREAS;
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
const areasOf = v => [...new Set((Array.isArray(v) ? v : []).filter(a => AREAS.includes(a)))].slice(0, 4);

/** The "before" answers, whitelisted: null when nothing was answered. */
export function normalizePre(x) {
  if (!x || typeof x !== "object") return null;
  const out = {};
  if (Number.isInteger(x.energy) && x.energy >= 1 && x.energy <= 5) out.energy = x.energy;
  if (has(SLEEP, x.sleep)) out.sleep = x.sleep;
  if (has(SORE, x.sore)) out.sore = x.sore;
  if (out.sore === "joints") { const a = areasOf(x.areas); if (a.length) out.areas = a; }
  if (has(STRESS, x.stress)) out.stress = x.stress;
  const conditions = conditionsOf(x.conditions);
  if (conditions.length) out.conditions = conditions;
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
  if (has(NEXT, x.next)) out.next = x.next;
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
  const joints = pre.sore === "joints" ? ` Go easy on the sore ${pre.areas?.length ? pre.areas.join(" and ").toLowerCase() : "joints"}; skip anything that hurts.` : "";
  if (score >= 45) return { score, level: "ok", factor: 0.95, rirAdd: 1, text: `Readiness ${score}/100: a bit run down. Loads are trimmed 5% and every set should end with one more rep in reserve.${joints}` };
  return { score, level: "low", factor: 0.9, rirAdd: 1, text: `Readiness ${score}/100: you're running low. Loads are trimmed 10%. Keep it smooth, stop sets early, or swap in a Recovery Session.${joints}` };
}

/**
 * What the player asked for after their last workout, applied once to the next programmed workout (7.30.0; before this the answers
 * only produced notes). "Next time: easier", or a workout that felt brutal → loads 5% lighter and one more rep in reserve.
 * "Next time: harder" after a workout that was not already hard → loads 2.5% heavier and one rep closer to failure (never closer than
 * `floorRir`). "The same" changes nothing. Returns { id, factor, rirAdd, text } or null. `used` is the session already acted on.
 */
export function nextAdvice(sessions, { now = Date.now(), used = null } = {}) {
  const last = withCheckin(sessions).find(s => s.checkin.post && (s.checkin.post.next || s.checkin.post.effort));
  if (!last || last.id === used || now - new Date(last.date).getTime() > 10 * 864e5) return null;
  const { next, effort } = last.checkin.post;
  if (next === "easier" || effort === "brutal")
    return { id: last.id, factor: 0.95, rirAdd: 1, text: next === "easier" ? "You asked for an easier one after last time: loads start 5% lighter and every set should end with one more rep in reserve." : "Last workout felt brutal: loads start 5% lighter today and every set should end with one more rep in reserve." };
  if (next === "harder" && effort !== "hard")
    return { id: last.id, factor: 1.025, rirAdd: -1, text: "You asked for a harder one after last time: loads start 2.5% heavier and each set can finish one rep closer to failure. Back off if form slips." };
  return null;
}
/** Two or more trims at once: the most cautious of each (lowest load, most reps in reserve). One trim alone comes back as it is. */
export const combineTrims = list => {
  const t = list.filter(Boolean);
  return t.length <= 1 ? (t[0] || null) : { factor: Math.min(...t.map(x => x.factor)), rirAdd: Math.max(...t.map(x => x.rirAdd)) };
};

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
  const next = { easier: 0, same: 0, harder: 0 };
  for (const s of list) if (s.checkin.post?.next) next[s.checkin.post.next]++;
  const rough = list.filter(s => conditionsOf(s.checkin.pre?.conditions).length).length;
  const e = avg(effort);
  return { n: list.length, readiness: ready.length ? Math.round(avg(ready)) : null, readinessSeries: list.slice(0, 12).reverse().map(s => readiness(s.checkin.pre)),
    effort: e, effortLabel: e == null ? null : EFFORT[Math.min(3, Math.max(0, Math.round(e) - 1))][1], energyAfter: energy.length ? Math.round(avg(energy) * 10) / 10 : null,
    areas: Object.entries(areas).sort((a, b) => b[1] - a[1]).map(([area, n]) => ({ area, n })), next, rough };
}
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
    if (p.next) bits.push(`next time: ${lab(NEXT, p.next).toLowerCase()}`);
    out.push(`After: ${bits.join(", ")}.${p.note ? ` “${p.note}”` : ""}`);
  }
  return out;
}
