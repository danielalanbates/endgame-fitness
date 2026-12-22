// program-model.mjs — the single-program model: every player trains ONE program built by program-generator.mjs from
// their Build Your Program answers. Pure (no DOM): installing a program, migrating old saves (library / combined /
// wizard / quick / custom programs) to a generated one, the calendar mesocycle position, per-week workout
// prescriptions (sets, target RIR, rest, starting loads), plain-words explanations and engine-approved swaps.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import * as PG from "./program-generator.mjs";
import * as GL from "./goals.mjs";
import { goalPlan, cardioMinutesOf } from "./goal-plan.mjs";
import * as SP from "./smart-planner.mjs";
import * as J from "./joints.mjs";
import { coachContext, prescribe, state as coachState, e1RM, load as loadAt, roundToLoadable } from "./smart-coach.mjs";
import { planFor, WEEKDAYS, normalizeName } from "./plan-text.mjs";
import * as PR from "./pain-rules.mjs";
import * as PH from "./pain-hold.mjs";
import * as MC from "./micro-cycle.mjs";
import * as RH from "./rehab.mjs"; // staged rehab plans: review, easing, move lists
import { settleAway } from "./away.mjs";
import { stampDays, sameWorkout } from "./rolling.mjs";
import { volumeFactor, scaleCalibration } from "./skip-reasons.mjs";
import { lastLimiter } from "./tools.mjs";

export const PROGRAM_NAME = "My Program";
/** Bump when the program model changes in a way every saved program must be rebuilt for. */
export const MODEL_VERSION = 22; // 22: staged rehab plans (rehab.mjs screens + wiring), ankle injury area, skill drills carry exactly LADDER areas (program-generator.mjs, smart-planner.mjs); 21: every ranked goal shapes the program — all priorities propose week templates, rank 4+ earns finisher/power blocks and joint care, coverage flags span the whole ranking (program-generator.mjs); 20: rehab drills open lifting days while an injury is active; 19: headache/abdomen/chest pain steer the program; 18: tracked goals — custom programs can measure a goal without ceding priorities (program-generator.mjs, views-goals.mjs). — body parts train ~1.5x volume, explosive/lactate focuses bend the strength-day mix (program-generator.mjs). // 4: weekly joint repeat limits (joints.mjs); 5: extra sessions by priority, session length from the work, daily time limit; 6: bodyweight skill drills never get a load, skill reps read correctly ("5 each leg") ; 7: the goal drives the training (goal-plan.mjs), overrides and limits banners, CrossFit Olympic lifts, metcons and skills — saved generated programs rebuild from their answers, mesocycle week kept; 8: every cardio block names ONE purposefully chosen activity with its reason (cardio-modality.mjs), never a "pick any" list; 9: "Band-Assisted Pull-ups" is written with its hyphen, not "Band -Assisted"; 10: a hurt elbow keeps out every press, row, pull-up, curl and triceps move (injuryFlags in program-generator.mjs), not seven named lifts; 11: mobility moves that close a training day (cooldowns) are one set, "1x10" not "2x10" (smart-planner.mjs drills); 12: strongman goals train real events with equipment substitutes (strongman.mjs), and answers carry the goal-or-custom priority mode; 13: bands are used last — weekly joint limits and already-used-today no longer promote band work over an available free-weight option (smart-planner.mjs ranked); 14: warm-ups adapt to age, injury history and pain stops — more drills and a longer raise with age and when anything is hurt, pain-stop areas ruled out of drills, fewer reps per drill at 55+ (smart-planner.mjs strengthWarmup/warmDrillItems); 15: injured days backfill the allotted time — extra sets on the surviving lifts and a joint-safe conditioner (smart-planner.mjs strengthItems/build); 16: training intensity — maxTime fills the session with raised set caps and an extra move, allOut adds MRV volume targets and a harder RIR wave (program-generator.mjs, smart-planner.mjs makeCtx). BUMP THIS whenever generated programs change (tests/model-version.test.mjs fails until you do)
const DAY = 864e5;

// ---------- Answers ----------
const GOAL_PRIORITY = { "Build Muscle": "muscle", "Get Stronger": "strength", "Lose Weight": "fatloss", "Improve Endurance": "conditioning",
  "Increase Flexibility": "mobility", Longevity: "longevity" };
/** Onboarding goals (in the order picked) pre-order the priority ranking; the rest keep the default order. */
export function prioritiesFromGoals(goals = []) {
  const out = [];
  for (const g of goals) { if (g === "General Fitness") out.push("longevity", "strength", "muscle"); else if (GOAL_PRIORITY[g]) out.push(GOAL_PRIORITY[g]); }
  return PG.normalizeAnswers({ priorities: [...new Set(out)] }).priorities;
}
/** One experience question: the option sets both the Mac experience level and the generator's training years. */
export const EXPERIENCE_OPTIONS = [["Beginner", 0, "Under 1 year", "🌱"], ["Intermediate", 1, "1–2 years", "💪"], ["Advanced", 3, "3–5 years", "⚡"], ["Expert", 6, "6+ years", "🏆"]];
export const yearsFor = level => (EXPERIENCE_OPTIONS.find(o => o[0] === level) || EXPERIENCE_OPTIONS[0])[1];
export const levelFor = years => PG.experienceFor(years);

/** Answers for a player: saved Build Your Program answers, or ones derived from the profile (flagged for review). */
export function answersFor(t, g = {}) {
  if (t.programming && typeof t.programming === "object" && Array.isArray(t.programming.priorities)) return { answers: PG.normalizeAnswers(t.programming), derived: false };
  const prof = t.profile || {};
  const goals = prof.primaryGoals?.length ? prof.primaryGoals : g.trainingGoal ? [g.trainingGoal] : [];
  const days = new Set((t.schedule || []).map(w => String(w.dayOfWeek || "").split(" · ")[0]).filter(d => WEEKDAYS.includes(d)));
  const daysPerWeek = days.size >= 2 ? days.size : (t.trainingWeekdays?.length >= 2 ? t.trainingWeekdays.length : 4);
  const answers = PG.normalizeAnswers({ priorities: prioritiesFromGoals(goals), age: prof.age || 35, sex: "unspecified",
    trainingYears: yearsFor(prof.experienceLevel || g.experienceLevel), equipment: prof.availableEquipment || g.equipmentLevel || "Full Gym",
    daysPerWeek, sessionLength: 60, injuries: [] });
  return { answers, derived: true };
}

// ---------- Installing ----------
/** Monday 00:00 (local) of the week holding `ms`. */
export function weekStart(ms) {
  const d = new Date(ms); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}
/** Puts a generated program in place: one weekly schedule, the generator's mesocycle starting this calendar week. */
/** opts.continueMeso: keep the current mesocycle week (the new program applies from today); otherwise restart at week 1. */
export function installProgram(t, program, now = Date.now(), { continueMeso = false } = {}) {
  const a = program.answers, rolling = a.scheduleMode === "rolling";
  const keepCycle = continueMeso && t.cycleStartDay != null;
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  stampDays(t); // pin each finished session to its day number while the old schedule still names it: the rebuild may rename days (rolling.mjs)
  Object.assign(t, { programming: program.requested ? { ...a, ...program.requested } : a, customProgram: program, schedule: PG.toSchedule(program), programName: PROGRAM_NAME,
    mesoPhases: PG.mesoPhasesFor(program), scheduleMode: rolling ? "rolling" : "weekly", cycleDaysOn: a.daysOn, cycleDaysOff: a.daysOff,
    trainingWeekdays: rolling ? [] : [...new Set(program.days.map(d => d.weekday).filter(Boolean))],
    rotationIndexed: false, cycleStartDay: keepCycle ? t.cycleStartDay : weekStart(now), rollingStartDay: keepCycle && t.rollingStartDay != null ? t.rollingStartDay : today.getTime(), programEditedByUser: false, programModel: MODEL_VERSION });
  trackInjuries(t, now);
  delete t.programConfig;
  delete t.programUpdateNotice;
  return program;
}
/** Pain "stop" keys for a rebuild: the flagged movements, plus every catalog lift that loads a stop-level
 *  area (pain-rules.mjs stopAreas): a hurt shoulder routes around every shoulder-loading lift, not just the
 *  one named lift. The list travels with the program so swap and substitute suggestions respect it too.
 *  opts (pain-hold.mjs): `holdDays` how long a stop lasts (28 by default), `extra` check-in pain events (they act through their
 *  area only), `boundarySec` the start of this microcycle: whatever was held then stays held until the next cycle starts. */
export function painAvoidKeys(pain, nowSec = Math.floor(Date.now() / 1000), { holdDays = PR.DEFAULT_HOLD_DAYS, extra = [], boundarySec = null } = {}) {
  const avoid = [];
  const at = sec => {
    avoid.push(...PR.avoidKeys(PR.restrictionsByKey(pain || [], sec, { holdDays })));
    for (const area of PR.stopAreas([...(pain || []), ...extra], sec, { holdDays }))
      for (const m of SP.CATALOG)
        if (PG.injuryFlags(m.name).includes(area)) avoid.push(PR.painKey(m.name));
  };
  at(nowSec);
  if (boundarySec != null && boundarySec < nowSec) at(boundarySec);
  return [...new Set(avoid)];
}
/** The pain "stop" keys for player `t` now: hold length by goal level, check-ins counted, releases at the start of a microcycle (pain-hold.mjs). */
export function holdAvoidKeys(t, now = Date.now()) {
  const h = PH.holdInputs(t, now);
  return painAvoidKeys(h.pain, Math.floor(now / 1000), { holdDays: h.holdDays, extra: h.checkins, boundarySec: h.boundary });
}
/** The areas pain currently stops for player `t` now (same inputs as the stop keys): warm-ups route around them too. */
export function holdPainAreas(t, now = Date.now()) {
  const h = PH.holdInputs(t, now);
  return PR.stopAreas([...h.pain, ...h.checkins], Math.floor(now / 1000), { holdDays: h.holdDays });
}
/**
 * When each injury the player ticked was first noted (`t.injurySince`, ms), so pain-hold.mjs can let it come off once the check-ins
 * have been clean for a full hold. `t.injuryAsked` is from the old "Is it better?" card (before 7.51.0) and is only tidied away here.
 * An injury that is no longer ticked loses its dates.
 * Returns true when anything changed (the caller saves).
 */
