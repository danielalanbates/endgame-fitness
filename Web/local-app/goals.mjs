// goals.mjs — pursuit goals: pick a goal to pursue, at a level, and the app guides you from where you are
// now to that goal, automatically. Goals live in a tree (goal-catalog.mjs: category → branch → goal) and
// every goal has four levels (Beginner, Intermediate, Advanced, Competitor). The pick is stored in the
// Build Your Program answers (pursuitGoal: { id, level, goalTimeSecs? }) so it syncs with the rest of the
// answers and the program re-derives from it; there is no separate store.
// Pure (no DOM): tree lookups, goal+level → benchmarks, goal → answers derivation and the assessment from
// the data the app already has (5RMs, logged sessions, skills, schedule). No coach chat involved.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { normalizeAnswers, PRIORITY_IDS, PRIORITIES, percentsFromOrder, normalizePercents } from "./program-generator.mjs";
import { e1RM } from "./smart-coach.mjs";
import { GOAL_TREE, LEVELS, LEVEL_IDS, LEGACY_GOALS, RACES } from "./goal-catalog.mjs";
import { isEventName } from "./strongman.mjs";

export { LEVELS, LEVEL_IDS, RACES };

// ---------- Honesty ----------
// The benchmarks are the app's own training targets, NOT official standards or qualifying marks, and the
// levels are rough guides. Competitions and qualifying spots are earned at real events; this trains you
// toward being ready and cannot guarantee a result. The UI must say so in plain words.
export const GOAL_HONESTY = "These are the app's own training targets, not official standards or qualifying marks, and the levels are rough guides. Results and qualifying spots are earned at real events: this trains you toward being ready, it can't guarantee one. The app can't track run, ride or swim distance or pace, so endurance goals are measured by logged cardio minutes.";

// ---------- The tree ----------
const NODES = new Map(), PARENT = new Map();
(function index(list, parent) {
  for (const n of list) {
    if (NODES.has(n.id)) throw new Error(`goal-catalog: duplicate id ${n.id}`);
    NODES.set(n.id, n); PARENT.set(n.id, parent);
    if (n.children) index(n.children, n.id);
  }
})(GOAL_TREE, null);
export { GOAL_TREE };
export const nodeById = id => NODES.get(id) || null;
export const isBranch = n => !!n?.children;
/** The children of a branch, or the top-level categories for id null. */
export const childrenOf = id => id == null ? GOAL_TREE : (nodeById(id)?.children || []);
/** Nodes from the top category down to this node (inclusive); [] if unknown. */
export function pathTo(id) {
  const out = [];
  for (let n = nodeById(id); n; n = nodeById(PARENT.get(n.id))) out.unshift(n);
  return out;
}
/** Every goal (leaf) in the tree, in tree order. */
export const PURSUIT_GOALS = (function leaves(list) { return list.flatMap(n => n.children ? leaves(n.children) : [n]); })(GOAL_TREE);
export const goalById = id => { const n = nodeById(id); return n && !n.children ? n : null; };
export const goalName = id => goalById(id)?.name || "No pursuit goal";
export const levelById = id => LEVELS.find(l => l.id === id) || null;
/** Count of goals under a node (a goal counts as 1). */
export const goalCount = id => { const n = nodeById(id); return !n ? 0 : n.children ? n.children.reduce((a, c) => a + goalCount(c.id), 0) : 1; };

