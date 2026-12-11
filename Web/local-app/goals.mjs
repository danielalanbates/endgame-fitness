// goals.mjs — pursuit goals: pick a goal to pursue and the app guides you from where you are now to
// that goal, automatically. A goal is stored in the Build Your Program answers (pursuitGoal) so it
// syncs with the rest of the answers and the program re-derives from it; there is no separate store.
// Pure (no DOM): the catalog, goal → answers derivation, benchmark tables and assessment from the
// data the app already has (5RMs, logged sessions, skills, schedule). No coach chat involved.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { normalizeAnswers, PRIORITY_IDS } from "./program-generator.mjs";
import { e1RM } from "./smart-coach.mjs";
import { SKILL_IDS } from "./gymnastics.mjs";

// ---------- Honesty ----------
// The benchmarks below are the app's own training targets, NOT official qualifying standards.
// CrossFit Games and HYROX spots are earned through their actual qualifiers; this section trains
// you toward being competitive and cannot guarantee a spot. The UI must say so in plain words.
export const GOAL_HONESTY = "These are the app's own training targets, not official qualifying standards. CrossFit Games and HYROX spots are earned through their actual qualifiers — this trains you toward being competitive, it can't guarantee a spot.";

// ---------- Catalog ----------
// priorities: the goal's top priorities, in order. Picking a goal puts these first and keeps the
// player's other priorities after them, in their current order — the goal steers, it doesn't erase.
// benchmarks: what the goal demands. Targets that scale with the athlete are functions of
// { bw (lb), sex, goalTimeSecs } and return the target in the benchmark's unit, rounded sensibly.
const BW = (male, female) => ({ male, female, unspecified: (male + female) / 2 });
const rel = (male, female) => ({ bw, sex }) => Math.round(bw * BW(male, female)[sex] / 5) * 5;
const fixed = (male, female) => ({ sex }) => BW(male, female)[sex];
export const PURSUIT_GOALS = [
  {
    id: "crossfit-games", name: "CrossFit Games athlete", icon: "🏆",
    blurb: "Train toward competing at the CrossFit Games: elite strength, gymnastics skill and engine, all at once.",
    priorities: ["sport", "conditioning", "strength"],
    benchmarks: [
      { key: "squat", label: "Back squat 1RM", kind: "lift", match: ["Back Squats"], target: rel(2.0, 1.6), unit: "lb" },
      { key: "deadlift", label: "Deadlift 1RM", kind: "lift", match: ["Deadlifts"], target: rel(2.5, 2.0), unit: "lb" },
      { key: "cleanjerk", label: "Clean & jerk 1RM", kind: "lift", match: ["Clean and Jerk"], target: rel(1.5, 1.15), unit: "lb" },
      { key: "snatch", label: "Snatch 1RM", kind: "lift", match: ["Power Snatch", "Snatch"], target: rel(1.15, 0.9), unit: "lb" },
      { key: "pullups", label: "Strict pull-ups, unbroken", kind: "reps", match: ["Pull-ups"], target: fixed(20, 15), unit: "reps" },
      { key: "muscleup", label: "Muscle-ups", kind: "skill", skill: "muscleUp", target: () => 1, unit: "" },
      { key: "hspu", label: "Handstand push-ups", kind: "skill", skill: "hspu", target: () => 1, unit: "" },
      { key: "pistol", label: "Pistol squat", kind: "skill", skill: "pistol", target: () => 1, unit: "" },
      { key: "zone2", label: "Zone 2 per week", kind: "minutes-week", target: () => 180, unit: "min" },
      { key: "longest", label: "Longest single session", kind: "minutes-session", target: () => 90, unit: "min" },
      { key: "metcon", label: "Metcon sessions per week", kind: "sessions-week", target: () => 2, unit: "/wk" },
    ],
  },
  {
    id: "crossfit-regionals", name: "CrossFit Regionals athlete", icon: "🥇",
    blurb: "Train toward a CrossFit Regional (Semifinal) level: strong, skilled and conditioned, a step below Games numbers.",
    priorities: ["sport", "strength", "conditioning"],
    benchmarks: [
      { key: "squat", label: "Back squat 1RM", kind: "lift", match: ["Back Squats"], target: rel(1.7, 1.35), unit: "lb" },
      { key: "deadlift", label: "Deadlift 1RM", kind: "lift", match: ["Deadlifts"], target: rel(2.1, 1.7), unit: "lb" },
      { key: "cleanjerk", label: "Clean & jerk 1RM", kind: "lift", match: ["Clean and Jerk"], target: rel(1.25, 1.0), unit: "lb" },
      { key: "snatch", label: "Snatch 1RM", kind: "lift", match: ["Power Snatch", "Snatch"], target: rel(0.95, 0.75), unit: "lb" },
      { key: "pullups", label: "Strict pull-ups, unbroken", kind: "reps", match: ["Pull-ups"], target: fixed(15, 12), unit: "reps" },
      { key: "muscleup", label: "Muscle-ups", kind: "skill", skill: "muscleUp", target: () => 1, unit: "" },
      { key: "hspu", label: "Handstand push-ups", kind: "skill", skill: "hspu", target: () => 1, unit: "" },
      { key: "pistol", label: "Pistol squat", kind: "skill", skill: "pistol", target: () => 1, unit: "" },
      { key: "zone2", label: "Zone 2 per week", kind: "minutes-week", target: () => 150, unit: "min" },
      { key: "longest", label: "Longest single session", kind: "minutes-session", target: () => 75, unit: "min" },
      { key: "metcon", label: "Metcon sessions per week", kind: "sessions-week", target: () => 2, unit: "/wk" },
    ],
  },
  {
    id: "hyrox-nationals", name: "HYROX Nationals athlete", icon: "🏅",
    blurb: "Train toward HYROX Nationals: run fast between stations and stay strong through all eight of them.",
    priorities: ["conditioning", "strength", "sport"],
    benchmarks: [
      { key: "squat", label: "Back squat 1RM", kind: "lift", match: ["Back Squats"], target: rel(1.75, 1.4), unit: "lb" },
      { key: "deadlift", label: "Deadlift 1RM", kind: "lift", match: ["Deadlifts"], target: rel(2.25, 1.8), unit: "lb" },
      { key: "zone2", label: "Zone 2 per week", kind: "minutes-week", target: () => 180, unit: "min" },
      { key: "longest", label: "Longest single session", kind: "minutes-session", target: () => 120, unit: "min" },
      { key: "metcon", label: "Metcon sessions per week", kind: "sessions-week", target: () => 2, unit: "/wk" },
    ],
  },
  {
    id: "marathon", name: "Marathon runner", icon: "🏃",
    blurb: "Train to finish a marathon: build the weekly volume and the long run, and keep enough strength to stay healthy.",
    priorities: ["conditioning", "longevity", "muscle"],
    benchmarks: [
      { key: "squat", label: "Back squat 1RM", kind: "lift", match: ["Back Squats"], target: rel(1.25, 1.0), unit: "lb" },
      { key: "weekly", label: "Running per week", kind: "minutes-week", target: () => 240, unit: "min" },
      { key: "longest", label: "Longest run", kind: "minutes-session", target: () => 150, unit: "min" },
    ],
  },
  {
    id: "marathon-time", name: "Marathon runner with a goal time", icon: "⏱️",
    blurb: "Train to run a marathon in a goal time: the pace, weekly volume and long run are all worked out from that time.",
    needsTime: true,
    priorities: ["conditioning", "longevity", "muscle"],
    benchmarks: [
      { key: "pace", label: "Required average pace", kind: "pace", needsTime: true, target: ctx => marathonPace(ctx.goalTimeSecs).perMileSecs, unit: "/mi" },
      { key: "weekly", label: "Running per week", kind: "minutes-week", needsTime: true, target: ctx => marathonWeeklyMinutes(ctx.goalTimeSecs), unit: "min" },
      { key: "longest", label: "Longest run", kind: "minutes-session", target: () => 150, unit: "min" },
      { key: "squat", label: "Back squat 1RM", kind: "lift", match: ["Back Squats"], target: rel(1.25, 1.0), unit: "lb" },
    ],
  },
];
export const goalById = id => PURSUIT_GOALS.find(g => g.id === id) || null;
export const goalName = id => goalById(id)?.name || "No pursuit goal";
// To add a goal: add one entry above (id, name, icon, blurb, priorities, benchmarks). Nothing else
// needs to change — the catalog drives the section, the derivation and the assessment.