export function trackInjuries(t, now = Date.now()) {
  const areas = t.programming?.injuries || [], since = { ...(t.injurySince || {}) }, asked = { ...(t.injuryAsked || {}) };
  let changed = false;
  for (const a of areas) if (!since[a]) { since[a] = now; changed = true; }
  for (const a of Object.keys(since)) if (!areas.includes(a)) { delete since[a]; delete asked[a]; changed = true; }
  if (changed) { t.injurySince = since; t.injuryAsked = asked; }
  return changed;
}
/**
 * A pain "stop" lasts a hold (pain-hold.mjs: 28 days for a beginner down to 7 for a competitor), but the program only changed when pain was saved, so the moves it kept out stayed out
 * until the next rebuild. This compares the list the program was built with (`customProgram.avoid`) with today's, and rebuilds (current
 * mesocycle week kept) when they differ: moves whose pain has cleared come back on their own. Deferred while a workout is in progress.
 * Returns true when the program was rebuilt (the caller saves).
 */
export function refreshPainExpiry(t, now = Date.now()) {
  const p = t.customProgram;
  if (!p || p.source !== "generated" || !t.programming || t.active) return false;
  const have = new Set(p.avoid || []), want = new Set(holdAvoidKeys(t, now));
  if (have.size === want.size && [...have].every(k => want.has(k))) return false;
  accommodatePain(t, now);
  return true;
}
/**
 * A "too hard" skip lowers weekly volume for four weeks (skip-reasons.mjs volumeFactor). When the factor the program was built with
 * differs from today's (a skip aged out), rebuild with the current mesocycle week kept, so the sets build back up on their own.
 * Returns true when the program was rebuilt (the caller saves).
 */
export function refreshSkipVolume(t, now = Date.now()) {
  const p = t.customProgram;
  if (!p || p.source !== "generated" || !t.programming || t.active) return false;
  if ((p.skipVolume ?? 1) === volumeFactor(t.workoutSkips, now)) return false;
  buildFromAnswers(t, t.programming, now, { continueMeso: true });
  return true;
}
/**
 * Ticked injuries whose check-ins have been clean for a full hold come off on their own at the start of a microcycle
 * (pain-hold.mjs injuriesToRelease; the "It's better" button is gone, 7.51.0). Returns true when any came off (the caller saves).
 */
export function releaseInjuries(t, now = Date.now()) {
  let any = false;
  const planned = new Set(Object.keys(t.programming?.rehab || {}));
  for (const area of PH.injuriesToRelease(t, now)) {
    if (planned.has(area)) continue; // a staged plan graduates through review, not through the hold expiry
    any = clearInjury(t, area, now, `Your check-ins have said your ${area.toLowerCase()} feels fine, so the moves that load it are back. Tick it again under Build Your Program if it starts to hurt.`) || any;
  }
  return any;
}
/** Un-ticks the injury and rebuilds around the remaining answers, keeping the mesocycle week. Pain logged within its hold still keeps its own moves out. */
export function clearInjury(t, area, now = Date.now(), text = `Your ${area.toLowerCase()} is marked better, so the moves that load it can come back.`) {
  const before = t.customProgram, a = t.programming;
  if (!before || before.source !== "generated" || !a?.injuries?.includes(area)) return false;
  const after = buildFromAnswers(t, { ...a, injuries: a.injuries.filter(x => x !== area) }, now, { continueMeso: true });
  t.prefs ||= {}; t.prefs.log ||= [];
  t.prefs.log.unshift({ at: now, kind: "injury", text });
  t.prefs.log = t.prefs.log.slice(0, 20);
  t.lastRebuild = { at: now, changes: explainChanges(before, after) };
  return true;
}
/**
 * Moves each rehab plan on, back or off (rehab.mjs review) from the sessions done and every pain report since the stage
 * began, then rebuilds with the mesocycle week kept. The usual lifts only come back at the start of a microcycle, like
 * every other release. Returns what happened: [{ area, change: "up" | "back" | "done", stage }].
 */
export function refreshRehab(t, now = Date.now()) {
  const a = t.programming, p = t.customProgram, plans = Object.entries(a?.rehab || {});
  if (!plans.length || p?.source !== "generated" || t.active) return [];
  const readings = PH.checkinReadings(t.sessions, Math.floor(now / 1000)), next = { ...a.rehab }, events = [];
  const cycleStart = PH.cycleStartSec(t, now) * 1000, midCycle = (t.sessions || []).some(s => Date.parse(s.date) >= cycleStart);
  let injuries = a.injuries;
  for (const [area, plan] of plans) {
    const reports = [...readings.filter(r => r.hurt[area] != null || r.clean).map(r => ({ at: r.at * 1000, n: r.hurt[area] ?? 0 })),
      ...(t.pain || []).filter(e => e.area === area).map(e => ({ at: e.at * 1000, n: e.severity }))];
    const r = RH.review(plan, { reports, sessions: t.sessions, area }, now);
    if (!r.change || (r.change === "up" && r.plan.stage === 4 && midCycle)) continue;
    if (r.change === "done") { delete next[area]; injuries = injuries.filter(x => x !== area); } else next[area] = r.plan;
    events.push({ area, change: r.change, stage: r.plan.stage, seeClinician: r.seeClinician });
  }
  if (!events.length) return [];
  buildFromAnswers(t, { ...a, rehab: next, injuries }, now, { continueMeso: true });
  t.prefs ||= {}; t.prefs.log ||= [];
  for (const e of events) t.prefs.log.unshift({ at: now, kind: "rehab", text: rehabNews(e) });
  t.prefs.log = t.prefs.log.slice(0, 20);
  return events;
}
export const rehabNews = e => {
  const area = e.area, stage = RH.STAGES[e.stage - 1]?.name;
  return e.change === "done" ? `${area} rehab finished. Your full program is back.`
    : e.change === "up" ? (e.stage === 4 ? `${area} rehab: last stage. Your usual lifts are back at 60% and climb each week.` : `${area} rehab: on to ${stage}.`)
    : `${area} rehab: back to ${stage}. It got too sore, so this week is easier.${e.seeClinician ? " Have a clinician look at it." : ""}`;
};
/** Starts, restarts or replaces the rehab plan of one joint, ticks it as an injury when it isn't, and rebuilds around it. */
export function startRehab(t, area, intake, now = Date.now()) {
  if (!RH.hasPlan(area) || !t.programming) return null;
  const a = t.programming, plan = RH.startPlan(intake, now);
  if (plan.flags?.length) return { ...plan, blocked: true }; // red flags: no plan, clinician first; nothing rebuilds
  const rehab = { ...(a.rehab || {}), [area]: plan };
  buildFromAnswers(t, { ...a, injuries: [...new Set([...(a.injuries || []), area])], rehab }, now, { continueMeso: t.customProgram?.source === "generated" });
  return plan;
}
/** The player's 0 to 10 after rehab. Kept with the plan, so it syncs with the answers. */
export function scoreRehab(t, area, n, now = Date.now()) {
  const plan = t.programming?.rehab?.[area]; if (!plan) return [];
  plan.scores = [...(plan.scores || []).filter(s => new Date(s.at).toDateString() !== new Date(now).toDateString()), { at: now, n }].slice(-20); // one a day: the latest answer counts
  if (t.customProgram?.rehab?.[area]) t.customProgram.rehab[area].scores = plan.scores;
  return refreshRehab(t, now);
}
/** Ends a rehab plan and unticks the joint, rebuilding around the remaining answers. */
export function endRehab(t, area, now = Date.now()) {
  const a = t.programming;
  if (!a?.rehab?.[area]) return false;
  const { [area]: _, ...rehab } = a.rehab;
  buildFromAnswers(t, { ...a, rehab, injuries: a.injuries.filter(x => x !== area) }, now, { continueMeso: true });
  return true;
}
/** Builds and installs the program for these answers (onboarding and "Rebuild my program"). */
export function buildFromAnswers(t, answers, now = Date.now(), opts = {}) {
  // "Workouts are too hard" skips in the last 4 weeks scale every muscle's weekly sets down (skip-reasons.mjs volumeFactor); MEV floors
  // and MRV caps still hold. The factor travels with the program so ensureProgram can rebuild when it lapses.
  const skipVolume = volumeFactor(t.workoutSkips, now);
  const calibration = scaleCalibration(PG.calibrateGroups(t.sessions), skipVolume);
  const zone2 = PG.zone2Adjustment(t.sessions);
  // Movements with a pain "stop" flag never come back in a rebuild, and the flag list travels with the program so
  // swap and substitute suggestions respect it too (tests: program-pain.test.mjs). The stop areas travel too so
  // warm-ups route around them and add extra prep (tests: warmup-personal.test.mjs).
  const avoid = holdAvoidKeys(t, now);
  const painAreas = holdPainAreas(t, now);
  const built = PG.generateProgram(answers, { calibration, zone2: zone2.delta ? zone2 : null, avoid, painAreas });
  built.avoid = avoid;
  if (skipVolume !== 1) built.skipVolume = skipVolume;
  return installProgram(t, applyLearned(built, t.prefs), now, opts);
}
/** Plain-words lines for what a pain accommodation changed, for the "What your program learned" log.
 *  Only pain-driven changes are blamed on pain: a lift goes out because its own reports stopped it, or
 *  because it loads a stop-level area; anything else that moved is a training change, and says so. */
function accommodationNotes(before, after, pain, nowSec, { holdDays = PR.DEFAULT_HOLD_DAYS, extra = [], released = [] } = {}) {
  const was = new Set(lifts(before).map(it => it.name)), is = new Set(lifts(after).map(it => it.name));
  const removed = [...was].filter(n => !is.has(n)), added = [...is].filter(n => !was.has(n));
  const areas = PR.stopAreas([...(pain || []), ...extra], nowSec, { holdDays });
  const latestArea = key => { const evs = (pain || []).filter(e => e.key === key && e.area); return evs.length ? evs.sort((a, b) => b.at - a.at)[0].area : null; };
  const patternOf = n => SP.CATALOG.find(m => m.name === n)?.pattern;
  const pool = [...added], out = [];
  // Lifts that are back because the pain that kept them out cleared: they come first, and the stand-in
  // that held their slot steps aside without its own note (the "What changed" card lists it).
  for (const name of [...pool]) {
    if (!(before.avoid || []).includes(PR.painKey(name))) continue;
    const fine = PG.injuryFlags(name).find(f => released.includes(f));
    out.push(fine ? `${name} is back in your program — your check-ins say your ${fine.toLowerCase()} feels fine.`
      : `${name} is back in your program — the pain reports that kept it out have cleared.`);
    pool.splice(pool.indexOf(name), 1);
    const standIn = removed.findIndex(r => patternOf(r) && patternOf(r) === patternOf(name));
    if (standIn >= 0) removed.splice(standIn, 1);
  }
  for (const name of removed) {
    const pi = pool.findIndex(a => patternOf(a) && patternOf(a) === patternOf(name));
    const replacement = pi >= 0 ? pool.splice(pi, 1)[0] : null;
    const area = latestArea(PR.painKey(name)) || PG.injuryFlags(name).filter(f => areas.includes(f))[0];
    const ownStop = (before.avoid || []).includes(PR.painKey(name));
    const why = area ? `it loads your ${area.toLowerCase()}`
      : ownStop ? "pain reports on it"
      : "your logged training changed the prescription";
    out.push(replacement
      ? `${name} removed (${why}) — replaced with ${replacement}.`
      : `${name} removed (${why}) — no safe replacement fit, so that day has one fewer lift.`);
  }
  if (!out.length) out.push("Your program adjusted for the latest pain reports.");
  return out;
}
/**
 * Automatic injury accommodation: rebuilds the generated program from everything the engine already knows
 * (questionnaire answers, pain history, logged sessions and progression, equipment, schedule) whenever the
 * pain log changed what the program should contain — no rebuild button, no questions, no coach. The current
 * mesocycle week is kept (continueMeso), so the meso follows the swapped lifts instead of restarting.
 * Watch-level pain needs no rebuild: prescribeSets already eases those lifts (one set fewer, load held)
 * at prescription time. Returns { changed, notes }: notes are plain-words lines for the program-learned log.
 */