// ---------- Benchmarks for a goal at a level ----------
const BW = (tbl, sex, li) => sex === "male" ? tbl[0][li] : sex === "female" ? tbl[1][li] : (tbl[0][li] + tbl[1][li]) / 2;
function targetFor(b, li, goal) {
  if (b.rel) return ({ bw, sex }) => Math.round(bw * BW(b.rel, sex, li) / 5) * 5;
  if (b.sexBy) return ({ sex }) => Math.round(BW(b.sexBy, sex, li));
  if (b.kind === "pace") return ctx => paceFor(ctx.goalTimeSecs, RACES[goal.time]).perMileSecs;
  // The marathon's weekly volume comes from the goal time when one is set (faster goals need more miles).
  if (goal.time === "marathon" && b.key === "weekly") return ctx => ctx.goalTimeSecs ? marathonWeeklyMinutes(ctx.goalTimeSecs) : b.by[li];
  return () => b.by[li];
}
/** The goal's benchmarks at a level: only those that apply from that level up, each with a target(ctx). */
export function benchmarksFor(goalId, level) {
  const g = goalById(goalId), li = LEVEL_IDS.indexOf(level);
  if (!g || li < 0) return [];
  return g.benchmarks.filter(b => (b.from ?? 0) <= li).map(b => ({ ...b, target: targetFor(b, li, g), ...(b.kind === "pace" ? { race: RACES[g.time] } : {}) }));
}

/** A stored pursuit goal: { id, level, goalTimeSecs? } or null. Goals from before the tree (crossfit-games,
 *  crossfit-regionals, hyrox-nationals, marathon, marathon-time) are read as a tree goal at a level. */
export function normalizePursuitGoal(v) {
  if (!v || typeof v !== "object") return null;
  let { id, level } = v;
  // Pre-tree ids carry no level. `marathon` is both an old id and a goal now, so a valid level always wins.
  const legacy = LEGACY_GOALS[id];
  if (legacy && !LEVEL_IDS.includes(level)) ({ id, level } = legacy);
  const g = goalById(id);
  if (!g || !LEVEL_IDS.includes(level)) return null;
  const out = { id: g.id, level };
  // programLevel: the level the program was last built at, while a level-up waits for the next mesocycle. Always below level.
  if (LEVEL_IDS.indexOf(v.programLevel) >= 0 && LEVEL_IDS.indexOf(v.programLevel) < LEVEL_IDS.indexOf(level)) out.programLevel = v.programLevel;
  if (g.time) {
    const t = Number(v.goalTimeSecs ?? v.marathonTimeSecs), r = RACES[g.time];
    if (Number.isInteger(t) && t >= r.min && t <= r.max) out.goalTimeSecs = t;
  }
  return out;
}
/** Best level reached in every goal the player has pursued: { [goalId]: level }. Stored in the answers, so it syncs and
 *  survives switching goals. `current` (the stored pursuit goal) is folded in, so nothing is lost if it is higher. */
export function mergeGoalLevels(stored, current) {
  const out = {};
  const take = (id, level) => {
    if (!goalById(id) || !LEVEL_IDS.includes(level)) return;
    if (!out[id] || LEVEL_IDS.indexOf(level) > LEVEL_IDS.indexOf(out[id])) out[id] = level;
  };
  if (stored && typeof stored === "object") for (const [id, level] of Object.entries(stored)) take(id, level);
  if (current) take(current.id, current.level);
  return out;
}
/** Every goal the player has pursued, current first: [{ id, name, icon, level, levelName, levelNumber, current }]. */
export function goalLevelList(answers) {
  const a = answers || {}, cur = a.pursuitGoal?.id;
  const map = mergeGoalLevels(a.goalLevels, a.pursuitGoal);
  return Object.entries(map).map(([id, level]) => {
    const g = goalById(id);
    return { id, name: g.name, icon: g.icon, level, levelName: levelById(level)?.name || level, levelNumber: LEVEL_IDS.indexOf(level) + 1, current: id === cur };
  }).sort((x, y) => (y.current - x.current) || (y.levelNumber - x.levelNumber) || x.name.localeCompare(y.name));
}
/** "3:30:00", "3:30" (hours:minutes) or, for short races, "25:00" (minutes:seconds) → seconds, or null if
 *  it isn't a time inside the race's allowed range. Defaults to the marathon's range. */