/** A stored pursuit goal: { id, marathonTimeSecs? } or null. Marathon times are 2:00:00–6:00:00. */
export function normalizePursuitGoal(v) {
  if (!v || typeof v !== "object") return null;
  const g = goalById(v.id);
  if (!g) return null;
  if (!g.needsTime) return { id: g.id };
  const t = Number(v.marathonTimeSecs);
  if (!Number.isInteger(t) || t < 2 * 3600 || t > 6 * 3600) return null;
  return { id: g.id, marathonTimeSecs: t };
}
/** "3:30:00" or "3:30" (hours:minutes) → seconds, or null. Marathon times are 2:00:00–6:00:00. */
export function parseGoalTime(text) {
  const s = String(text || "").trim();
  let m = /^(\d+):([0-5]\d):([0-5]\d)$/.exec(s);
  if (m) { const secs = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]); return secs >= 2 * 3600 && secs <= 6 * 3600 ? secs : null; }
  m = /^(\d+):([0-5]\d)$/.exec(s);
  if (m) { const secs = Number(m[1]) * 3600 + Number(m[2]) * 60; return secs >= 2 * 3600 && secs <= 6 * 3600 ? secs : null; }
  return null;
}
export const formatGoalTime = secs => { const h = Math.floor(secs / 3600), m = Math.floor(secs % 3600 / 60), s = secs % 60; return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`; };
const fmtPace = secs => `${Math.floor(secs / 60)}:${String(Math.round(secs % 60)).padStart(2, "0")}`;
export const MARATHON_MILES = 26.21875, MARATHON_KM = 42.195;
/** Required average pace for a marathon goal time. Exact arithmetic: 26.21875 miles / 42.195 km. */
export function marathonPace(goalTimeSecs) {
  const perMileSecs = goalTimeSecs / MARATHON_MILES, perKmSecs = goalTimeSecs / MARATHON_KM;
  return { perMileSecs, perKmSecs, perMileText: `${fmtPace(perMileSecs)}/mi`, perKmText: `${fmtPace(perKmSecs)}/km` };
}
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

// ---------- Goal → answers ----------
// Picking a goal puts its top priorities first and keeps the player's other priorities after them, in
// their current order. Clearing a goal keeps the ranking as it is — the goal stops steering, but the
// player's own order is never rewritten for them. Everything else in the answers is untouched.
/** Answers with this goal applied (goal: {id, marathonTimeSecs?} or null to clear). */
export function applyGoalToAnswers(answers, goal) {
  const a = normalizeAnswers(answers || {});
  const g = normalizePursuitGoal(goal);
  a.pursuitGoal = g;
  if (!g) return a;
  const top = goalById(g.id).priorities;
  a.priorities = [...new Set([...top, ...a.priorities.filter(id => PRIORITY_IDS.includes(id))])];
  return a;
}
/** One plain-words line for the Program page: what the goal changed and what it didn't. */
export function goalDirectionText(goal) {
  if (!goal) return "";
  const g = goalById(goal.id);
  const top = g.priorities.map(id => ({ muscle: "Build muscle", strength: "Get stronger", longevity: "Longevity", mobility: "Mobility", fatloss: "Lose fat", conditioning: "Conditioning", sport: "Sport performance" })[id]);
  const time = g.needsTime ? ` Goal time ${formatGoalTime(goal.marathonTimeSecs)} — required pace ${marathonPace(goal.marathonTimeSecs).perMileText} (${marathonPace(goal.marathonTimeSecs).perKmText}).` : "";
  return `Pursuit goal: ${g.name}. The program leads with ${top.join(" > ")} and the mesocycle follows that direction.${time} Your schedule, equipment and injuries are unchanged.`;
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
const inWindow = (s, nowMs, days) => { const at = toMs(s.date); return Number.isFinite(at) && at <= nowMs && nowMs - at <= days * DAY; };
/** { weekMin, longestMin, metconPerWeek } from logged sessions. */
function conditioningFrom(sessions, nowMs) {
  const week = (sessions || []).filter(s => inWindow(s, nowMs, 7));
  const month = (sessions || []).filter(s => inWindow(s, nowMs, 28));
  const weekMin = Math.round(week.reduce((a, s) => a + cardioMinutesOfSession(s), 0));
  const longestMin = Math.round(Math.max(0, ...month.map(cardioMinutesOfSession)));
  const metconPerWeek = week.filter(s => (s.exercises || []).some(e => e.kind === "metcon")).length;
  return { weekMin, longestMin, metconPerWeek };
}
/** The athlete's context for targets: bodyweight (lb) and sex. */
function assessCtx(profile, answers, goal) {
  return { bw: Number(profile?.bodyWeight || profile?.initialWeight) || 180,
    sex: ["male", "female"].includes(answers?.sex) ? answers.sex : "unspecified",
    goalTimeSecs: goal?.marathonTimeSecs || null };
}
/** One benchmark, measured. current null = not measured yet. */
function measure(b, { profile, sessions, answers, nowMs, goalTimeSecs }) {
  const ctx = { ...assessCtx(profile, answers, answers?.pursuitGoal), goalTimeSecs: goalTimeSecs ?? answers?.pursuitGoal?.marathonTimeSecs ?? null };
  // A goal-time marathon with no time entered yet can't have pace/volume targets worked out.
  if (b.needsTime && ctx.goalTimeSecs == null)
    return { ...b, target: null, current: null, status: "unmeasured", pct: 0, note: "Enter a goal time to work out this target." };
  const target = b.target(ctx);
  if (b.kind === "lift") {
    const logged = bestE1RM(sessions, b.match);
    const anchor = { "Back Squats": "squat5RM", Deadlifts: "deadlift5RM" }[b.match[0]];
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
  if (b.kind === "minutes-week" || b.kind === "minutes-session" || b.kind === "sessions-week") {
    const c = conditioningFrom(sessions, nowMs);
    const current = b.kind === "minutes-week" ? c.weekMin : b.kind === "minutes-session" ? c.longestMin : c.metconPerWeek;
    return { ...b, target, current, status: current >= target ? "met" : "progress", pct: Math.min(1, current / target), note: null };
  }
  if (b.kind === "pace") {
    const pace = marathonPace(ctx.goalTimeSecs);
    return { ...b, target, current: null, status: "unmeasured", pct: 0,
      note: "Not measured yet — the app doesn't track run distances, so it can't measure your pace. Log your runs as Zone 2 sessions and the weekly volume below still counts.",
      targetText: `${pace.perMileText} (${pace.perKmText})`, currentText: null };
  }
  return { ...b, target, current: null, status: "unmeasured", pct: 0, note: "Not measured yet." };
}
/** Milestone stages for an assessment: met-fraction thresholds with what's still short. */
export function milestonesFor(benchmarks) {
  const met = benchmarks.filter(b => b.status === "met").length, total = benchmarks.length;
  const frac = total ? met / total : 0;
  const short = benchmarks.filter(b => b.status !== "met");
  const stages = [
    { name: "Build the base", at: 0.5, blurb: "Half the benchmarks met — the foundation is in." },
    { name: "Get competitive", at: 0.75, blurb: "Three quarters met — you're in the mix." },
    { name: "Ready to peak", at: 1, blurb: "Every benchmark met — time to peak for it." },
  ];
  return stages.map(s => ({ ...s, done: frac >= s.at, met, total,
    next: !s.done && short.length ? short[0].label : null }));
}
/** Full assessment for a goal: { goal, benchmarks (measured), progress (0–1 over measured benchmarks), milestones }. */
export function assessGoal(goalId, { profile, sessions, answers, now = Date.now(), goalTimeSecs = null } = {}) {
  const goal = goalById(goalId);
  if (!goal) return null;
  const nowMs = typeof now === "number" && now > 1e12 ? now : now * 1000;
  const time = goalTimeSecs ?? answers?.pursuitGoal?.marathonTimeSecs ?? null;
  const benchmarks = goal.benchmarks.map(b => measure(b, { profile, sessions, answers, nowMs, goalTimeSecs: time }));
  const measured = benchmarks.filter(b => b.status !== "unmeasured");
  const progress = measured.length ? measured.reduce((a, b) => a + b.pct, 0) / measured.length : 0;
  return { goal, benchmarks, progress: Math.round(progress * 100) / 100, milestones: milestonesFor(benchmarks) };
}