export function accommodatePain(t, now = Date.now()) {
  const before = t.customProgram;
  if (!before || before.source !== "generated" || !t.programming) return { changed: false, notes: [] };
  const beforeNames = before.days.map(d => d.items.filter(i => i.kind === "lift").map(i => i.name).join("|")).join(";");
  const after = buildFromAnswers(t, t.programming, now, { continueMeso: true });
  const afterNames = after.days.map(d => d.items.filter(i => i.kind === "lift").map(i => i.name).join("|")).join(";");
  if (beforeNames === afterNames) return { changed: false, notes: [] };
  const h = PH.holdInputs(t, now);
  const notes = accommodationNotes(before, after, h.pain, Math.floor(now / 1000), { holdDays: h.holdDays, extra: h.checkins, released: h.released });
  t.prefs ||= {}; t.prefs.log ||= [];
  for (const text of notes) t.prefs.log.unshift({ at: now, kind: "pain", text });
  t.prefs.log = t.prefs.log.slice(0, 20);
  t.lastRebuild = { at: now, changes: explainChanges(before, after) };
  return { changed: true, notes };
}
/** Re-applies learned swaps (learning.mjs) to a freshly built program, only those the engine still approves. */
export function applyLearned(program, prefs) {
  let p = program;
  for (const s of prefs?.learnedSwaps || []) {
    const at = findLift(p, s.from); if (!at) continue;
    if (swapOptions(p, at[0], at[1]).includes(s.to)) p = applySwap(p, at[0], at[1], s.to);
  }
  return p;
}

// ---------- Migration (single-program model) ----------
/** True when the saved program is not the current generated one (library, combined, wizard, quick, custom, stale, empty). */
export function needsRebuild(t) {
  const p = t.customProgram;
  return !p || p.source !== "generated" || !!t.programConfig || t.programName !== PROGRAM_NAME || !!t.programEditedByUser
    || !(t.schedule || []).length || (t.programModel || 0) < MODEL_VERSION;
}
/**
 * Idempotent: gives an onboarded player a generated program built from their answers. Never touches workout history,
 * XP, records, streaks, quests, achievements, talents, seasons, custom rep ranges or the household. Deferred while a
 * workout is in progress. Returns true when it changed the player's program.
 */
export function ensureProgram(t, g, now = Date.now()) {
  const slid = g?.onboarded ? settleAway(t, now) : 0; // weeks with no workout do not count against the mesocycle (away.mjs)
  if (!g?.onboarded || t.active) return slid > 0;
  const stamped = stampDays(t) > 0; // sessions saved before 7.29.0, or restored from the account, get their day number (rolling.mjs)
  if (!needsRebuild(t)) { const noted = trackInjuries(t, now), healed = releaseInjuries(t, now), lifted = refreshPainExpiry(t, now), eased = !lifted && refreshSkipVolume(t, now); return slid > 0 || stamped || noted || healed || lifted || eased; }
  const had = (t.schedule || []).length ? t.programName || "Custom Schedule" : null;
  const wasGenerated = t.customProgram?.source === "generated" && !t.programConfig && !t.programEditedByUser && had === "My Custom Program";
  const { answers, derived } = answersFor(t, g);
  buildFromAnswers(t, answers, now, { continueMeso: t.customProgram?.source === "generated" });
  if (derived) t.programmingReview = "pending";
  if (had) t.previousProgram = { name: wasGenerated ? null : had, archivedAt: now, kind: wasGenerated ? "rebuilt" : "replaced" };
  return true;
}
/** Runs ensureProgram for every onboarded player in a store; returns how many changed. */
export function migrateStore(store, now = Date.now()) {
  let n = 0;
  for (const p of store.players || []) {
    const t = store.training?.[p.id], g = store.games?.[p.id];
    if (t && ensureProgram(t, g, now)) n++;
  }
  store.programModelV3 = true;
  return n;
}

// ---------- Mesocycle position (calendar) ----------
/** Which phase a 1-based mesocycle week belongs to. */
export function phaseFor(meso, week) {
  let left = week;
  for (const p of meso.phases || []) { if (left <= p.weeks) return p; left -= p.weeks; }
  return meso.phases?.at(-1) || null;
}
/** Current mesocycle week from cycleStartDay (Monday of week 1). After the deload the next mesocycle starts automatically. */
export function mesoPosition(t, now = Date.now()) {
  const p = t.customProgram;
  if (!p?.meso?.weeks?.length) return null;
  const total = p.meso.weeks.length;
  const start = weekStart(t.cycleStartDay ?? now);
  const elapsed = Math.max(0, Math.round((weekStart(now) - start) / (7 * DAY)));
  const index = elapsed % total, wk = p.meso.weeks[index];
  return { week: index + 1, total, cycle: Math.floor(elapsed / total) + 1, deload: !!wk.deload, rir: wk.rir, volumeFactor: wk.volumeFactor,
    phase: phaseFor(p.meso, index + 1), weekStartMs: start + elapsed * 7 * DAY, loadingWeeks: p.meso.loadingWeeks };
}
/** "Repeat this week": the mesocycle slides one week later (a missed or rough week does not count). */
export function pushBackWeek(t) { t.cycleStartDay = weekStart(t.cycleStartDay ?? Date.now()) + 7 * DAY; }
/** "Skip to deload": shifts cycleStartDay so the current calendar week lands on the mesocycle's deload week. */
export function skipToDeload(t, now = Date.now()) {
  const p = t.customProgram;
  const idx = p?.meso?.weeks?.findIndex(w => w.deload) ?? -1;
  if (idx < 0) return false;
  t.cycleStartDay = weekStart(now) - idx * 7 * DAY;
  return true;
}
/** Names of programmed lifts where SmartCoach flags accumulated fatigue (missed reps twice or effort creep). */
export function fatigueFlagged(t) {
  const p = t.customProgram, ses = t.sessions || [];
  if (!p || ses.length < 2) return [];
  const seen = new Set(), out = [];
  for (const d of p.days || []) {
    for (const it of d.items || []) {
      if (it.kind !== "lift") continue;
      const imp = itemImplement(it, p), name = displayName(it.name, imp);
      if (seen.has(name)) continue;
      seen.add(name);
      const key = it.name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      const st = coachState(name, ses) || coachState(it.name, ses) || coachState(key, ses);
      if (st?.needsDeload) out.push(name);
    }
  }
  return out;
}
/** Weekly sets per muscle group for every week of the mesocycle (what the Program page table shows). */
export function mesoTable(program) {
  return program.meso.weeks.map(wk => {
    const days = PG.weekForMeso(program, wk.week);
    const sets = PG.weeklySets({ days });
    return { ...wk, phase: phaseFor(program.meso, wk.week)?.name || "", sets };
  });
}

// ---------- Workout prescriptions ----------
/** Rest between sets, in seconds, from the item's job (heavy compound, compound, accessory, core, circuit). */
export function restFor(it, intensity) {
  if (it.protocol === "myo" || it.protocol === "restpause") return 20;
  if (it.kind !== "lift") return it.kind === "stability" ? 30 : (it.kind === "metcon" ? 60 : 0);
  const compound = SP.isCompound(it.pattern), lo = parseInt(String(it.reps).split("-")[0], 10);
  if (intensity === "circuit") return compound ? 60 : 45;
  if (it.superset) return 60;
  if (it.pattern === "core" || it.pattern === "carry") return 45;
  if (compound && (it.heavyLoad || lo <= 5)) return 180;
  return compound ? 120 : 75;
}
/** A day of the program as planned exercises for mesocycle week `week` (sets scaled, RIR and rest attached). */
// ---------- Implement-first exercise names ("Barbell Split Squats", "Dumbbell Split Squats") ----------
export const IMPLEMENT_LABEL = { barbell: "Barbell", dumbbell: "Dumbbell", kettlebell: "Kettlebell", cable: "Cable", band: "Band", bodyweight: "Bodyweight",
  suspension: "Suspension", medicineBall: "Medicine Ball", slamBall: "Slam Ball", stabilityBall: "Stability Ball", machine: "", pullupBar: "", abWheel: "", gripTrainer: "" };