export function parseGoalTime(text, race = RACES.marathon) {
  const s = String(text || "").trim();
  let m = /^(\d+):([0-5]\d):([0-5]\d)$/.exec(s), secs = null;
  if (m) secs = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  else if ((m = /^(\d+):([0-5]\d)$/.exec(s))) secs = race.parts === "ms" ? Number(m[1]) * 60 + Number(m[2]) : Number(m[1]) * 3600 + Number(m[2]) * 60;
  return secs != null && secs >= race.min && secs <= race.max ? secs : null;
}
export const formatGoalTime = secs => { const h = Math.floor(secs / 3600), m = Math.floor(secs % 3600 / 60), s = secs % 60; return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`; };
const fmtPace = secs => `${Math.floor(secs / 60)}:${String(Math.round(secs % 60)).padStart(2, "0")}`;
export const MARATHON_MILES = RACES.marathon.mi, MARATHON_KM = RACES.marathon.km;
/** Required average pace for a goal time over a race distance. Exact arithmetic: time / miles, time / km. */
export function paceFor(goalTimeSecs, race) {
  const perMileSecs = goalTimeSecs / race.mi, perKmSecs = goalTimeSecs / race.km;
  return { perMileSecs, perKmSecs, perMileText: `${fmtPace(perMileSecs)}/mi`, perKmText: `${fmtPace(perKmSecs)}/km` };
}
export const marathonPace = goalTimeSecs => paceFor(goalTimeSecs, RACES.marathon);
/** Weekly mileage target by goal time (a faster goal needs more miles): ≤3:00 → 55, ≤3:30 → 45,
 *  ≤4:00 → 40, ≤4:30 → 35, slower → 30. */
export function marathonMileageTarget(goalTimeSecs) {
  if (goalTimeSecs <= 3 * 3600) return 55;
  if (goalTimeSecs <= 3.5 * 3600) return 45;
  if (goalTimeSecs <= 4 * 3600) return 40;
  if (goalTimeSecs <= 4.5 * 3600) return 35;
  return 30;
}
/** Weekly running minutes for a goal time: mileage × easy pace (goal pace + 75 s/mile), rounded to 5. */
export function marathonWeeklyMinutes(goalTimeSecs) {
  const easySecsPerMile = marathonPace(goalTimeSecs).perMileSecs + 75;
  return Math.round(marathonMileageTarget(goalTimeSecs) * easySecsPerMile / 60 / 5) * 5;
}
/** "Marathon · Intermediate" (+ goal time) for a stored goal. */
export function goalLabel(goal) {
  const g = goal && goalById(goal.id);
  if (!g) return "none";
  return `${g.name} · ${levelById(goal.level)?.name || ""}${goal.goalTimeSecs ? ` (${formatGoalTime(goal.goalTimeSecs)})` : ""}`;
}

// ---------- Goal → answers ----------
// Picking a goal puts its top priorities first and keeps the player's other priorities after them, in
// their current order. Clearing a goal keeps the ranking as it is — the goal stops steering, but the
// player's own order is never rewritten for them. Everything else in the answers is untouched.
/** Answers with this goal applied (goal: {id, level, goalTimeSecs?} or null to clear). */
export function applyGoalToAnswers(answers, goal) {
  const a = normalizeAnswers(answers || {});
  const g = normalizePursuitGoal(goal);
  if (g?.id !== a.pursuitGoal?.id) a.goalConfirmed = null; // a different goal: its answers are confirmed afresh
  a.pursuitGoal = g;
  if (!g) return a;
  // Picking a goal is choosing "Follow my goal" (7.63.0): the player's own ranking is remembered, not lost.
  if (a.priorityMode === "custom") {
    a.customPriorities = [...a.priorities];
    if (a.priorityPercents) a.customPriorityPercents = normalizePercents(a.priorityPercents, a.priorities);
    a.yearsOwn = true; // with their own mix the builder asked how long they have lifted: that answer comes along (program-generator.mjs yearsOf)
  }
  a.priorityMode = "goal";
  a.priorityPercents = null;
  a.parkedGoal = null;
  const top = goalById(g.id).priorities;
  a.priorities = [...new Set([...top, ...PRIORITY_IDS])]; // the goal alone decides the order
  return a;
}

// ---------- Goal or custom priorities (7.63.0) ----------
// Daniel, Dec 18 2026: "the user has to pick between a goal or customizing it themselves? That way the goal
// programming can be accurate". "goal": the pursuit goal sets the priority order and the program follows it.
// "custom": the player ranks the priorities; the goal is parked (kept, not deleted) so switching back restores it.
// A tracked goal (7.84.0) measures a custom program — benchmarks, levels, experience shaping — without
// touching the player's own priority order.
/** Answers tracking a goal for measurement while the player's own priorities keep ruling the program.
 *  The tracked goal is also parked, so "Follow my goal" and the builder offer the goal just picked —
 *  never a stale goal from before. */
export function trackGoalInAnswers(answers, goal) {
  const a = setPriorityMode(answers || {}, "custom");
  const g = normalizePursuitGoal(goal);
  if (g?.id !== a.trackedGoal?.id) a.goalConfirmed = null; // a different goal: its answers are confirmed afresh
  a.trackedGoal = g;
  a.parkedGoal = g;
  return normalizeAnswers(a);
}
/** Answers switched to "goal" or "custom" priority mode, keeping both the goal and the player's own ranking. */
export function setPriorityMode(answers, mode) {
  const a = normalizeAnswers(answers || {});
  if (mode === "custom") {
    if (a.priorityMode === "custom") {
      return a.priorityPercents ? a : normalizeAnswers({ ...a, priorityPercents: a.customPriorityPercents || percentsFromOrder(a.priorities) });
    }
    const own = a.customPriorities.join() === PRIORITY_IDS.join() ? a.priorities : a.customPriorities;
    const pct = a.customPriorityPercents ? normalizePercents(a.customPriorityPercents, own) : percentsFromOrder(own);
    return normalizeAnswers({ ...a, priorityMode: "custom", priorities: [...own], priorityPercents: pct, customPriorityPercents: pct });
  }
  if (a.priorityMode === "goal") return a;
  const savedPct = a.priorityPercents ? normalizePercents(a.priorityPercents, a.priorities) : a.customPriorityPercents;
  return normalizeAnswers({ ...a, priorityMode: "goal", customPriorities: [...a.priorities], customPriorityPercents: savedPct || null, priorityPercents: null });
}
/** One plain-words line for the Program page: what the goal changed and what it didn't. */
export function goalDirectionText(goal) {
  if (!goal) return "";
  const g = goalById(goal.id), lvl = levelById(goal.level);
  const race = g.time ? RACES[g.time] : null;
  const time = race && goal.goalTimeSecs ? ` Goal time ${formatGoalTime(goal.goalTimeSecs)} — required pace ${paceFor(goal.goalTimeSecs, race).perMileText} (${paceFor(goal.goalTimeSecs, race).perKmText}).` : "";
  const note = g.levelNotes?.[goal.level] ? ` ${g.levelNotes[goal.level]}` : "";
  return `${g.name}, ${lvl.name} level.${note}${time}`;
}

// ---------- What a goal needs from you ----------
// Goal first, questions second: once a goal and level are picked, only ask for the numbers that goal's
// benchmarks actually use — the lifts that keep a 5-rep max in the profile, and the bodyweight skills it
// names. Onboarding, the dashboard and the Goals page all read this, so they always agree.
/** The level of experience a goal level implies (the generator reads it as training years). */
export const EXPERIENCE_FOR_LEVEL = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced", competitor: "Veteran" };
/** { lifts: [{field, label}], skills: [{id, label}], race } the goal at this level measures. */
export function goalNeeds(goalId, level) {
  const g = goalById(goalId), lifts = [], skills = [];
  for (const b of benchmarksFor(goalId, level)) {
    const f = b.kind === "lift" ? FIVE_RM.find(x => x.match === b.match[0]) : null;
    if (f && !lifts.some(l => l.field === f.field)) lifts.push({ field: f.field, label: f.label });
    if (b.kind === "skill" && !skills.some(s => s.id === b.skill)) skills.push({ id: b.skill, label: b.label });
  }
  return { lifts, skills, race: g?.time || null };
}
/** What the goal needs that we don't have yet: lifts with neither a 5RM nor a logged set, and skills the
 *  player hasn't answered yet. `any` is true when there's something to ask. */
export function missingForGoal(goal, { profile, answers, sessions } = {}) {
  const g = normalizePursuitGoal(goal);
  if (!g) return { lifts: [], skills: [], any: false };
  const need = goalNeeds(g.id, g.level);
  const lifts = need.lifts.filter(l => !(Number(profile?.[l.field]) > 0) && bestE1RM(sessions, [FIVE_RM.find(f => f.field === l.field).match]) == null);
  const skills = answers?.skillsAnswered ? [] : need.skills;
  return { lifts, skills, any: lifts.length + skills.length > 0 };
}
/** The profile's old-style goal labels ("Get Stronger"…) for a goal: its top two priorities. */
export function primaryGoalsFor(goal) {
  const g = normalizePursuitGoal(goal);
  if (!g) return ["General Fitness"];
  const out = [...new Set(goalById(g.id).priorities.slice(0, 2).map(id => PRIORITIES.find(p => p.id === id)?.goal).filter(Boolean))];
  return out.length ? out : ["General Fitness"];
}

/** Apply the goal follow-up (what a player confirms right after picking a goal): about-you numbers, the goal's lifts,
 *  skills and stiff joints. Canonical units: pounds and inches. Anything not given is left as it was.
 *  Returns the new { profile, answers }; the caller rebuilds the program. */
export function applyGoalSetup({ profile, answers }, { age, weightLb, heightIn, lifts = {}, skills, rom, equipment, daysPerWeek, injuries } = {}) {
  const p = { ...(profile || {}) }, a = normalizeAnswers(answers || {});
  // A number the player just gave is no longer a guess from a skipped setup.
  const given = { age: age >= 13 && age <= 100, weight: weightLb > 0, height: heightIn > 0 };
  if (p.assumed) { p.assumed = p.assumed.filter(k => !given[k]); if (!p.assumed.length) delete p.assumed; }
  if (age >= 13 && age <= 100) { p.age = Math.round(age); a.age = p.age; }
  if (weightLb > 0) p.weight = Math.round(weightLb * 10) / 10;
  if (heightIn > 0) p.height = Math.round(heightIn * 10) / 10;
  for (const [field, lb] of Object.entries(lifts)) if (FIVE_RM.some(f => f.field === field) && lb > 0) p[field] = Math.round(lb);
  if (Array.isArray(skills)) { a.skills = skills; a.skillsAnswered = true; }
  if (rom && typeof rom === "object") { a.rom = { ...rom }; a.romAnswered = true; }
  if (equipment) a.equipment = equipment;
  if (daysPerWeek) a.daysPerWeek = daysPerWeek;
  if (Array.isArray(injuries)) a.injuries = injuries;
  if (a.pursuitGoal) a.goalConfirmed = a.pursuitGoal.id; // the player checked these answers for this goal
  return { profile: p, answers: normalizeAnswers(a) };
}

// ---------- Assessment ----------
// Where the athlete stands, measured from data the app already has. Nothing is invented: a benchmark
// with no data behind it reports current: null ("not measured yet") and counts as 0% — the section says
// what to log to measure it. Population estimates (fiveRMFor) are never presented as the athlete's own
// numbers; only their 5RMs and logged sets count.
const DAY = 864e5;
const toMs = d => (typeof d === "number" ? (d > 1e12 ? d : d * 1000) : Date.parse(d));
const IMPL_WORDS = /^(barbell|dumbbell|kettlebell|cable|band|bodyweight|suspension|medicine ball|slam ball|stability ball)\s+/i;
const normName = n => String(n || "").toLowerCase().replace(IMPL_WORDS, "").replace(/[^a-z0-9]+/g, " ").trim();
const matchNames = (name, match) => match.some(m => normName(name) === normName(m));
/** The three lifts the profile keeps a 5-rep max for (lb). A goal benchmark on one of them is seeded from it. */
const FIVE_RM = [
  { match: "Back Squats", field: "squat5RM", label: "Squat" },
  { match: "Deadlifts", field: "deadlift5RM", label: "Deadlift" },
  { match: "Barbell Bench Press", field: "benchPress5RM", label: "Bench press" },
];
/** Best estimated 1RM (lb) for a lift across logged sessions (completed sets only), or null. */
function bestE1RM(sessions, match) {
  let best = 0;
  for (const s of sessions || []) for (const e of s.exercises || []) {
    if (!matchNames(e.key || e.name, match)) continue;
    for (const x of e.sets || []) {
      if (x.completed === false || !(x.reps > 0)) continue;
      const w = Number(x.weight ?? x.weightLb) || 0;
      if (w > 0) best = Math.max(best, e1RM(w, x.reps, x.rir));
    }
  }
  return best > 0 ? Math.round(best * 10) / 10 : null;
}
/** Best single-set reps for a movement across logged sessions, or null. */
function bestReps(sessions, match) {
  let best = 0;
  for (const s of sessions || []) for (const e of s.exercises || []) {
    if (!matchNames(e.key || e.name, match)) continue;
    for (const x of e.sets || []) if (x.completed !== false && (x.reps || 0) > best) best = x.reps;
  }
  return best > 0 ? best : null;
}
const isCardioEx = e => ["cardio", "intervals"].includes(e.kind) || /zone 2|treadmill|rowing|running|bike|elliptical|stair|run\b/i.test(e.name || "");
/** Cardio minutes in one session: the item's minutes, else its logged timed sets. */
function cardioMinutesOfSession(s) {
  let min = 0;
  for (const e of s.exercises || []) {
    if (!isCardioEx(e)) continue;
    if (Number(e.minutes) > 0) min += Number(e.minutes);
    else min += (e.sets || []).reduce((a, x) => a + (Number(x.durationSecs) || 0), 0) / 60;
  }
  return min;
}
const isMobilityEx = e => e.kind === "mobility" || /mobility|stretch|yoga|flexib/i.test(e.name || "");
const inWindow = (s, nowMs, days) => { const at = toMs(s.date); return Number.isFinite(at) && at <= nowMs && nowMs - at <= days * DAY; };
/** { weekMin, longestMin, metconPerWeek } from logged sessions. */
export function conditioningFrom(sessions, nowMs) {
  const week = (sessions || []).filter(s => inWindow(s, nowMs, 7));
  const month = (sessions || []).filter(s => inWindow(s, nowMs, 28));
  const weekMin = Math.round(week.reduce((a, s) => a + cardioMinutesOfSession(s), 0));
  const longestMin = Math.round(Math.max(0, ...month.map(cardioMinutesOfSession)));
  const metconPerWeek = week.filter(s => (s.exercises || []).some(e => e.kind === "metcon")).length;
  const eventsPerWeek = week.filter(s => (s.exercises || []).some(e => e.event || isEventName(e.name))).length; // strongman events (strongman.mjs)
  return { weekMin, longestMin, metconPerWeek, eventsPerWeek };
}
/** The athlete's context for targets: bodyweight (lb) and sex. */
function assessCtx(profile, answers, goal) {
  return { bw: Number(profile?.bodyWeight || profile?.weight || profile?.initialWeight) || 180,
    sex: ["male", "female"].includes(answers?.sex) ? answers.sex : "unspecified",
    goalTimeSecs: goal?.goalTimeSecs || null };
}
/** One benchmark, measured. current null = not measured yet. */
function measure(b, { profile, sessions, answers, nowMs, goalTimeSecs }) {
  const ctx = { ...assessCtx(profile, answers, answers?.pursuitGoal), goalTimeSecs: goalTimeSecs ?? answers?.pursuitGoal?.goalTimeSecs ?? null };
  // A goal-time marathon with no time entered yet can't have pace/volume targets worked out.
  if (b.needsTime && ctx.goalTimeSecs == null)
    return { ...b, target: null, current: null, status: "unmeasured", pct: 0, note: "Enter a goal time to work out this target." };
  const target = b.target(ctx);
  if (b.kind === "lift") {
    const logged = bestE1RM(sessions, b.match);
    const anchor = FIVE_RM.find(f => f.match === b.match[0])?.field;
    const seed = anchor && Number(profile?.[anchor]) > 0 ? Math.round(e1RM(Number(profile[anchor]), 5) * 10) / 10 : null;
    const current = Math.max(logged || 0, seed || 0) || null;
    return { ...b, target, current, status: current == null ? "unmeasured" : current >= target ? "met" : "progress",
      pct: current == null ? 0 : Math.min(1, current / target),
      note: current == null ? "Not measured yet — log this lift (or give a 5-rep max) to measure it." : null };
  }
  if (b.kind === "reps") {
    const current = bestReps(sessions, b.match);
    return { ...b, target, current, status: current == null ? "unmeasured" : current >= target ? "met" : "progress",
      pct: current == null ? 0 : Math.min(1, current / target),
      note: current == null ? "Not measured yet — log a set of this movement to measure it." : null };
  }
  if (b.kind === "skill") {
    const current = (answers?.skills || []).includes(b.skill) ? 1 : 0;
    return { ...b, target, current: (answers?.skills || []).includes(b.skill) ? "Yes" : "Not yet", status: current ? "met" : "progress",
      pct: current, note: current ? null : "Not ticked on the Equipment tab yet — tick it under bodyweight skills when you can do it." };
  }
  if (b.kind === "minutes-week" || b.kind === "minutes-session" || b.kind === "sessions-week" || b.kind === "events-week") {
    const c = conditioningFrom(sessions, nowMs);
    const current = b.kind === "minutes-week" ? c.weekMin : b.kind === "minutes-session" ? c.longestMin : b.kind === "events-week" ? c.eventsPerWeek : c.metconPerWeek;
    return { ...b, target, current, status: current >= target ? "met" : "progress", pct: Math.min(1, current / target), note: null };
  }
  if (b.kind === "days-week" || b.kind === "mobility-week") {
    const week = (sessions || []).filter(x => inWindow(x, nowMs, 7));
    const current = b.kind === "days-week" ? new Set(week.map(x => new Date(toMs(x.date)).toDateString())).size
      : week.filter(x => (x.exercises || []).some(isMobilityEx)).length;
    return { ...b, target, current, status: current >= target ? "met" : "progress", pct: Math.min(1, current / target), note: null };
  }
  if (b.kind === "pace") {
    const pace = paceFor(ctx.goalTimeSecs, b.race);
    return { ...b, target, current: null, status: "unmeasured", pct: 0,
      note: "Not measured yet — the app doesn't track run distances, so it can't measure your pace. Log your runs as Zone 2 sessions and the weekly volume below still counts.",
      targetText: `${pace.perMileText} (${pace.perKmText})`, currentText: null };
  }
  return { ...b, target, current: null, status: "unmeasured", pct: 0, note: "Not measured yet." };
}
/** Milestone stages for an assessment. Each stage says how many more benchmarks it needs and which ones to go for
 *  first (the closest to done), so the three stages read differently instead of repeating the same line. */
export function milestonesFor(benchmarks) {
  const met = benchmarks.filter(b => b.status === "met").length, total = benchmarks.length;
  const short = benchmarks.filter(b => b.status !== "met").sort((x, y) => (y.pct || 0) - (x.pct || 0));
  const stages = [
    { name: "Build the base", at: 0.5, blurb: "Half the benchmarks met — the foundation is in." },
    { name: "Get competitive", at: 0.75, blurb: "Three quarters met — you're in the mix." },
    { name: "Ready to peak", at: 1, blurb: "Every benchmark met — time to peak for it." },
  ];
  return stages.map(s => {
    const need = Math.ceil(s.at * total - 1e-9), more = Math.max(0, need - met);
    const todo = short.slice(0, more).map(b => b.label);
    return { ...s, done: more === 0, met, total, need, more, todo, next: todo.length ? todo.join(", ") : null };
  });
}
/** The level a player has earned: starting from their current level, every level whose scored benchmarks are ALL met
 *  moves them up one (`maxSteps` caps how many in one check). null if they haven't earned a higher level.
 *  Benchmarks with no data are "not measured yet", never met, so nothing is ever earned on a guess. */
export function earnedLevel(goal, { profile, sessions, answers, now = Date.now(), maxSteps = Infinity } = {}) {
  const g = normalizePursuitGoal(goal);
  if (!g) return null;
  let level = g.level, steps = 0;
  while (level !== LEVEL_IDS[LEVEL_IDS.length - 1] && steps < maxSteps) {
    const a = assessGoal(g.id, { level, profile, sessions, answers: { ...(answers || {}), pursuitGoal: g }, now, goalTimeSecs: g.goalTimeSecs ?? null });
    if (!a?.scored.length || !a.scored.every(b => b.status === "met")) break;
    level = LEVEL_IDS[LEVEL_IDS.indexOf(level) + 1]; steps++;
  }
  return level === g.level ? null : level;
}
/** The whole goal is done: the top level is reached and every scored benchmark there is met. */
export function goalAchieved(goal, { profile, sessions, answers, now = Date.now() } = {}) {
  const g = normalizePursuitGoal(goal);
  if (!g || g.level !== LEVEL_IDS[LEVEL_IDS.length - 1]) return false;
  const a = assessGoal(g.id, { level: g.level, profile, sessions, answers: { ...(answers || {}), pursuitGoal: g }, now, goalTimeSecs: g.goalTimeSecs ?? null });
  return !!a?.scored.length && a.scored.every(b => b.status === "met");
}
/** Next-goal suggestions after an achieved goal: siblings in the same branch first, then nearby goals, never itself. */
export function nextGoals(goalId, n = 3) {
  const path = pathTo(goalId), parent = path.length > 1 ? path[path.length - 2] : null;
  const sibs = (parent ? parent.children : GOAL_TREE).filter(x => x.id !== goalId);
  const leaves = list => list.flatMap(x => (x.children ? leaves(x.children) : [x]));
  const out = leaves(sibs);
  if (out.length < n) for (const g of PURSUIT_GOALS) if (g.id !== goalId && !out.some(o => o.id === g.id) && out.length < n) out.push(g);
  return out.slice(0, n);
}
/** Full assessment for a goal at a level: { goal, level, benchmarks (all, measured), scored (those that count
 *  toward progress and milestones — pace is shown but can't be measured, so it never blocks "Ready to peak"),
 *  progress (0–1 over measured scored benchmarks), milestones }. */
export function assessGoal(goalId, { level, profile, sessions, answers, now = Date.now(), goalTimeSecs = null } = {}) {
  const goal = goalById(goalId);
  if (!goal) return null;
  const lvl = LEVEL_IDS.includes(level) ? level : (LEVEL_IDS.includes(answers?.pursuitGoal?.level) ? answers.pursuitGoal.level : "intermediate");
  const nowMs = typeof now === "number" && now > 1e12 ? now : now * 1000;
  const time = goalTimeSecs ?? answers?.pursuitGoal?.goalTimeSecs ?? null;
  const benchmarks = benchmarksFor(goalId, lvl).map(b => measure(b, { profile, sessions, answers, nowMs, goalTimeSecs: time }));
  const scored = benchmarks.filter(b => !b.informational);
  const measured = scored.filter(b => b.status !== "unmeasured");
  const progress = measured.length ? measured.reduce((a, b) => a + b.pct, 0) / measured.length : 0;
  return { goal, level: lvl, benchmarks, scored, progress: Math.round(progress * 100) / 100, milestones: milestonesFor(scored) };
}