export const IMPLEMENT_CHIP = { ...IMPLEMENT_LABEL, machine: "Machine", pullupBar: "Bar", abWheel: "Ab Wheel", gripTrainer: "Grip Trainer" };
const IMPL_WORDS = /\b(Barbell|Dumbbell|Kettlebell|Cable|Band|Bodyweight|Suspension|Medicine Ball|Slam Ball|Stability Ball)\b\s*/g;
/** Base names retired in favor of clearer ones: shown everywhere under the new name, programmed under the old. */
export const RENAMED_LIFTS = { "Romanian Deadlifts": "Stiff-Legged Deadlifts", "Dumbbell Romanian Deadlifts": "Dumbbell Stiff-Legged Deadlifts" };
export const renameLift = base => RENAMED_LIFTS[base] || base;
/** Every programmed exercise is written "<Implement> <Exercise>": implement words inside the catalog name are moved to the front. */
export function displayName(base, implement) {
  base = renameLift(base);
  const label = IMPLEMENT_LABEL[implement] ?? "";
  if (!label) return base;
  if (new RegExp(`^${label}[-–]`, "i").test(base)) return base; // "Band-Assisted Pull-ups" already starts with its implement (it used to come out as "Band -Assisted Pull-ups")
  const rest = base.replace(IMPL_WORDS, "").replace(/\s{2,}/g, " ").trim().replace(/^[-–\s]+/, "");
  return rest ? `${label} ${rest}` : base;
}
/** Implements the player owns for a catalog lift, in catalog order (first = the default). */
export function implementsFor(base, program) {
  const m = SP.CATALOG.find(x => x.name === base); if (!m) return [];
  const own = program?.config ? SP.makeCtx(program.config).gear : m.gear;
  return m.gear.filter(g => own.includes(g));
}
export const itemImplement = (it, program) => (it.implement && implementsFor(it.name, program).includes(it.implement) ? it.implement : implementOf(it.name, program));
/** Changes just the implement of one program lift (Program page chips). */
export function setImplement(program, dayIndex, itemIndex, implement) {
  const p = structuredClone(program), it = p.days[dayIndex].items[itemIndex];
  if (!implementsFor(it.name, p).includes(implement)) throw Error("You don't have that equipment ticked.");
  it.implement = implement;
  return p;
}
export function dayPlan(program, dayIndex, week) {
  const d = PG.dayForWeek(program, dayIndex, week), base = program.days[dayIndex];
  return d.items.map((it, i) => {
    const pm = it.kind === "warmup" && /^Warm-up: Practice Set of (.+?) \(/.exec(it.name || "");
    if (pm) {
      const lift = d.items.find(x => x.kind === "lift");
      const lp = lift ? planFor(PG.itemLine(lift), "3x8-12") : null;
      const avg = lp && lp.repMax ? ((lp.repMin ?? lp.repMax) + lp.repMax) / 2 : 10;
      const half = Math.max(3, Math.round(avg / 2));
      return { name: `Warm-up: Practice Set of ${pm[1]} (1 easy set of ${half} reps)`, kind: "warmup", sets: 1, repMin: half, repMax: half, minutes: 1 };
    }
    const plan = planFor(PG.itemLine(it), "3x8-12");
    if (it.kind === "lift") { const imp = itemImplement(it, program); Object.assign(plan, { name: displayName(it.name, imp), baseName: it.name, implement: imp }); }
    if (it.kind === "lift") {
      Object.assign(plan, { sets: it.sets, rir: it.rir, restSec: restFor(it, d.intensity), baseSets: base.items[i]?.sets ?? it.sets });
      if (typeof it.superset === "string" && it.superset) {
        const group = base.items.filter(x => x.superset === it.superset).length;
        plan.superset = it.superset;
        if (group > 2) plan.giant = group;
      } else plan.superset = !!it.superset;
    }
    if (it.kind === "stability" && it.sets) plan.restSec = 30;
    if (it.kind === "metcon") Object.assign(plan, { name: it.name, minutes: it.minutes, rounds: it.rounds, movements: it.movements, restSec: it.restSecs ?? null, sets: it.sets });
    // the reason an activity was chosen (and how to do it) travels with the plan so the workout card can show it
    const reason = [it.why, it.how].filter(Boolean).join(" ");
    return { ...plan, kind: it.kind, ...(reason ? { why: reason } : {}), ...(it.why ? { reason: it.why } : {}) };
  });
}
/** Today's workout plan for a schedule entry of the generated program (current calendar mesocycle week). */
export function workoutPlan(t, dayIndex, now = Date.now()) {
  const pos = mesoPosition(t, now);
  return dayPlan(t.customProgram, dayIndex, pos?.week || 1);
}

/** Starting-load seeds from the onboarding 5-rep maxes: [which 5RM, fraction of that lift's e1RM, equipment for rounding]. */
export const LOAD_SEEDS = {
  "Barbell Bench Press": ["bench", 1, "barbell"], "Dumbbell Bench Press": ["bench", 0.37, "dumbbell"], "Incline Dumbbell Press": ["bench", 0.32, "dumbbell"],
  "Neutral-Grip Dumbbell Press": ["bench", 0.35, "dumbbell"], "Dumbbell Floor Press": ["bench", 0.35, "dumbbell"], "Overhead Press": ["bench", 0.62, "barbell"],
  "Dumbbell Shoulder Press": ["bench", 0.25, "dumbbell"], "Barbell Rows": ["bench", 0.7, "barbell"], "One-Arm Dumbbell Rows": ["bench", 0.33, "dumbbell"],
  "Chest-Supported Rows": ["bench", 0.28, "dumbbell"],
  "Back Squats": ["squat", 1, "barbell"], "Front Squats": ["squat", 0.8, "barbell"],
  "Safety Bar Squats": ["squat", 0.88, "barbell"], "Goblet Squats": ["squat", 0.28, "dumbbell"],
  "Deadlifts": ["deadlift", 1, "barbell"], "Trap Bar Deadlifts": ["deadlift", 1, "barbell"], "High-Handle Trap Bar Deadlifts": ["deadlift", 1, "barbell"],
  "Romanian Deadlifts": ["deadlift", 0.6, "barbell"], "Dumbbell Romanian Deadlifts": ["deadlift", 0.25, "dumbbell"], "Barbell Hip Thrusts": ["deadlift", 0.8, "barbell"],
};
/** Box squats are programmed as the back squat they are equivalent to: a box squat at W lb is as hard as W / BOX_FACTOR lb back squat. */
export const BOX_FACTOR = 0.9, BOX_LIFT = "Barbell Box Squats", BACK_LIFT = "Back Squats";
const isBoxSquat = e => /\bbox squats?\b/i.test(e.name || "") && !/pistol/i.test(e.name || "") && e.tracking !== "bodyweight";
const isBackSquat = e => /\bback squats?\b/i.test(e.name || "");
/** Sessions as back-squat exposures: a back squat is itself; a box squat at W counts as W / BOX_FACTOR, unless that session also has a back squat. */
function backSquatHistory(sessions) {
  return coachHistory(sessions).map(s => {
    const exs = s.exercises || [], hasBack = exs.some(isBackSquat);
    const out = exs.filter(e => isBackSquat(e) || (!hasBack && isBoxSquat(e))).map(e => ({ ...e, key: BACK_LIFT,
      sets: isBackSquat(e) ? e.sets : (e.sets || []).map(x => ({ ...x, weight: (x.weight || 0) / BOX_FACTOR })) }));
    return { ...s, exercises: out };
  });
}
/** Box squat sets: the back-squat prescription at this rep target, × BOX_FACTOR, so the box load is always tied to a back squat. */
function boxSquatSets(ex, program, pos, { sessions, profile, unit, now, n, reps }) {
  const back = prescribeSetsRaw({ ...ex, name: BACK_LIFT, baseName: BACK_LIFT, key: BACK_LIFT, tracking: "weighted", implement: "barbell", targetSets: n, targetRepMin: reps, protocol: undefined },
    program, pos, { sessions: backSquatHistory(sessions), profile, unit, now, implement: "barbell" });
  const top = Math.max(0, ...back.sets.map(s => s.weight || 0));
  const disp = lb => Math.round((unit === "kg" ? lb / 2.20462 : lb) * 10) / 10;
  if (!(top > 0)) return { sets: Array.from({ length: n }, () => ({ reps, weight: 0, completed: false })), note: "First time: pick a weight that is about 2 more reps than you want to do. Today sets your baseline." };
  const rows = back.sets.map(s => ({ reps: s.reps, weight: roundToLoadable((s.weight || 0) * BOX_FACTOR, unit, "barbell"), completed: false }));
  const boxTop = Math.max(...rows.map(r => r.weight));
  // The reps are the back-squat prescription's reps (the progression may pick a target inside the planned range), so the note reads those.
  return { sets: rows, note: `Box squats: ${rows[0].reps} reps at ${disp(boxTop)} ${unit}, as hard as ${disp(top)} ${unit} back squat (box is ${Math.round(BOX_FACTOR * 100)}% of back squat).` };
}
const FIVE_RM = { bench: "benchPress5RM", squat: "squat5RM", deadlift: "deadlift5RM" };
/** Starting weight (lb) for a lift at `reps` with `rir` in reserve from the 5-rep maxes, or null when there is no seed. */
export function seedLoad(name, profile, reps, rir, unit = "lb") {
  const seed = LOAD_SEEDS[name], five = seed && Number(profile?.[FIVE_RM[seed[0]]]);
  if (!seed || !(five > 0)) return null;
  const lb = loadAt(e1RM(five, 5) * seed[1], reps, 10 - Math.max(0, rir ?? 2));
  return roundToLoadable(lb, unit, seed[2]);
}
/** Per-day map of exercise key → exposures (web sessions use ISO dates; SmartCoach expects Unix seconds). */
export const coachHistory = sessions => (sessions || []).map(s => ({ ...s, date: typeof s.date === "number" ? s.date : Date.parse(s.date) / 1000 }));
/**
 * Sets for one planned exercise: SmartCoach.prescribe with the mesocycle week when there is history, else a load from
 * the 5-rep maxes, else a calibration set. Returns { sets:[{reps, weight}], note }.
 */
/** Snap a load to the weights the player ticked on the Equipment tab (dumbbells, kettlebells, med balls): the heaviest owned
 *  weight at or under the target, else the lightest owned. Barbells keep plate rounding. */
export function snapToOwned(weightLb, implement, answers, unit = "lb") {
  const list = answers?.weights?.[implement];
  if (!(weightLb > 0) || !list?.length || implement === "barbell") return weightLb;
  const toLb = answers.weightsUnit === "kg" ? x => x * 2.20462 : x => x;
  const owned = list.map(toLb), under = owned.filter(x => x <= weightLb + 0.01);
  return Math.round((under.length ? Math.max(...under) : Math.min(...owned)) * 100) / 100;
}
/** The implement an exercise is done with: the first of its gear the player owns ("Dumbbell Bench Press" → dumbbell). */
export function implementOf(name, program) {
  const m = SP.CATALOG.find(x => x.name === name); if (!m) return null;
  const own = program?.config ? SP.makeCtx(program.config).gear : m.gear;
  return m.gear.find(g => own.includes(g)) || m.gear[0] || null;
}
/** Prescribed sets, eased back in when a joint is in its last rehab stage: 60% of what the lift was at before the
 *  return began, 10% more each week (rehab.mjs). Working from this week's lighter sets would shrink the weight again
 *  every session, so the share applies to the pre-return loads. */
export function prescribeSets(ex, program, pos, opts = {}) {
  const ease = program?.rehab ? RH.easing(program.rehab, PG.injuryFlags(ex.baseName || ex.name), opts.now ?? Date.now()) : null;
  const rx = prescribeSetsFull(ex, program, pos, ease ? { ...opts, sessions: (opts.sessions || []).filter(s => Date.parse(s.date) < ease.from) } : opts);
  if (!ease) return rx;
  const imp = ex.implement || implementOf(ex.baseName || ex.name, program);
  return {
    ...rx,
    sets: rx.sets.map(s => (s.weight > 0 ? { ...s, weight: roundToLoadable(s.weight * ease.share, opts.unit || "lb", imp) } : s)),
    note: `${rx.note || ""} Lighter on purpose: ${Math.round(ease.share * 100)}% while your ${ease.area.toLowerCase()} gets used to it.`.trim(),
  };
}
function prescribeSetsFull(ex, program, pos, opts = {}) {
  const imp = ex.implement || implementOf(ex.baseName || ex.name, program), raw = prescribeSetsRaw(ex, program, pos, { ...opts, implement: imp });
  // Week-to-week regulation from this lift's last session (micro-cycle.mjs), before the load is snapped to owned weights.
  const pain = opts.pain?.[PR.painKey(ex.baseName || ex.name)]?.level ?? "clear";
  const rx = MC.regulate(raw, ex, { last: MC.lastExposure(opts.sessions, ex, opts.now ?? Date.now()), pain, deload: !!pos?.deload,
    unit: opts.unit || "lb", equipment: imp || "barbell" });
  if (imp && program?.answers?.weights?.[imp]?.length) rx.sets = rx.sets.map(s => ({ ...s, weight: snapToOwned(s.weight, imp, program.answers, opts.unit) }));
  if ((ex.tracking === "weighted" || ex.tracking === "bodyweight") && !ex.protocol && ex.kind !== "metcon" && !/^(warm-?up|skill):/i.test(ex.name || "")) ex.pause = pauseFor(ex.baseName || ex.name, program?.primaryGoal);
  const lim = lastLimiter(ex.key, opts.sessions || []);
  if (lim && !(ex.primaryMuscles || []).includes(lim.muscle) && LIMITER_TIPS[lim.muscle])
    rx.note = `${rx.note || ""} Last time your ${lim.muscle} gave out first — ${LIMITER_TIPS[lim.muscle]} today.`.trim();
  return rx;
}
/** What to suggest when a non-target muscle gives out first: named once, the next time the lift is programmed. */
const LIMITER_TIPS = { forearms: "bring lifting straps", "lower back": "wear a belt and brace hard", breathing: "take longer rests between sets" };
/** Pause or no pause, programmed per lift: dead-stop work always pauses, Olympic and ballistic work never
 *  does, everything else pauses only when the goal is building muscle. */
export function pauseFor(base, goal) {
  const name = String(base || "");
  if (NO_PAUSE_LIFTS.some(r => r.test(name))) return false;
  if (PAUSE_ALWAYS_LIFTS.some(r => r.test(name))) return true;
  return goal === "Build Muscle";
}
const NO_PAUSE_LIFTS = [/snatch/i, /clean/i, /jerk/i, /push press/i, /high pull/i, /swing/i, /slam/i, /throw/i, /jump/i, /sprint/i];
const PAUSE_ALWAYS_LIFTS = [/box squat/i, /paus(e|ed)/i, /^deadlifts?$/i, /trap bar deadlifts?/i];
/** Total load of a set weight: dumbbell prescriptions are per hand, everything else is the loaded total. */
export function totalLoadOf(ex, weight) {
  return (ex?.implement === "dumbbell" ? 2 : 1) * (weight || 0);
}
/** When a swap moves to a lighter total load, raise the rep range to hold the work roughly constant
 *  (125 lb barbell RDL → 2×50 lb dumbbells turns 8–12 into 10–15). Returns the new range or null. */
export function compensateReps(oldEx, newEx) {
  const ow = oldEx?.sets?.find(s => s.weight > 0)?.weight, nw = newEx?.sets?.find(s => s.weight > 0)?.weight;
  const omin = oldEx?.targetRepMin, omax = oldEx?.targetRepMax;
  if (!ow || !nw || omin == null || omax == null || omax >= 30) return null;
  const ratio = totalLoadOf(newEx, nw) / totalLoadOf(oldEx, ow);
  if (!(ratio < 0.95)) return null;
  const f = Math.min(1 / ratio, 2);
  const repMin = Math.max(omin, Math.round(omin * f)), repMax = Math.min(30, Math.round(omax * f));
  return repMax > repMin ? { repMin, repMax } : null;
}
/** prescribeSets for a swapped/substituted exercise: when the new implement loads lighter, the rep range
 *  is raised first so the re-prescription targets the same work. */
export function prescribeSwap(ex, oldEx, program, pos, opts = {}) {
  const rx = prescribeSets(ex, program, pos, opts);
  ex.sets = rx.sets;
  const bump = compensateReps(oldEx, ex);
  if (!bump) return rx;
  Object.assign(ex, { targetRepMin: bump.repMin, targetRepMax: bump.repMax });
  const rx2 = prescribeSets(ex, program, pos, opts);
  rx2.note = `${rx2.note || ""} Reps up ${oldEx.targetRepMin}–${oldEx.targetRepMax} → ${bump.repMin}–${bump.repMax}: lighter load, same work.`.trim();
  return rx2;
}
/** Metcon + intensifier rows. Metcon rounds stay fixed (no autoregulation: the protocol IS the progression);
 *  myo/rest-pause lift the SmartCoach/seeded weight of the underlying lift with an intensified rep scheme. */
function metconSets(ex) {
  const done = o => ({ ...o, completed: false });
  if (ex.protocol === "tabata") return { sets: Array.from({ length: ex.rounds || 8 }, () => done({ reps: 0, weight: 0, rir: 0, durationSecs: 20 })), note: "Tap Start timer. It counts the 20 seconds on and 10 off, and a different beep tells you when to go, rest, and finish. Afterwards give your total reps, or just your lowest and highest round." };
  if (ex.protocol === "amrap") return { sets: [], note: `As many rounds as possible in ${ex.minutes} minutes. Tap + Round for each finished round, then log the total.` };
  if (ex.protocol === "chipper") return { sets: (ex.movements || []).map(m => done({ reps: m.reps || 0, weight: 0, rir: 0, durationSecs: 0 })), note: "One pass through every movement, for time. Check each off as you finish it." };
  const rounds = ex.rounds || 10, per = (ex.movements || []).reduce((s, m) => s + (m.reps || 0), 0);
  return { sets: Array.from({ length: rounds }, () => done({ reps: per, weight: 0, rir: 0, durationSecs: 60 })), note: `Every minute on the minute for ${rounds} rounds. Start each round on the clock.` };
}
function intensifierSets(ex, program, pos, opts) {
  const plain = prescribeSetsRaw({ ...ex, protocol: undefined }, program, pos, opts);
  const w = plain.sets[0]?.weight ?? 0;
  const total = ex.targetSets ?? 3;
  const n = pos?.deload ? Math.max(1, Math.floor((ex.baseSets ?? total) / 2)) : total;
  const minis = Math.max(1, Math.min(ex.protocol === "restpause" ? 2 : 3, n - 1));
  const act = ex.activation ?? ex.targetRepMax ?? 8;
  const miniReps = ex.protocol === "restpause" ? Math.max(3, Math.round(act / 2)) : (ex.miniReps ?? 5);
  const rows = [{ reps: act, weight: w, rir: 1, completed: false },
    ...Array.from({ length: minis }, () => ({ reps: miniReps, weight: w, rir: 0, completed: false }))];
  return { sets: rows, note: `${ex.protocol === "myo" ? "Myo-reps" : "Rest-pause"}: activation set, then ${minis} mini-set${minis > 1 ? "s" : ""} to failure with ~20s rests. ${plain.note || ""}`.trim() };
}
function prescribeSetsRaw(ex, program, pos, { sessions = [], profile = null, unit = "lb", now = Date.now(), implement = null } = {}) {
  if (ex.kind === "metcon") return metconSets(ex);
  if (ex.protocol === "myo" || ex.protocol === "restpause") return intensifierSets(ex, program, pos, { sessions, profile, unit, now, implement });
  const reps = ex.targetRepMin ?? 8, rir = ex.targetRir ?? pos?.rir ?? 2, n = Math.max(1, ex.targetSets ?? 3);
  const blank = (weight, note) => ({ sets: Array.from({ length: n }, () => ({ reps, weight, completed: false })), note });
  if (ex.tracking === "timed") return { sets: Array.from({ length: n }, () => ({ reps: 0, weight: 0, durationSecs: ex.targetSeconds ?? 60, completed: false })), note: null };
  if ((ex.baseName || ex.name) === BOX_LIFT) return boxSquatSets(ex, program, pos, { sessions, profile, unit, now, n, reps });
  const history = coachHistory(sessions);
  const known = history.some(s => s.exercises?.some(e => (e.key || e.exerciseID || e.name) === ex.key && e.sets?.some(x => x.completed !== false && x.reps > 0)));
  if (known && program) {
    const ctx = coachContext({ experience: program.experience, goal: program.primaryGoal, unit, weekInCycle: (pos?.week || 1) - 1,
      cycleWeeks: program.meso.loadingWeeks, deloadEnabled: true });
    const exIn = { ...ex, targetSets: pos?.deload ? ex.baseSets ?? n : n, heavy: !!SP.CATALOG.find(m => m.name === (ex.baseName || ex.name))?.heavy };
    const rx = prescribe(exIn, history, ctx, { now: now / 1000 });
    if (rx?.sets?.length) {
      let rows = rx.sets;
      // RPE model: aim at this week's RIR, not the goal's default effort.
      if (rx.kind === "autoregulated" && pos && !pos.deload) {
        const st = rows[0]; const e1 = st.weightLb > 0 && rx.targetRPE ? st.weightLb / Math.max(0.3, loadAt(1, st.reps, rx.targetRPE)) : 0;
        if (e1 > 0) rows = rows.map(r => ({ ...r, weightLb: roundToLoadable(loadAt(e1, r.reps, 10 - rir), unit) }));
      }
      return { sets: rows.map(r => ({ reps: r.reps, weight: r.weightLb || 0, completed: false })), note: rx.reason };
    }
  }
  const base = ex.baseName || ex.name, seed = LOAD_SEEDS[base];
  const seeded = !seed || !implement || seed[2] === implement || (seed[2] === "barbell" && implement === "machine") ? seedLoad(base, profile, reps, rir, unit) : null; // a barbell seed doesn't fit a dumbbell choice
  if (seeded) return blank(seeded, `Starting weight from your 5-rep max, aiming for ${reps} reps with ${rir} in reserve.`);
  const est = estimateLoad(base, profile, program?.answers, reps, rir, unit, implement);
  if (est) return blank(est, `Estimated from your profile for ${reps} reps with ${rir} in reserve. Adjust after the first set if it feels off.`);
  if (isBodyweightMove(base, ex.tracking)) return blank(0, `No weight needed: your own bodyweight is the load. Aim for ${reps} clean reps with about ${rir} left in the tank. When it feels easy, add reps or make the angle harder; extra weight is optional.`);
  return blank(0, `First time: pick a weight you could lift for about ${rir} more reps. Today sets your baseline.`);
}

// ---------- Best-estimate loads (no history, no 5RM) ----------
/** Typical 5-rep maxes (lb) for a 180 lb man by experience; women ×0.55, not given ×0.8; squat/deadlift scale off bench. */
const BENCH5 = { Beginner: 95, Intermediate: 155, Advanced: 205, Expert: 245 };
const ANCHOR_SCALE = { bench: 1, squat: 1.3, deadlift: 1.55 };
/** The player's 5RM for an anchor lift: their own number when given, else a population estimate from their answers. */
export function fiveRMFor(anchor, profile, answers) {
  const own = Number(profile?.[FIVE_RM[anchor]]);
  if (own > 0) return own;
  const a = answers || {}, exp = PG.experienceFor(PG.yearsOf(a)); // the measured goal (pursuit or tracked) shapes experience; otherwise training years
  const sex = a.sex || profile?.sex, sx = sex === "female" ? 0.55 : sex === "male" ? 1 : 0.8;
  const bw = Number(profile?.bodyWeight || profile?.initialWeight) || 0, ref = sex === "female" ? 145 : 180;
  const bwF = bw > 60 && bw < 500 ? Math.min(1.3, Math.max(0.7, (bw / ref) ** 0.67)) : 1;
  const age = Number(a.age) || 35, ageF = age >= 55 ? 0.85 : age >= 40 ? 0.95 : 1;
  return BENCH5[exp] * ANCHOR_SCALE[anchor] * sx * bwF * ageF;
}
/** [pattern, anchor, fraction of anchor e1RM, implement]. First match wins; dumbbell fractions are per hand. */
const LOAD_RULES = [
  // Bodyweight first: these names also match the loaded rules below (an incline push-up is not an incline press, a pistol squat is not a squat, a suspension or inverted row is not a barbell row).
  [/dip|pull-?up|chin-?up|push-?up|pistol|sissy|nordic|skin-the-cat|l-sit|handstand|planche|front lever|back lever|muscle-?up|rope climb|knee-to-elbow|toes-to-bar|wall sit|dead bug|bird dog|plank|bodyweight|suspension|\brings?\b|\btrx\b|inverted|australian|body rows?|doorframe|towel row/, null, 0, "bodyweight"],
  [/kettlebell swing/, "deadlift", 0.18, "kettlebell"], [/goblet/, "squat", 0.25, "dumbbell"], [/leg press/, "squat", 1.6, "machine"],
  [/leg curl|hamstring curl/, "squat", 0.3, "machine"], [/leg extension/, "squat", 0.35, "machine"], [/calf/, "squat", 0.55, "machine"],
  [/lunge|split squat|step-?up/, "squat", 0.18, "dumbbell"], [/hip thrust|glute bridge/, "deadlift", 0.7, "barbell"],
  [/romanian|rdl|stiff|good morning/, "deadlift", 0.55, "barbell"], [/shrug/, "deadlift", 0.35, "dumbbell"], [/farmer|carry/, "deadlift", 0.3, "dumbbell"],
  // Olympic lifts (Daniel, 2026-12-21: a first Power Snatch programmed 45 lb across — no rule matched, so there
  // was no estimate). Fractions of the deadlift e1RM; power versions lift less than the classic lifts because the
  // catch is higher. Ahead of the generic rules: a squat snatch is a snatch, and a clean and press is limited by
  // its clean.
  [/snatch/, "deadlift", 0.55, "barbell"], [/clean/, "deadlift", 0.7, "barbell"], [/\bjerk\b/, "deadlift", 0.75, "barbell"],
  [/deadlift/, "deadlift", 0.9, "barbell"], [/squat/, "squat", 0.85, "barbell"],
  [/lateral raise|rear delt|reverse fly|face pull/, "bench", 0.09, "dumbbell"],
  // Front and deltoid raises are the same job as a lateral raise (Daniel, 2026-12-18: a programmed
  // deltoid raise came out with no weight). Same fraction of the bench e1RM. Word-boundary on "raise"
  // so the stretching leg raises ("Front Leg Raises") and the "Seated Front Deltoid" stretch never match.
  [/deltoid raise|delt raise|dumbbell raise|single .*raise|front .*raise\b/, "bench", 0.09, "dumbbell"],
  [/fly|flye|pec deck/, "bench", 0.14, "dumbbell"],
  [/barbell curl|ez.?bar curl/, "bench", 0.38, "barbell"], [/curl/, "bench", 0.16, "dumbbell"],
  [/pushdown|push-down/, "bench", 0.3, "cable"], [/skull|tricep|extension|kickback/, "bench", 0.14, "dumbbell"],
  [/pulldown|pull-down/, "bench", 0.65, "cable"], [/cable row|seated row|machine row/, "bench", 0.6, "cable"],
  [/dumbbell.*row|one-arm row/, "bench", 0.3, "dumbbell"], [/row/, "bench", 0.65, "barbell"],
  [/overhead press|shoulder press|military/, "bench", 0.62, "barbell"],
  // Olympic lifts (Daniel, 2026-12-21: a first Power Snatch programmed 45 lb across — no rule matched, so there
  // was no estimate). Fractions of the deadlift e1RM; power versions lift less than the classic lifts because the
  // catch is higher. Before the generic press/row rules: a push press is leg drive, not a strict press, and a
  // clean and press is limited by its clean.
  [/push press/, "bench", 0.75, "barbell"], [/incline/, "bench", 0.82, "barbell"],
  [/press/, "bench", 0.9, "barbell"],
];
/** Gear that holds a weight you can name in pounds. Suspension straps, a pull-up bar, bands and the floor do not. */
const WEIGHT_GEAR = new Set(["barbell", "dumbbell", "kettlebell", "machine", "cable"]);
const PER_HAND = 0.42; // one dumbbell vs the barbell version of the same lift
/** True for exercises where your own bodyweight is the load (rows on straps, rings or a bar, push-ups, pull-ups...). A lift named "Weighted ..." is not. */
export function isBodyweightMove(name, tracking = null) {
  if (/^weighted\b/i.test(String(name))) return false;
  if (tracking === "bodyweight") return true;
  const cat = SP.CATALOG.find(m => m.name === name);
  if (cat) return !cat.gear.some(g => WEIGHT_GEAR.has(g));
  const rule = LOAD_RULES.find(r => r[0].test(String(name).toLowerCase()));
  return !!rule && !rule[1];
}
/** Best-estimate working weight (lb) for any lift at `reps` × `rir`, or null when it's bodyweight / unknown. */
export function estimateLoad(name, profile, answers, reps = 8, rir = 2, unit = "lb", implement = null) {
  if (/^skill:/i.test(String(name))) return null; // skill drills are bodyweight practice (gymnastics.mjs)
  if (name === BOX_LIFT) { const back = estimateLoad(BACK_LIFT, profile, answers, reps, rir, unit, "barbell"); return back == null ? null : roundToLoadable(back * BOX_FACTOR, unit, "barbell"); }
  const cat = SP.CATALOG.find(m => m.name === name);
  if (cat && !cat.gear.some(g => WEIGHT_GEAR.has(g))) return null; // the catalog lists no gear that holds weight (straps, bar hang, bands, floor): nothing to load
  const seed = LOAD_SEEDS[name];
  let anchor, frac, imp;
  if (seed) [anchor, frac, imp] = seed;
  else {
    const n = String(name).toLowerCase(), rule = LOAD_RULES.find(r => r[0].test(n));
    if (!rule || !rule[1]) return null;
    [, anchor, frac, imp] = rule;
    if (/dumbbell/.test(n) && imp === "barbell") { frac *= PER_HAND; imp = "dumbbell"; }
  }
  if (implement === "bodyweight" || implement === "band") return null;
  if (implement === "dumbbell" && imp === "barbell") { frac *= PER_HAND; imp = "dumbbell"; }
  else if (implement === "kettlebell" && imp === "barbell") { frac *= PER_HAND; imp = "kettlebell"; }
  else if (implement && implement !== imp && ["machine", "cable"].includes(implement)) imp = implement;
  const lb = loadAt(e1RM(fiveRMFor(anchor, profile, answers), 5) * frac, Math.max(1, reps), 10 - Math.max(0, rir ?? 2));
  const r = roundToLoadable(lb, unit, imp === "kettlebell" ? "dumbbell" : imp);
  return r > 0 ? r : null;
}

// ---------- Plain-words explanations ----------
const LABEL = id => PG.PRIORITIES.find(p => p.id === id)?.label || id;
const PRIORITY_EFFECT = {
  muscle: "weekly sets per muscle are aimed at growth, with moderate reps (6 to 15)",
  strength: "heavy compound days with 3 to 6 reps and longer rests",
  longevity: "joint-friendly exercise choices, balance and mobility work and some Zone 2",
  mobility: "mobility blocks added to lifting days",
  fatloss: "conditioning finishers and circuit-style work",
  conditioning: "Zone 2 and interval sessions",
  sport: "a short power block (jumps or throws) before lifting",
};
const EQUIPMENT_TEXT = { "Full Gym": "any gym equipment", "Home Gym": "a barbell, dumbbells, kettlebells, a pull-up bar and bands", Minimal: "dumbbells, kettlebells, bands and a pull-up bar", Bodyweight: "your bodyweight only" };
const short = d => (/^Day\s+\d+/i.test(d || "") ? d : (d || "").slice(0, 3));
const lifts = p => p.days.flatMap(d => d.items.filter(it => it.kind === "lift"));
/** Why the program looks the way it does, one plain line per answer. */
export function explainProgram(program, profile = null) {
  const a = program.answers, out = [];
  if (a.pursuitGoal) out.push(["Pursuit goal", GL.goalDirectionText(a.pursuitGoal)]);
  const kinds = program.days.reduce((m, d) => ((m[d.kind] = (m[d.kind] || 0) + 1), m), {});
  const liftDays = (kinds.strength || 0) + (kinds.mixed || 0), other = program.days.filter(d => d.session !== 2).length - liftDays;
  const top = a.priorityMode === "custom" ? a.priorities : a.priorities.slice(0, 3);
  out.push([a.pursuitGoal ? "Focus (from your goal)" : "Priorities", `${a.pursuitGoal ? `Your goal, ${GL.goalById(a.pursuitGoal.id).name}, sets the focus: ` : a.priorityMode === "custom" ? "All seven of your priorities, most important first, " : "Your top three "}(${top.map(LABEL).join(", ")}) matter most. #1 ${LABEL(top[0])} means ${PRIORITY_EFFECT[top[0]]}; #2 adds ${PRIORITY_EFFECT[top[1]]}. They set ${liftDays} lifting day${liftDays === 1 ? "" : "s"}${other ? ` and ${other} cardio or mobility day${other === 1 ? "" : "s"}` : ""}.`]);
  const gp = goalPlan(a.pursuitGoal);
  if (gp) {
    // The goal decides what the training is for; the player's limits decide how much of it fits. Say both.
    const asks = [gp.featured.length ? `main lifts: ${gp.featured.join(", ")}` : "", gp.cardioMinutes ? `about ${gp.cardioMinutes} minutes of cardio a week` : "", gp.longestMinutes ? `a longest session near ${gp.longestMinutes} minutes` : "", gp.idealDays ? `about ${gp.idealDays} training days` : ""].filter(Boolean);
    const days = a.scheduleMode === "rolling" ? null : a.daysPerWeek, held = cardioMinutesOf(program.days);
    out.push(["Goal plan", `${GL.goalById(a.pursuitGoal.id).name} asks for ${asks.join("; ") || "balanced training"}. Your limits stay in charge: ${days ? `${days} days a week, ` : ""}${a.dailyMinutes ? `${a.dailyMinutes} minutes a day, ` : ""}your equipment and your injuries. The goal is fitted inside them${gp.cardioMinutes ? `: this week holds ${held} minutes of cardio` : ""}${days && gp.idealDays && days < gp.idealDays ? `, and with ${days} days instead of ${gp.idealDays} some of it is left out` : ""}.`]);
  }
  const tier = PG.ageTier(a.age);
  out.push(["Age", tier.id === "55+" ? `Age ${a.age}: about 20% less weekly volume, at most 3 loading weeks before a deload, never closer than 2 reps to failure, joint-friendly variations and balance work.`
    : tier.id === "40+" ? `Age ${a.age}: about 10% less weekly volume, a lower cap per muscle and at most 4 loading weeks before a deload.`
    : `Age ${a.age}: full volume and up to 6 loading weeks before a deload.`]);
  out.push(["Sex", a.sex === "female" ? "Female: up to 10% more weekly volume and 2 more reps on isolation lifts." : a.sex === "male" ? "Male: standard volume and rep ranges."
    : "Not specified: standard rep ranges, with weekly volume caps halfway between the male and female settings."]);
  const exp = PG.experienceFor(PG.yearsOf(a));
  const byGoal = a.pursuitGoal ? `Set by your goal level (${{ beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced", competitor: "Competitor" }[a.pursuitGoal.programLevel || a.pursuitGoal.level]}). ` : "";
  out.push(["Experience", byGoal + (exp === "Beginner" ? "Under 1 year of training: at most 5 exercises a session, 2 to 3 sets each, beginner-friendly variations and one extra loading week."
    : exp === "Intermediate" ? "1 to 2 years of training: up to 7 exercises a session with 3 sets on the big lifts."
    : `${exp === "Advanced" ? "3 to 5" : "6+"} years of training: up to ${exp === "Advanced" ? 8 : 9} exercises a session and an extra set on heavy compound lifts.`)]);
  { const care = !!program.config?.jointCare;
    out.push(["Joint load", `Every exercise has a joint-stress score (shoulder, elbow, wrist, knee, hip, low back). The same exercise repeats only as often as its most-stressed joint allows (1–3 days a week), and the week rotates variations so the same angle isn't loaded every session.${care ? " Joint care is on (longevity ranked high, age or an injury): stressful exercises get one fewer day, and single-joint isolation patterns like lateral raises get at most 2 days." : ""}`]); }
  { const main = program.days.filter(d => !d.session), extras = program.days.filter(d => d.session);
    const count = k => extras.filter(d => d.label.endsWith(k)).length;
    out.push(["Schedule", `${scheduleText(a)}${a.scheduleMode === "rolling" ? ` (about ${a.daysPerWeek} training days a week)` : ` (${main.map(d => short(d.weekday)).join(", ")})`}. Main sessions run about ${a.sessionLength} minutes, warm-up included: ${a.sessionLengthAuto ? "the shortest length that delivers your weekly sets" : "your saved session length"}${a.dailyMinutes ? `, inside your ${a.dailyMinutes}-minute daily limit in every week of the mesocycle (sets that would run over come off first)` : ""}. Hard days for the same body region are kept apart when the week allows it.${Object.values(program.targets).some(t => t.timeLimited) ? " Short sessions lower some weekly set targets: time is a hard limit." : ""}`]);
    { const z = program.zone2;
    if (z) out.push(["Zone 2 dose", `${z.minutes}-minute sessions from your logged effort (RPE ${z.meanEffort} over ${z.sessions} sessions). Log RPE on every Zone 2 block and the length keeps adjusting.${a.maxHR ? ` Anchored to your max HR (${a.maxHR} bpm).` : ""}`]);
    else if (a.maxHR) out.push(["Zone 2 dose", `Anchored to your max HR (${a.maxHR} bpm): aim ${Math.round(a.maxHR * 0.6)}–${Math.round(a.maxHR * 0.7)} bpm, conversational pace.`]); }
    if (a.sessionsPerDay > 1) out.push(["Extra sessions", `Up to ${a.sessionsPerDay} sessions a day, every one of them training that takes effort: lift days split work into a midday accessory session (one main plus one accessory strength session a day at most, never two cardio sessions), plus Zone 2 by priority. Each week: ${[["Accessories", "accessories"], ["Zone 2 Cardio", "zone 2"]].map(([k, l]) => `${count(k)} ${l}`).join(", ")}; zone 2 follows conditioning, fat loss and longevity. Mobility, breathing and steps never stand alone: they ride inside sessions or live on rest days.`]); }
  { const cal = program.calibration || {}, tuned = Object.entries(cal).filter(([, c]) => (c?.factor ?? 1) !== 1);
    if (tuned.length) out.push(["Calibration", `Set from your own logged lifts, not population averages: ${tuned.map(([g, c]) => `${g} ${c.factor > 1 ? "up" : "down"} to ${Math.round(c.factor * 100)}% (estimated 1RMs ${c.trendPct >= 0 ? "+" : ""}${c.trendPct ?? "?"}%/week${c.rir == null ? "" : `, ${c.rir} reps in reserve`})`).join("; ")}.`]); }
  { const fails = (PG.ROM_AREAS || []).filter(([id]) => a.rom?.[id] === "fail");
    if (a.romAnswered) out.push(["Range of motion", fails.length ? `Your screen flagged ${fails.map(([, l]) => l.toLowerCase()).join(", ")}: mobility work opens with those drills first. Re-screen anytime in Build Your Program.` : "Full range everywhere on your screen: mobility rotates evenly."]); }
  if (a.sport === "court") out.push(["Sport template", "Court / field: repeat-sprint finishers on lifting days plus a Zone 2 floor for the aerobic base."]);
  if (a.sport === "mat") out.push(["Sport template", "Mat / grappling: grip and isometric finishers on lifting days."]);
  out.push(["Equipment", a.gear?.length
    ? `Only what you ticked on the Equipment tab (${a.gear.map(g => PG.GEAR_ITEMS.find(([id]) => id === g)?.[1] || g).join(", ")}), plus bodyweight. Unticked equipment never appears, and bands are used last: a free-weight option for the same movement always wins.`
    : `${a.equipment} preset: every exercise uses ${EQUIPMENT_TEXT[a.equipment]}. Nothing is ticked on the Equipment tab yet, so the preset decides — and every preset except Bodyweight only includes resistance bands. Tick exactly what you have there and the program will use only that.`]);
  if (a.injuries.length) {
    const healthy = PG.generateProgram({ ...a, injuries: [] }), now = new Set(lifts(program).map(it => it.name));
    const avoided = [...new Set(lifts(healthy).map(it => it.name).filter(n => !now.has(n) && PG.injuryFlags(n).some(f => a.injuries.includes(f))))];
    out.push(["Injuries", `${a.injuries.join(", ")}: nothing in the program loads ${a.injuries.length === 1 ? "that area" : "those areas"}${avoided.length ? ` (left out: ${avoided.slice(0, 4).join(", ")})` : ""}.`]);
  } else out.push(["Injuries", "None marked: the full exercise list is available."]);
  if (profile) {
    const has = ["benchPress5RM", "squat5RM", "deadlift5RM"].filter(k => Number(profile[k]) > 0).length;
    out.push(["Starting weights", has ? "Your 5-rep maxes set the first weights for the matching lifts; after that every weight comes from what you log." : "No 5-rep maxes given: the first session of each lift sets your baseline."]);
  }
  const m = program.meso, dl = m.weeks.find(w => w.deload), peak = m.weeks.find(w => w.peak);
  out.push(["Mesocycle", `${m.loadingWeeks} loading weeks then a deload: sets ramp ${Math.round(m.weeks[0].volumeFactor * 100)}% → ${Math.round(m.weeks[m.loadingWeeks - 1].volumeFactor * 100)}% while reps in reserve fall from ${m.startRir} to ${m.endRir}; the deload halves the sets at ${dl?.rir ?? 4} in reserve.${peak ? ` A peak test week follows for ${program.answers?.peakDate}: half the sets at ${peak.rir} in reserve.` : ""} A new mesocycle starts after it.`]);
  return out;
}
/**
 * Red flags numbers alone can't resolve (WORLD_CLASS_GAPS Objective 8), answered inside the app: the Program page offers
 * the how-to sheet for a form flag and the pain plan for a pain flag. Nothing is sent to a person.
 * Returns up to two {kind: "form"|"pain", lift, text} flags (pain flags also carry `areas`): a lift that missed reps twice
 * running, or a stalled lift that loads an injured area. Pure: sessions in,
 * flags out; lifts with no logged history are skipped, never flagged.
 */
export function coachFlags(t, program) {
  const history = coachHistory(t.sessions);
  const lifts = [...new Set((program?.days || []).filter(d => !d.session).flatMap(d => d.items || [])
    .filter(it => it.kind === "lift").map(it => it.baseName || it.name).filter(Boolean))];
  const out = [];
  for (const base of lifts) {
    const norm = normalizeName(base);
    const matches = e => e.baseName === base || e.key === base || e.name === base || normalizeName(e.name || "") === norm;
    const mapped = history.map(s => ({ ...s, exercises: (s.exercises || []).filter(matches).map(e => ({ ...e, key: base })) }));
    if (!mapped.some(s => s.exercises.length)) continue;
    const it = (program.days || []).flatMap(d => d.items || []).find(x => (x.baseName || x.name) === base);
    const range = String(it?.reps || "").match(/(\d+)\s*-\s*(\d+)/);
    const st = coachState(base, mapped, range ? { repRange: [+range[1], +range[2]] } : {});
    if (!st) continue;
    const sore = PG.injuryFlags(base).filter(f => (program.answers?.injuries || []).includes(f));
    if (st.isStalled && sore.length) out.push({ kind: "pain", lift: base, areas: sore, text: `${base} loads your ${sore.join(" and ").toLowerCase()} and hasn't progressed lately. Go lighter on it and read your pain plan before pushing through.` });
    else if (st.missedRepsTwice) out.push({ kind: "form", lift: base, text: `${base}: missed reps twice running. Take about 10% off the bar, hit every rep with the cues, then build back up.` });
    if (out.length >= 2) break;
  }
  return out;
}
/** "4 days a week" or "3 on / 1 off". */
export const scheduleText = a => (a.scheduleMode === "rolling" ? `${a.daysOn} on / ${a.daysOff} off` : `${a.daysPerWeek} days a week`);
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** True when a session matching this exact program day was logged in the mesocycle week. Extra sessions
 *  share one label across the week ("Midday · Accessories"), so matching is by workout name on the same
 *  weekday — a same-named session on another day never marks this one done. Rolling "Day N" entries have
 *  no weekday to match, so they fall back to the exact schedule index when both sides recorded it. */
export function dayDoneThisWeek(t, weekStartMs, { label, weekday, dayIndex }) {
  return (t.sessions || []).some(s => {
    if (!s || !sameWorkout(s.programName, label) || !(new Date(s.date).getTime() >= weekStartMs)) return false; // a rebuild may change the note in brackets
    if (Number.isInteger(s.dayIndex) && Number.isInteger(dayIndex)) return s.dayIndex === dayIndex;
    if (!weekday || /^Day \d+$/i.test(weekday)) return true;
    return WEEKDAY_NAMES[new Date(s.date).getDay()] === weekday;
  });
}
const ANSWER_LABEL = { priorities: "Priorities", age: "Age", sex: "Sex", trainingYears: "Experience", injuries: "Injuries", equipment: "Equipment", scheduleMode: "Schedule", daysPerWeek: "Days per week", daysOn: "Days on", daysOff: "Days off", sessionLength: "Main session length", sessionsPerDay: "Max sessions per day", dailyMinutes: "Max daily time", weekdays: "Training days", pursuitGoal: "Pursuit goal", trackedGoal: "Tracked goal", focusAreas: "Focus areas" };
const showAnswer = (k, v) => k === "priorities" ? v.slice(0, 3).map(LABEL).join(" > ") : k === "pursuitGoal" || k === "trackedGoal" ? (v ? GL.goalLabel(v) : "none") : k === "injuries" ? (v.length ? v.join(", ") : "none")
  : k === "sessionLength" ? `${v} min` : k === "dailyMinutes" ? (v > 0 ? `${v} min` : "no limit") : k === "scheduleMode" ? (v === "rolling" ? "days on / days off" : "same days each week") : k === "trainingYears" ? (EXPERIENCE_OPTIONS.find(o => o[1] === v)?.[2] || `${v} years`) : k === "weekdays" ? (v?.length ? v.map(short).join(", ") : "spread out")
  : k === "sex" ? (PG.SEXES.find(s => s[0] === v)?.[1] || v) : k === "focusAreas" ? ((v || []).map(id => PG.FOCUS_LABEL[id] || id).join(", ") || "none") : String(v);
/** What a rebuild changed, in plain words: the answers, then the program (days, exercises, weekly sets, mesocycle). */
export function explainChanges(before, after) {
  const out = [];
  if (!before) return [after.answers?.pursuitGoal ? `Your program was built around your goal, ${GL.goalById(after.answers.pursuitGoal.id).name}.` : after.answers?.trackedGoal ? `Your program follows your priorities and measures ${GL.goalById(after.answers.trackedGoal.id).name} benchmarks.` : "Your program was built from your answers."];
  const a = before.answers, b = after.answers;
  for (const k of Object.keys(ANSWER_LABEL)) {
    const x = k === "priorities" ? a[k].slice(0, 3) : a[k], y = k === "priorities" ? b[k].slice(0, 3) : b[k];
    if (JSON.stringify(x ?? null) !== JSON.stringify(y ?? null)) out.push(`${ANSWER_LABEL[k]}: ${showAnswer(k, a[k])} → ${showAnswer(k, b[k])}.`);
  }
  const labels = p => p.days.filter(d => !d.session).map(d => `${short(d.weekday)} ${d.label}`).join(" · ");
  if (labels(before) !== labels(after)) out.push(`Week: ${labels(after)}.`);
  const was = new Set(lifts(before).map(it => it.name)), is = new Set(lifts(after).map(it => it.name));
  const added = [...is].filter(n => !was.has(n)), removed = [...was].filter(n => !is.has(n));
  if (added.length) out.push(`New exercises: ${added.slice(0, 6).join(", ")}${added.length > 6 ? ` and ${added.length - 6} more` : ""}.`);
  if (removed.length) out.push(`Dropped: ${removed.slice(0, 6).join(", ")}${removed.length > 6 ? ` and ${removed.length - 6} more` : ""}.`);
  const v0 = PG.weeklySets(before), v1 = PG.weeklySets(after);
  const moved = SP.MUSCLE_GROUPS.map(g => [g, Math.round((v1[g] - v0[g]) * 10) / 10]).filter(([, d]) => Math.abs(d) >= 1).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]));
  if (moved.length) out.push(`Weekly sets: ${moved.slice(0, 5).map(([g, d]) => `${g} ${d > 0 ? "+" : ""}${d}`).join(", ")}.`);
  if (before.meso.loadingWeeks !== after.meso.loadingWeeks || before.meso.endRir !== after.meso.endRir)
    out.push(`Mesocycle: ${before.meso.loadingWeeks} → ${after.meso.loadingWeeks} loading weeks, reps in reserve ending at ${after.meso.endRir}.`);
  return out; // same answers, same program: no card, nothing to say
}

// ---------- Engine-approved swaps ----------
/**
 * Alternatives for one lift: same movement pattern, gear you have, nothing that loads a marked injury, joint-safe when
 * the program is, not already in that day, and never pushing a muscle past its weekly cap.
 */
export function swapOptions(program, dayIndex, itemIndex) {
  const d = program?.days?.[dayIndex], it = d?.items?.[itemIndex];
  if (!it || it.kind !== "lift" || !it.pattern) return [];
  const ctx = SP.makeCtx(program.config), injuries = program.answers.injuries, avoid = program.avoid || [];
  const inDay = new Set(d.items.map(x => x.name)), v = PG.weeklySets(program);
  const orig = SP.CATALOG.find(m => m.name === it.name), rank = orig ? Math.max(1, SP.gearRank(orig, ctx)) : 3; // a loaded lift is swapped for a loadable one
  const liftDays = program.days.filter(x => x.items.some(y => y.kind === "lift")), use = J.useFrom(liftDays, PG.jointOpts(program.config || {}), { items: d.items.filter(x => x !== it) });
  return SP.CATALOG.filter(m => m.pattern === it.pattern && m.name !== it.name && !inDay.has(m.name) && m.gear.some(g => ctx.gear.includes(g)) && SP.gearRank(m, ctx) <= rank
    && !PG.injuryFlags(m.name).some(f => injuries.includes(f)) && !avoid.includes(PR.painKey(m.name)) && (!ctx.jointSafe || m.longevity >= 0) && (!ctx.beginner || m.beginner) && skillOk(m, ctx)
    && J.allowed(m, use) // weekly joint repeat limits (joints.mjs)
    && Object.keys({ ...m.muscles, ...it.muscles }).every(g => v[g] - (it.muscles[g] || 0) * it.sets + (m.muscles[g] || 0) * it.sets <= program.targets[g].mrv + 1e-9))
    .map(m => m.name);
}
/**
 * "Find substitute" (the equipment is taken): every exercise of the same movement pattern that uses equipment the
 * player has and is safe for their marked injuries. Lifts that need DIFFERENT equipment come first, since the usual
 * reason is that the bench/rack/machine is busy. No weekly-volume check: it is for this workout only.
 */
const skillOk = (m, ctx) => !m.skill || (ctx.skills ? ctx.skills.includes(m.skill) : !m.skillOnly);
export function substituteOptions(program, name, exclude = []) {
  const m = SP.CATALOG.find(x => x.name === name);
  if (!program?.config || !m?.pattern) return [];
  const ctx = SP.makeCtx(program.config), injuries = program.answers?.injuries || [], avoid = program.avoid || [];
  const sameGear = x => x.gear.some(g => m.gear.includes(g)) ? 1 : 0;
  return SP.CATALOG.filter(x => x.pattern === m.pattern && x.name !== name && !exclude.includes(x.name) && x.gear.some(g => ctx.gear.includes(g))
    && !PG.injuryFlags(x.name).some(f => injuries.includes(f)) && !avoid.includes(PR.painKey(x.name)) && (!ctx.beginner || x.beginner) && skillOk(x, ctx))
    .sort((a, b) => sameGear(a) - sameGear(b)).map(x => x.name);
}
/** The gear the player has, as the generator sees it (Equipment tab list, or the equipment-level preset). */
export const ownedGear = program => SP.makeCtx(program.config).gear;
/** Finds a lift in the program by name: [dayIndex, itemIndex] or null. */
export function findLift(program, name, dayIndex = null) {
  const days = program?.days || [];
  for (let di = 0; di < days.length; di++) {
    if (dayIndex != null && di !== dayIndex) continue;
    const ii = days[di].items.findIndex(x => x.kind === "lift" && x.name === name);
    if (ii >= 0) return [di, ii];
  }
  return null;
}
/** Applies an approved swap (sets and reps kept; the rest follows the new exercise). Throws if the swap is not allowed. */
export function applySwap(program, dayIndex, itemIndex, name) {
  if (!swapOptions(program, dayIndex, itemIndex).includes(name)) throw Error(`${name} isn't an approved swap for this exercise.`);
  const p = structuredClone(program), it = p.days[dayIndex].items[itemIndex], m = SP.CATALOG.find(x => x.name === name);
  p.days[dayIndex].items[itemIndex] = { ...it, name: m.name, muscles: { ...m.muscles }, gear: [...m.gear], heavyLoad: it.heavyLoad && m.heavy, swappedFrom: it.swappedFrom || it.name };
  p.audit = PG.auditProgram(p);
  return p;
}
