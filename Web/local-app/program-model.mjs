// program-model.mjs — the single-program model: every player trains ONE program built by program-generator.mjs from
// their Build Your Program answers. Pure (no DOM): installing a program, migrating old saves (library / combined /
// wizard / quick / custom programs) to a generated one, the calendar mesocycle position, per-week workout
// prescriptions (sets, target RIR, rest, starting loads), plain-words explanations and engine-approved swaps.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import * as RH from "./rehab.mjs";
import * as PG from "./program-generator.mjs";
import * as EF from "./effort.mjs";
import { isBodyweightSquat, isBoxSquatMove } from "./body-angle.mjs";
import * as GL from "./goals.mjs";
import { goalPlan, cardioMinutesOf } from "./goal-plan.mjs";
import * as SP from "./smart-planner.mjs";
import * as J from "./joints.mjs";
import { coachContext, prescribe, trackOf, state as coachState, e1RM, load as loadAt, roundToLoadable } from "./smart-coach.mjs";
import { planFor, WEEKDAYS, normalizeName } from "./plan-text.mjs";
import * as PR from "./pain-rules.mjs";
import * as PH from "./pain-hold.mjs";
import * as MC from "./micro-cycle.mjs";
import { settleAway } from "./away.mjs";
import { stampDays, sameWorkout } from "./rolling.mjs";
import { workStatus } from "./calendar.mjs";
import { volumeFactor, scaleCalibration } from "./skip-reasons.mjs";
import { barLb, fmtWeight } from "./tools.mjs";
import * as BW from "./bodyweight.mjs";
import * as FL from "./fatigue-limiters.mjs";
import { dayKey } from "./diet-dates.mjs";
import * as CK from "./checkins.mjs";
import * as ST from "./short-on-time.mjs"; // Short on Time: one day cut to the minutes the player has (short-on-time.mjs)

export const PROGRAM_NAME = "My Program";
/** Bump when the way a workout's sets, loads or reps are written changes: a workout in progress then gets its open lifts
 *  prescribed again the next time it is opened (views-train.mjs applyDay). */
export const RX_VERSION = 3; // 3: owned-weight top-out and step-up never rewrite myo/rest-pause rows into uniform straight sets.
/** Bump when the program model changes in a way every saved program must be rebuilt for. */
export const MODEL_VERSION = 38; // 38: thigh toner squeezes. 37: bars are inventoried and a barbell load under the lightest bar falls back to dumbbells. 36: every hypertrophy week keeps one direct trap slot, focus isolation fills before other isolation. 35: shrugs and reverse curls join the catalog, handle and loop bands split, focus muscles train first, mini-sets match the rows. 34: an easier hamstring rung (Hamstring Walkouts) joins the catalog and its injury lists. 33: a followed goal trains by its own mix, muscle days pick full-range lifts, sets per lift are capped by level. 32: Veteran replaces Expert (6–9 and 10+ years), competitor goals imply 10 years. 31: stair calf raises lead the calf slot and calves rest 90 seconds. 30: removed goals (pctOff) ride in answers so the X can take a category out entirely; the 30-rep ceiling binds every set when the rack tops out. 28: percentage-based priority customization (priorityPercents) drives continuous volume bias, session split, joint-care threshold, Zone 2 quotas, candidate fit and mid-mesocycle live reprogramming; strict owned-weight snapping on ramp-up sets, trims and autoregulated loads. 27: ladder rungs (wall push-ups, knee push-ups, feet-elevated pike and freestanding handstand push-ups, pull-up negatives, box pistols) join the catalog for stepping only (ladders.mjs), so the saved injury-flag table grows; the training built is the same. 26: sessions of 30 minutes or less are built as paired sets with a shared warm-up, every lift at two sets or more; a lift left out for time no longer counts against the week's joint limits; lifts carry what they were picked over and days carry what was left out for time. 25: one day has a ceiling of sets, of sets for one muscle and of lifts, one lift has a ceiling of sets in every week, and the main session never passes two hours; under 18 is its own tier (loaded lifts at 6 reps or more, 8 under 16, two reps in reserve, all-out builds as fill-my-time); no add-on blocks in lifting sessions under half an hour; lone sets are built back to two or folded into another lift; joint-safe building falls back to the gentlest allowed lift; a held sore rib routes around what loads it (program-generator.mjs dayLimits/capDays/consolidate/ageTier/injuryFlags); 24: weekly minimums come first — when a week still leaves a muscle a set short, the day's unused minutes go to it, then lifts above their own minimum, low-ranked add-ons and spare accessories make room; Minimum and Light keep every group's own floor; the audit counts core drills as core work (program-generator.mjs fitVolume/reclaim/generateCore); 23: gear needs a real bench, rack, landmine or bar; Max time and All-out fill the session; days-on/off weekly limits; tidyDays (order, repeats, warm-ups that match) (8.0.0); 22: staged rehab plans (rehab.mjs screens + wiring), ankle injury area, skill drills carry exactly LADDER areas (program-generator.mjs, smart-planner.mjs); 21: every ranked goal shapes the program — all priorities propose week templates, rank 4+ earns finisher/power blocks and joint care, coverage flags span the whole ranking (program-generator.mjs); 20: rehab drills open lifting days while an injury is active; 19: headache/abdomen/chest pain steer the program; 18: tracked goals — custom programs can measure a goal without ceding priorities (program-generator.mjs, views-goals.mjs). — body parts train ~1.5x volume, explosive/lactate focuses bend the strength-day mix (program-generator.mjs). // 4: weekly joint repeat limits (joints.mjs); 5: extra sessions by priority, session length from the work, daily time limit; 6: bodyweight skill drills never get a load, skill reps read correctly ("5 each leg") ; 7: the goal drives the training (goal-plan.mjs), overrides and limits banners, CrossFit Olympic lifts, metcons and skills — saved generated programs rebuild from their answers, mesocycle week kept; 8: every cardio block names ONE purposefully chosen activity with its reason (cardio-modality.mjs), never a "pick any" list; 9: "Band-Assisted Pull-ups" is written with its hyphen, not "Band -Assisted"; 10: a hurt elbow keeps out every press, row, pull-up, curl and triceps move (injuryFlags in program-generator.mjs), not seven named lifts; 11: mobility moves that close a training day (cooldowns) are one set, "1x10" not "2x10" (smart-planner.mjs drills); 12: strongman goals train real events with equipment substitutes (strongman.mjs), and answers carry the goal-or-custom priority mode; 13: bands are used last — weekly joint limits and already-used-today no longer promote band work over an available free-weight option (smart-planner.mjs ranked); 14: warm-ups adapt to age, injury history and pain stops — more drills and a longer raise with age and when anything is hurt, pain-stop areas ruled out of drills, fewer reps per drill at 55+ (smart-planner.mjs strengthWarmup/warmDrillItems); 15: injured days backfill the allotted time — extra sets on the surviving lifts and a joint-safe conditioner (smart-planner.mjs strengthItems/build); 16: training intensity — maxTime fills the session with raised set caps and an extra move, allOut adds MRV volume targets and a harder RIR wave (program-generator.mjs, smart-planner.mjs makeCtx). BUMP THIS whenever generated programs change (tests/model-version.test.mjs fails until you do)
const DAY = 864e5;
const addDays = (ms, n) => { const d = new Date(ms); d.setDate(d.getDate() + n); return d.getTime(); }; // calendar days: a clock change is not 24 hours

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
export const EXPERIENCE_OPTIONS = [["Beginner", 0, "Under 1 year", "🌱"], ["Intermediate", 1, "1–2 years", "💪"], ["Advanced", 3, "3–5 years", "⚡"], ["Veteran", 6, "6–9 years", "🏆"], ["Veteran", 10, "10+ years", "🏆"]];
/** Years a level name stands for: the top of its band. "Expert" is what saves from before 8.32 call six years or more; a name nobody lists reads as the default (1). */
export const yearsFor = level => (level === "Expert" ? 6 : EXPERIENCE_OPTIONS.some(o => o[0] === level) ? Math.max(...EXPERIENCE_OPTIONS.filter(o => o[0] === level).map(o => o[1])) : 1);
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
    rotationIndexed: false, cycleStartDay: keepCycle ? t.cycleStartDay : weekStart(now), rollingStartDay: keepCycle && t.rollingStartDay != null ? t.rollingStartDay : today.getTime(), programEditedByUser: false, programModel: MODEL_VERSION, programStamp: now });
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
  return [...new Set([...painAvoidKeys(h.pain, Math.floor(now / 1000), { holdDays: h.holdDays, extra: h.checkins, boundarySec: h.boundary }), ...tooHardKeys(t, now)])];
}
/** How long a lift stays out after the player kept missing its rep range on the easiest version there is (learning.mjs). */
export const TOO_HARD_DAYS = 56;
/** The lifts set aside as too hard right now (`t.prefs.tooHard`: key to the time it may come back). The generator builds around
 *  them like it does around a pain stop, so the best other lift for the same muscles takes the place. */
export const tooHardKeys = (t, now = Date.now()) => Object.entries(t?.prefs?.tooHard || {}).filter(([, until]) => until > now).map(([k]) => k);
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
    : e.change === "up" ? (e.stage === 4 ? `${area} rehab: last stage. Your usual lifts are back at ${Math.round(RH.RETURN_START * 100)}% and climb each week.` : `${area} rehab: on to ${stage}.`)
    : `${area} rehab: back to ${stage}. It got too sore, so this week is easier.${e.seeClinician ? " Have a clinician look at it." : ""}`;
};
/** Starts, restarts or replaces the rehab plan of one joint, ticks it as an injury when it isn't, and rebuilds around it. */
export function startRehab(t, area, intake, now = Date.now()) {
  if (!RH.hasPlan(area) || !t.programming) return null;
  const a = t.programming, plan = RH.startPlan(intake, now);
  // Red flags: no moves, clinician first. The answer still counts: the joint is marked and everything that loads it stays out.
  const rehab = { ...(a.rehab || {}), [area]: plan };
  buildFromAnswers(t, { ...a, injuries: [...new Set([...(a.injuries || []), area])], rehab }, now, { continueMeso: t.customProgram?.source === "generated" });
  return RH.isBlocked(plan) ? { ...plan, blocked: true } : plan;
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
/**
 * What the program is holding out or easing right now because of an injury or pain, for the injury guide:
 * [{ id, label, why }] where `id` is a body area or "lift:<pain key>".
 */
export function protections(t, now = Date.now()) {
  const a = t?.programming;
  if (!a) return [];
  const h = PH.holdInputs(t, now), nowSec = Math.floor(now / 1000), opts = { holdDays: h.holdDays };
  const events = [...h.pain, ...h.checkins], injuries = a.injuries || [], rehab = a.rehab || {};
  const lifts = { ...PR.restrictionsByKey(h.pain, h.boundary, opts), ...PR.restrictionsByKey(h.pain, nowSec, opts) };
  const named = e => e.area && e.area !== "Other";
  const recent = h.pain.filter(e => lifts[e.key] && nowSec - e.at <= h.holdDays * 86400);
  const stopped = [...PR.stopAreas(events, nowSec, opts), ...PR.stopAreas(events, h.boundary, opts)];
  const areas = [...new Set([...injuries, ...Object.keys(rehab), ...stopped, ...recent.filter(e => named(e) && e.area !== "Head").map(e => e.area)])]
    .filter(x => x !== "Other");
  const why = x => (rehab[x] ? (RH.isBlocked(rehab[x]) ? "Rehab: see a clinician first"
      : rehab[x].stage === 4 ? `Easing back in: ${Math.round(RH.returnShare(rehab[x], now) * 100)}% of your usual weights this week` : `Rehab plan, stage ${rehab[x].stage} of 4`)
    : injuries.includes(x) ? "Marked as an injury" : stopped.includes(x) ? "Held out after pain" : "Eased after pain");
  const single = [...new Map(recent.filter(e => !named(e)).map(e => [e.key, e])).values()];
  const easeable = x => RH.hasPlan(x) && !RH.isBlocked(rehab[x]) && rehab[x]?.stage !== 4;
  return [...areas.map(x => ({ id: x, label: x, why: why(x), ease: easeable(x) })),
    ...single.map(e => ({ id: `lift:${e.key}`, label: e.exercise, why: lifts[e.key].level === "stop" ? "Held out after pain" : "Eased after pain", ease: false }))];
}
/**
 * The player's choice to drop injury protection for these ids (from `protections`): un-ticks the area, ends its rehab plan,
 * stops counting the pain reported so far, and rebuilds with the mesocycle week kept. The pain log itself is untouched, and
 * anything reported afterwards counts again. Returns the labels cancelled.
 */
export function cancelProtection(t, ids, now = Date.now()) {
  const list = protections(t, now).filter(p => ids.includes(p.id));
  if (!list.length) return [];
  const a = t.programming, before = t.customProgram, at = Math.floor(now / 1000), gone = new Set(list.map(p => p.id));
  // A check-in is filed under its workout's start time, so one answered after an open workout must still count.
  const open = Math.floor(new Date(t.active?.startedAt ?? NaN).getTime() / 1000);
  const mark = { at, checkins: open > 0 ? Math.min(at, open - 1) : at };
  t.programming = { ...a, injuries: (a.injuries || []).filter(x => !gone.has(x)),
    rehab: Object.fromEntries(Object.entries(a.rehab || {}).filter(([area]) => !gone.has(area))),
    painCleared: { ...(a.painCleared || {}), ...Object.fromEntries(list.map(p => [p.id, mark])) } };
  const generated = before?.source === "generated";
  const after = buildFromAnswers(t, t.programming, now, { continueMeso: generated });
  const labels = list.map(p => p.label);
  t.prefs ||= {}; t.prefs.log ||= [];
  t.prefs.log.unshift({ at: now, kind: "injury", text: `You cancelled injury protection for ${labels.join(", ")}. Moves it held back can return.` });
  t.prefs.log = t.prefs.log.slice(0, 20);
  if (generated) t.lastRebuild = { at: now, changes: explainChanges(before, after) };
  return labels;
}
/** How easing an area back in would go for player `t`: { start, step, weeks } from the goal level (rehab.mjs EASE_RAMPS). */
export function easeRamp(t) {
  const r = RH.EASE_RAMPS[PH.holdLevel(t?.programming || {})] || RH.EASE_RAMPS.beginner;
  return { ...r, weeks: RH.returnWeeks(r) };
}
/**
 * The player's choice to bring an injured area back gradually instead of all at once (the injury guide). The area's rehab plan
 * jumps to its last stage (Return) with a ramp set by the goal level: its usual lifts come back lighter and climb each week,
 * pain of 5 or more takes it back a stage, and quiet check-ins finish it (rehab.mjs review, refreshRehab). Pain reported
 * before now stops holding its lifts out; anything reported afterwards counts. Only areas with a rehab plan and no danger
 * sign can be eased. Returns the labels eased.
 */
export function easeProtection(t, ids, now = Date.now()) {
  const list = protections(t, now).filter(p => p.ease && ids.includes(p.id));
  if (!list.length) return [];
  const a = t.programming, before = t.customProgram, at = Math.floor(now / 1000), ramp = easeRamp(t);
  const open = Math.floor(new Date(t.active?.startedAt ?? NaN).getTime() / 1000);
  const mark = { at, checkins: open > 0 ? Math.min(at, open - 1) : at };
  const rehab = { ...(a.rehab || {}) };
  for (const { id } of list) {
    const old = rehab[id];
    rehab[id] = { sore: old?.sore || "mild", since: old?.since || "weeks", startedAt: old?.startedAt || now, stage: 4, stageAt: now,
      back: old?.back || 0, scores: [], start: ramp.start, step: ramp.step };
  }
  t.programming = { ...a, injuries: [...new Set([...(a.injuries || []), ...list.map(p => p.id)])], rehab,
    painCleared: { ...(a.painCleared || {}), ...Object.fromEntries(list.map(p => [p.id, mark])) } };
  const generated = before?.source === "generated";
  const after = buildFromAnswers(t, t.programming, now, { continueMeso: generated });
  const labels = list.map(p => p.label);
  t.prefs ||= {}; t.prefs.log ||= [];
  t.prefs.log.unshift({ at: now, kind: "rehab", text: `You chose to ease ${labels.join(", ")} back in: its usual lifts start at ${Math.round(ramp.start * 100)}% and climb each week for about ${ramp.weeks} week${ramp.weeks === 1 ? "" : "s"}.` });
  t.prefs.log = t.prefs.log.slice(0, 20);
  if (generated) t.lastRebuild = { at: now, changes: explainChanges(before, after) };
  return labels;
}
/** Compact signature of active fatigue programming overrides so rebuilds happen only when signals change. */
function fatigueSig(fatigue) {
  if (!fatigue || fatigue.empty) return "";
  const avoid = Object.entries(fatigue.avoidMoves || {}).sort(([a], [b]) => a.localeCompare(b));
  const vols = Object.entries(fatigue.byGroup || {}).filter(([, g]) => g.volumeFactor !== 1).map(([k, g]) => [k, g.volumeFactor]);
  const sys = Object.entries(fatigue.systemic || {}).filter(([, n]) => n >= 2);
  return avoid.length || vols.length || sys.length ? JSON.stringify({ avoid, vols, sys }) : "";
}
/** Builds and installs the program for these answers (onboarding and "Rebuild my program"). */
/**
 * The options every program build gets from the player's history: skip volume, calibration, zone 2, pain stops and fatigue.
 * Shared by a full rebuild (buildFromAnswers) and a one-day remake (limited-equipment.mjs), so both read the same history.
 */
export function generatorOptions(t, now = Date.now()) {
  // "Workouts are too hard" skips in the last 4 weeks scale every muscle's weekly sets down (skip-reasons.mjs volumeFactor); MEV floors
  // and MRV caps still hold. The factor travels with the program so ensureProgram can rebuild when it lapses.
  const skipVolume = volumeFactor(t.workoutSkips, now);
  const calibration = scaleCalibration(PG.calibrateGroups(t.sessions), skipVolume);
  const zone2 = PG.zone2Adjustment(t.sessions);
  const fatigue = t.settings?.inDepthTraining ? FL.analyzeFatigue(t.sessions, { now }) : null;
  const activeFatigue = fatigue && !fatigue.empty ? fatigue : null;
  // Movements with a pain "stop" flag never come back in a rebuild, and the flag list travels with the program so
  // swap and substitute suggestions respect it too (tests: program-pain.test.mjs). The stop areas travel too so
  // warm-ups route around them and add extra prep (tests: warmup-personal.test.mjs).
  const avoid = holdAvoidKeys(t, now);
  const painAreas = holdPainAreas(t, now);
  return { skipVolume, activeFatigue, avoid, opts: { calibration, zone2: zone2.delta ? zone2 : null, avoid, painAreas, fatigue: activeFatigue } };
}
export function buildFromAnswers(t, answers, now = Date.now(), opts = {}) {
  const { skipVolume, activeFatigue, avoid, opts: genOpts } = generatorOptions(t, now);
  const built = PG.generateProgram(answers, genOpts);
  built.avoid = avoid;
  if (skipVolume !== 1) built.skipVolume = skipVolume;
  const fSig = fatigueSig(activeFatigue);
  if (fSig) built.fatigueSig = fSig;
  return installProgram(t, applyLearned(built, t.prefs), now, opts);
}
/**
 * When opt-in In-depth training logs shift what should be rotated or scaled (repeated non-target bottlenecks,
 * over-fatigued target groups, or systemic limiters), rebuild the program keeping the current mesocycle week.
 * Returns plain-words notes for the program-learned log.
 */
export function refreshFatigue(t, now = Date.now()) {
  const before = t.customProgram;
  if (!t.settings?.inDepthTraining || before?.source !== "generated" || !t.programming || t.active) return [];
  const fatigue = FL.analyzeFatigue(t.sessions, { now });
  const sig = fatigueSig(fatigue);
  if ((before.fatigueSig || "") === sig) return [];
  const after = buildFromAnswers(t, t.programming, now, { continueMeso: true });
  const notes = FL.fatigueChanges(before, after, fatigue);
  if (notes.length) {
    t.prefs ||= {}; t.prefs.log ||= [];
    for (const text of notes) t.prefs.log.unshift({ at: now, kind: "fatigue", text });
    t.prefs.log = t.prefs.log.slice(0, 20);
    t.lastRebuild = { at: now, changes: explainChanges(before, after) };
  }
  return notes;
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
  for (const [root, st] of Object.entries(prefs?.ladder || {})) if (st?.at) p = setRung(p, root, st.at); // easier/harder rungs (ladders.mjs)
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
  if (!needsRebuild(t)) { const noted = trackInjuries(t, now), moved = refreshRehab(t, now).length > 0, healed = releaseInjuries(t, now), lifted = refreshPainExpiry(t, now), eased = !lifted && refreshSkipVolume(t, now); return slid > 0 || stamped || noted || moved || healed || lifted || eased; }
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
    phase: phaseFor(p.meso, index + 1), weekStartMs: addDays(start, elapsed * 7), loadingWeeks: p.meso.loadingWeeks };
}
/** "Repeat this week": the mesocycle slides one week later (a missed or rough week does not count). */
export function pushBackWeek(t) { t.cycleStartDay = addDays(weekStart(t.cycleStartDay ?? Date.now()), 7); }
/** A planned time-off window: { id, label, from, to } in local-midnight ms, both ends inclusive. */
export const timeOffAt = (t, ms) => {
  const day = new Date(ms); day.setHours(0, 0, 0, 0); const d = day.getTime();
  return (t.timeOff || []).find(w => d >= w.from && d <= w.to) || null;
};
/** Next Christmas (Dec 24–26), Thanksgiving (Thu–Sun) and Independence Day (Jul 3–5) from now, for one-tap planning. */
export function timeOffPresets(now = Date.now()) {
  const at = new Date(now); at.setHours(0, 0, 0, 0);
  const mk = (label, y, m, d, len) => { const f = new Date(y, m, d).getTime(); return { id: `preset-${label}`, label, from: f, to: f + (len - 1) * 864e5 }; };
  const christmas = y => mk("Christmas", y, 11, 24, 3);
  const july = y => mk("Fourth of July", y, 6, 3, 3);
  const thanks = y => { const first = new Date(y, 10, 1); const off = (4 - first.getDay() + 7) % 7; return mk("Thanksgiving", y, 10, 1 + off + 21, 4); };
  const y = at.getFullYear();
  return [christmas(y), thanks(y), july(y), christmas(y + 1), thanks(y + 1), july(y + 1)].filter(w => w.to >= at.getTime()).slice(0, 3);
}
/** "Skip to deload": shifts cycleStartDay so the current calendar week lands on the mesocycle's deload week. */
export function skipToDeload(t, now = Date.now()) {
  const p = t.customProgram;
  const idx = p?.meso?.weeks?.findIndex(w => w.deload) ?? -1;
  if (idx < 0) return false;
  t.cycleStartDay = addDays(weekStart(now), -idx * 7);
  return true;
}
/** Structure the meso around real life: shift the cycle so the deload week covers the next planned time off.
 *  Only fires when the window would otherwise land on a loading week. Returns the covered window or null. */
export function alignDeloadToTimeOff(t, now = Date.now()) {
  const p = t.customProgram;
  const idx = p?.meso?.weeks?.findIndex(w => w.deload) ?? -1;
  if (idx < 0 || !Array.isArray(t.timeOff) || !t.timeOff.length) return null;
  const day = new Date(now); day.setHours(0, 0, 0, 0);
  const win = t.timeOff.map(w => ({ ...w })).filter(w => w.to >= day.getTime()).sort((x, y) => x.from - y.from)[0];
  if (!win) return null;
  // Only the current mesocycle bends: far-future windows wait for their own cycle.
  const span = (p.meso.weeks?.length || 4) * 7 * 864e5;
  if (win.from > (t.cycleStartDay || day.getTime()) + span) return null;
  const deloadStart = addDays(weekStart(win.from), -idx * 7);
  if (deloadStart === t.cycleStartDay) return null;
  // Already a deload/off week over the window: nothing to move.
  if (mesoPosition({ ...t, cycleStartDay: t.cycleStartDay }, win.from + 432e5)?.deload) return null;
  t.cycleStartDay = deloadStart;
  return win;
}
/** After a saved workout the program reads the room: three poor check-ins in a
 *  row pull the deload week forward on their own — the cycle follows recovery,
 *  not preference. With a peak date on the calendar the plan holds for the
 *  competition instead, and the Program page offers the choice (deload anyway,
 *  or stick to the peak plan). Returns "auto"|"offer"|null. */
export function maybeAutoDeload(t, now = Date.now()) {
  const due = CK.deloadDue(t.sessions, t.autoDeloadAt || 0);
  if (!due) { t.deloadOffer = null; return null; }
  if (mesoPosition(t, now)?.deload) return null;
  if (t.customProgram?.answers?.peakDate) {
    t.deloadOffer = { at: now, reason: due, head: CK.deloadHead(t.sessions), dismissed: false };
    return "offer";
  }
  if (skipToDeload(t, now)) { t.autoDeloadAt = now; t.autoDeloadWhy = due; t.deloadOffer = null; return "auto"; }
  return null;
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
export function mesoTable(program, { hold = null } = {}) {
  return program.meso.weeks.map(base => {
    const wk = PG.heldWeek(program.meso, base, hold), days = PG.weekForMeso(program, wk.week, { hold });
    const sets = Object.fromEntries(Object.entries(PG.weeklySets({ days })).map(([g, n]) => [g, n / PG.lapShare(program.answers)])); // a days-on, days-off lap is not a week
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
  if (it.pattern === "calf") return 90; // small muscle, fast recovery: more than a minute, less than a compound rest
  return compound ? 120 : 75;
}
/** A day of the program as planned exercises for mesocycle week `week` (sets scaled, RIR and rest attached). */
// ---------- Implement-first exercise names ("Barbell Split Squats", "Dumbbell Split Squats") ----------
export const IMPLEMENT_LABEL = { barbell: "Barbell", dumbbell: "Dumbbell", kettlebell: "Kettlebell", cable: "Cable", band: "Band", bodyweight: "Bodyweight",
  suspension: "Suspension", medicineBall: "Medicine Ball", slamBall: "Slam Ball", stabilityBall: "Stability Ball", machine: "", pullupBar: "", abWheel: "", gripTrainer: "", thighToner: "" };
export const IMPLEMENT_CHIP = { ...IMPLEMENT_LABEL, machine: "Machine", pullupBar: "Bar", abWheel: "Ab Wheel", gripTrainer: "Grip Trainer", thighToner: "Thigh Toner" };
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
  return SP.usableGear(m, own);
}
export const itemImplement = (it, program) => (it.implement && implementsFor(it.name, program).includes(it.implement) ? it.implement : implementOf(it.name, program));
/** Changes just the implement of one program lift (Program page chips). */
export function setImplement(program, dayIndex, itemIndex, implement) {
  const p = structuredClone(program), it = p.days[dayIndex].items[itemIndex];
  if (!implementsFor(it.name, p).includes(implement)) throw Error("You don't have that equipment ticked.");
  it.implement = implement;
  return p;
}
/** How long a note from the Nutrition tab about a calorie deficit stays in force without being renewed. */
export const ENERGY_DAYS = 10;
/**
 * The share of the mesocycle's added sets that still runs while food is in a deficit, or null when training runs as
 * planned. The Nutrition tab leaves the note (t.energy = { state, ramp, day }) while the player is logging or weighing
 * in during a cut; it lapses on its own after ENERGY_DAYS, so a diary that goes quiet stops steering the training.
 */
export function energyHold(t, now = Date.now()) {
  const e = t?.energy;
  if (!e || typeof e.day !== "string" || !(e.ramp >= 0 && e.ramp < 1)) return null;
  const age = (now - Date.parse(e.day + "T12:00:00")) / 864e5;
  return age > -2 && age <= ENERGY_DAYS ? e.ramp : null;
}
function mapItems(d, program, pairPool, baseSetsOf) {
  return d.items.map((it, i) => {
    const pm = it.kind === "warmup" && /^Warm-up: Practice Set of (.+?) \(/.exec(it.name || "");
    if (pm) {
      const lift = d.items.find(x => x.kind === "lift");
      const lp = lift ? planFor(PG.itemLine(lift), "3x8-12") : null;
      const avg = lp && lp.repMax ? ((lp.repMin ?? lp.repMax) + lp.repMax) / 2 : 10;
      const half = Math.max(3, Math.round(avg / 2));
      return { name: `Warm-up: Practice Set of ${pm[1]} (1 easy set of ${half} reps)`, kind: "warmup", sets: 1, repMin: half, repMax: half, minutes: 1 };
    }
    const drill = it.kind === "warmup" && bandDrill(it.name);
    if (drill) return { name: it.name, kind: "warmup", sets: 1, repMin: drill.reps, repMax: drill.reps, minutes: it.minutes || 1, rir: 5, tracking: "weighted", baseName: drill.base, implement: "band" };
    const plan = planFor(PG.itemLine(it), "3x8-12");
    if (it.kind === "lift") { const imp = itemImplement(it, program); Object.assign(plan, { name: displayName(it.name, imp), baseName: it.name, implement: imp }); }
    if (it.kind === "lift") {
      Object.assign(plan, { sets: it.sets, rir: it.rir, restSec: it.restSec ?? restFor(it, d.intensity), baseSets: baseSetsOf(it, i) ?? it.sets });
      if (typeof it.superset === "string" && it.superset) {
        const mates = pairPool.filter(x => x.superset === it.superset), self = pairPool[i];
        plan.superset = it.superset;
        // A pair or round of three from the short-session builder names its partners; other shared labels are giant sets.
        if (/^p\d+$/.test(it.superset)) { if (mates.length > 1) plan.pairWith = mates.filter(x => x !== self).map(x => x.name); }
        else if (mates.length > 2) plan.giant = mates.length;
      } else plan.superset = !!it.superset;
    }
    if (it.kind === "stability" && it.sets) plan.restSec = 30;
    if (it.kind === "metcon") Object.assign(plan, { name: it.name, minutes: it.minutes, rounds: it.rounds, movements: it.movements, restSec: it.restSecs ?? null, sets: it.sets });
    if (it.kind === "warmup") plan.rir = 5;
    // how to do an activity travels with the plan so the workout card can show it
    return { ...plan, kind: it.kind, ...(it.how ? { why: it.how } : {}) };
  });
}
/** One day of the generated program, planned for the mesocycle week. */
export function dayPlan(program, dayIndex, week, { hold = null, short = null } = {}) {
  const full = PG.dayForWeek(program, dayIndex, week, { hold }), base0 = program.days[dayIndex];
  // Short on Time (short-on-time.mjs): today's day cut to the minutes the player has. Its lifts are paired anew, so pairs and the
  // planned set counts are read from the short day and the base day by name, not by position.
  const d = short ? ST.shortenDay(full, short, { age: program.config?.age ?? program.answers?.age }) : full;
  const base = short ? { items: d.items.map(it => base0.items.find(x => x.kind === it.kind && x.name === it.name) || it) } : base0;
  const pairPool = short ? d.items : base.items;
  const out = mapItems(d, program, pairPool, (it, i) => base.items[i]?.sets);
  if (short) out.short = d.short; // minutes before and after, and what changed, for the Workouts page
  return out;
}
/**
 * Several days merged into one block for a short-on-time day: the first day keeps its warm-up, later days bring
 * only work, and shortening runs once over the whole block. `dayIndexes` are the schedule entries being merged.
 */
export function mergedDayPlan(program, dayIndexes, week, { hold = null, short = null } = {}) {
  const fulls = (dayIndexes || []).map(di => PG.dayForWeek(program, di, week, { hold }));
  const merged = { items: ST.mergedItems(fulls) };
  const age = program.config?.age ?? program.answers?.age;
  const d = short ? ST.shortenDay(merged, short, { age }) : merged;
  const baseItems = (dayIndexes || []).flatMap(di => program.days[di]?.items || []);
  const pairPool = d.items;
  const out = mapItems(d, program, pairPool, it => baseItems.find(x => x.kind === it.kind && x.name === it.name)?.sets);
  if (short) out.short = d.short;
  return out;
}
/** Today's workout plan for a schedule entry of the generated program (current calendar mesocycle week). */
export function workoutPlan(t, dayIndex, now = Date.now(), { short = null, limited = null } = {}) {
  const pos = mesoPosition(t, now);
  return dayPlan(withDay(t.customProgram, dayIndex, limited), dayIndex, pos?.week || 1, { hold: energyHold(t, now), short });
}
/** The program with one day swapped for a remade day (Limited Equipment, limited-equipment.mjs); every other day is the same object. */
export function withDay(program, dayIndex, day) {
  return day && program?.days?.[dayIndex] ? { ...program, days: program.days.map((d, i) => (i === dayIndex ? day : d)) } : program;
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
  const rir = ex.targetRir ?? pos?.rir ?? 2;
  if (!(top > 0)) return { sets: Array.from({ length: n }, () => ({ reps, weight: 0, rir, completed: false })), note: `Pick a weight you could lift for ${rir} more rep${rir === 1 ? "" : "s"}.` };
  const rows = back.sets.map(s => ({ reps: s.reps, weight: roundToLoadable((s.weight || 0) * BOX_FACTOR, unit, "barbell"), rir, completed: false }));
  return { sets: rows, note: back.note };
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
  const list = ownedList(implement, answers);
  if (!(weightLb > 0) || !list?.length) return weightLb;
  const toLb = answers.weightsUnit === "kg" ? x => x * 2.20462 : x => x;
  const owned = list.map(toLb), under = owned.filter(x => x <= weightLb + 0.01);
  return Math.round((under.length ? Math.max(...under) : Math.min(...owned)) * 100) / 100;
}
/** Implements whose weights come in fixed sizes. When none are ticked at home (Home Gym, Minimal), the usual home set is
 *  assumed (program-generator.mjs defaultWeights: dumbbells to 50 lb), so a load is never written for a weight nobody has.
 *  Gyms differ too much to guess, so a full gym with nothing ticked keeps 5 lb steps and a note (prescribeFull). */
const FIXED_SIZES = ["dumbbell", "kettlebell", "medicineBall", "slamBall"];
export const isFixedSize = implement => FIXED_SIZES.includes(implement);
/** Ticked lists that are weights to hold or pull against. A barbell's list is its plate sizes, a box's its heights and a rope's
 *  its types: none of those is a load, and none of them caps one. */
const HELD_SIZES = [...FIXED_SIZES, "band"];
export function ownedList(implement, answers) {
  if (!HELD_SIZES.includes(implement)) return null;
  const ticked = answers?.weights?.[implement];
  if (Array.isArray(ticked) && ticked.length) return ticked;
  return FIXED_SIZES.includes(implement) && answers?.equipment && answers.equipment !== "Full Gym" ? PG.defaultWeights(implement, answers?.weightsUnit === "kg" ? "kg" : "lb", answers?.equipment || "Full Gym") : null;
}
/** Removes one fixed-size weight (e.g. a 35 lb dumbbell) from the player's owned list and snaps the active workout
 *  exercise (and its ramp-up sets) to owned weights. Works even on Full Gym with nothing ticked yet. */
export function markWeightMissing(t, implement, weightValue, displayUnit = "lb") {
  if (!isFixedSize(implement) || !(weightValue > 0) || !t) return { removed: false, snapped: 0 };
  const a = structuredClone(t.programming || PG.defaultAnswers());
  const u = a.weightsUnit === "kg" ? "kg" : "lb";
  const scale = displayUnit === u ? 1 : u === "kg" ? 1 / 2.20462 : 2.20462;
  const target = weightValue * scale;
  const setList = PG.WEIGHT_SETS[implement]?.[u] || [];
  if (!setList.length) return { removed: false, snapped: 0 };
  const current = a.weights?.[implement]?.length
    ? [...a.weights[implement]]
    : (a.equipment === "Full Gym" ? [...setList] : PG.defaultWeights(implement, u, a.equipment));
  const match = current.find(x => Math.abs(Number(x) - target) <= (u === "kg" ? 0.6 : 1.0));
  if (match == null) return { removed: false, snapped: 0 };
  const next = current.filter(x => x !== match);
  if (!next.length) return { removed: false, snapped: 0 };
  a.weights = { ...(a.weights || {}), [implement]: next };
  a.weightsUnit = u;
  if (!a.gear?.length) a.gear = PG.GEAR_IDS.filter(g => (SP.GEAR[a.equipment] || SP.GEAR["Full Gym"]).includes(g) && g !== "bodyweight");
  a.gearExact = true;
  t.programming = PG.normalizeAnswers(a);
  if (t.customProgram) t.customProgram.answers = { ...t.customProgram.answers, weights: t.programming.weights, weightsUnit: t.programming.weightsUnit };
  let snapped = 0;
  if (t.active?.exercises?.length) {
    for (const ex of t.active.exercises) {
      const imp = ex.implement || implementOf(ex.baseName || ex.name, t.customProgram);
      if (imp !== implement) continue;
      for (const s of ex.sets || []) {
        if (s.completed || !(s.weight > 0)) continue;
        const fix = snapToOwned(s.weight, imp, t.programming, displayUnit);
        if (Math.abs(fix - s.weight) > 0.01) { s.weight = fix; snapped++; }
      }
      if (ex.ramp) {
        ex.sets = (ex.sets || []).filter((s, idx, arr) => idx === arr.findIndex(o => Math.abs((o.weight || 0) - (s.weight || 0)) < 0.01));
      }
    }
  }
  return { removed: true, weight: match, unit: u, snapped };
}
/** The heaviest owned weight in pounds, or 0 when the list is empty. */
export function heaviestOwned(implement, answers) {
  const list = (ownedList(implement, answers) || []).map(Number).filter(Number.isFinite);
  return list.length ? Math.max(...list) * (answers?.weightsUnit === "kg" ? 2.20462 : 1) : 0;
}
/**
 * The most reps a set of this lift is ever written for: twice the top of its rep range, never under 15 or over 25. Past that
 * a set is a test of patience, and a slower lowering, a pause or a harder version of the lift does more.
 */
export function repCeiling(ex) {
  const top = Number(ex?.targetRepMax) || Number(ex?.targetRepMin) || 10;
  return Math.max(15, Math.min(25, 2 * top));
}
/**
 * Asked for more than the heaviest weight they own: keep the heaviest and add the reps that make it as hard, up to the lift's
 * rep ceiling, and say to lower it slowly. At the ceiling the note says the weight is outgrown. Returns true when it changed the sets.
 */
export function heaviestIsTooLight(rx, wanted, implement, answers, ex, unit = "lb") {
  if (ex?.protocol === "myo" || ex?.protocol === "restpause") return false; // the protocol IS the progression: minis stay small, never rewritten to the activation count
  const top = heaviestOwned(implement, answers);
  if (!(top > 0) || !(wanted > top + 0.5)) return false;
  const reps = Math.max(1, ...rx.sets.map(s => s.reps || 0)), rir = Math.max(0, ex?.targetRir ?? 2), e1 = e1RM(wanted, reps, rir), cap = Math.max(reps, repCeiling(ex));
  let more = Math.min(reps, cap);
  while (more < cap && loadAt(e1, more + 1, 10 - rir) >= top) more++;
  const outgrown = more >= cap && loadAt(e1, cap + 1, 10 - rir) >= top;
  rx.sets = rx.sets.map(s => (s.weight > 0 ? { ...s, weight: Math.round(top * 100) / 100, reps: Math.min(cap, Math.max(s.reps || 0, more)) } : s));
  const shown = unit === "kg" ? `${Math.round(top / 2.20462)} kg` : `${Math.round(top)} lb`;
  const applied = Math.max(0, ...rx.sets.map(s => (s.weight > 0 ? s.reps || 0 : 0)));
  rx.note = outgrown
    ? `Your heaviest is ${shown}, and you have outgrown it: do ${applied} reps, 3 seconds down with a 1 second pause at the bottom. A heavier weight or a harder version of this lift is the next step (Swap).`
    : `Your heaviest is ${shown}: do ${applied} reps and take 3 seconds to lower each one.`;
  return true;
}
/**
 * The next weight this player owns can be far away (30 to 40 lb dumbbells). When the plan says "heavier" and the rack says "same", add
 * reps instead, and make the jump once the sets show it is within reach. Without this the weight sat still while the note said it rose.
 */
function ownedStep(rx, prev, wanted, implement, answers, ex) {
  if (ex?.protocol === "myo" || ex?.protocol === "restpause") return; // activation-then-minis never becomes uniform straight sets
  const was = prev ? Math.max(0, ...prev.sets.map(s => s.weight)) : 0, now = Math.max(0, ...rx.sets.map(s => s.weight || 0));
  if (!(was > 0) || wanted <= was + 0.5 || Math.abs(now - was) > 0.5) return;
  const toLb = answers.weightsUnit === "kg" ? 2.20462 : 1, next = ownedList(implement, answers).map(x => x * toLb).filter(x => x > was + 0.5).sort((a, b) => a - b)[0];
  const low = ex.targetRepMin ?? 8, reps = Math.min(...prev.sets.map(s => s.reps)), best = Math.min(...prev.sets.map(s => e1RM(s.weight, s.reps, 1)));
  if (next && loadAt(best, low, 9) >= next) { rx.sets = rx.sets.map(s => ({ ...s, weight: Math.round(next * 100) / 100, reps: low })); rx.note = `Next weight up, back to ${low} reps.`; return; }
  const more = Math.min(reps + 1, Math.max(reps, repCeiling(ex)));
  rx.sets = rx.sets.map(s => ({ ...s, reps: more })); rx.note = `Same weight, aim for ${more} reps.`;
}
/** The lightest bar the player owns, in pounds: the floor no barbell prescription goes under. */
export function lightestBarLb(answers) {
  const u = answers?.weightsUnit === "kg" ? "kg" : "lb", toLb = u === "kg" ? 2.20462 : 1;
  const list = (answers?.barbells?.length ? answers.barbells : PG.defaultBars(u, answers?.equipment)).map(Number).filter(x => x > 0);
  return Math.min(...list.map(x => x * toLb));
}
/** A barbell cannot weigh less than the bar. Close to it: use the empty bar. Well under it: say so, since a lighter bar or dumbbells are the answer. */
function barFloor(rx, unit, bar = barLb(unit)) {
  const top = Math.max(0, ...rx.sets.map(s => s.weight || 0));
  if (!(top > 0) || rx.sets.every(s => !(s.weight > 0) || s.weight >= bar - 0.01)) return;
  const barName = unit === "kg" ? `${Math.round(bar / 2.20462)} kg bar` : `${Math.round(bar)} lb bar`;
  if (top >= bar * 0.75) { rx.sets = rx.sets.map(s => ({ ...s, weight: s.weight > 0 ? Math.max(bar, s.weight) : s.weight })); if (top < bar) rx.note = `Start with the empty ${barName}.`; }
  else rx.note = `Lighter than your ${barName}: use a lighter bar or dumbbells.`;
}
/**
 * A typed age is right for a year at most. `profile.ageAsOf` remembers which age was given and when; each full year after that adds one.
 * An age edited on the Program page or in the goal check starts the clock again, and both places then hold the same number.
 * True when something changed and needs saving.
 */
export function keepAge(t, today = dayKey()) {
  const p = t?.profile, a = t?.programming, was = p?.ageAsOf;
  if (!p || p.assumed?.includes("age")) return false;
  const mine = Number(p.age) || 0, plan = Number(a?.age) || 0, edited = was ? plan > 0 && plan !== was.age && mine === was.age : plan > 0 && plan !== PG.defaultAnswers().age;
  let age = edited || !(mine > 0) ? plan : mine, date = was && was.age === age ? was.date : today;
  if (!(age > 0)) return false;
  const years = Number(today.slice(0, 4)) - Number(date.slice(0, 4)) - (today.slice(5) < date.slice(5) ? 1 : 0);
  if (years >= 1) { age = Math.min(100, age + years); date = `${Number(date.slice(0, 4)) + years}${date.slice(4)}`; }
  if (was?.age === age && was.date === date && mine === age && (!a || plan === age)) return false;
  p.age = age; p.ageAsOf = { age, date };
  if (a) a.age = age;
  return true;
}
/** The implement an exercise is done with: the first of its gear the player owns ("Dumbbell Bench Press" → dumbbell). */
const NAMED_IMPLEMENTS = [[/\bdumbbells?\b|\bdb\b/i, "dumbbell"], [/\bkettlebells?\b|\bkb\b/i, "kettlebell"], [/\bmedicine ball\b|\bmed ball\b/i, "medicineBall"], [/\bslam ball\b/i, "slamBall"], [/\bband(s|ed)?\b/i, "band"]];
export function implementOf(name, program) {
  const m = SP.CATALOG.find(x => x.name === name);
  // A lift picked from the full library (a swap, or added by hand) is not in the planner's catalog: its name says what it is done with.
  if (!m) return NAMED_IMPLEMENTS.find(([re]) => re.test(String(name || "")))?.[1] || null;
  const own = program?.config ? SP.makeCtx(program.config).gear : m.gear;
  return SP.usableGear(m, own)[0] || m.gear[0] || null;
}
/** Prescribed sets, eased back in when a joint is in its last rehab stage: 60% of what the lift was at before the
 *  return began, 10% more each week, or the plan's own ramp when the player eased it in from the injury guide (rehab.mjs).
 *  Working from this week's lighter sets would shrink the weight again every session, so the share applies to the pre-return loads. */
export function prescribeSets(ex, program, pos, opts = {}) {
  // A joint in its last rehab stage: start from what this lift was at before the return began, at its ramp's share (rehab.mjs returnShare).
  // Working from the lighter sets of this week instead would shrink the weight again every session.
  const ease = program?.rehab ? RH.easing(program.rehab, PG.injuryFlags(ex.baseName || ex.name), opts.now ?? Date.now()) : null;
  if (!ease) return prescribeFull(ex, program, pos, opts);
  const rx = prescribeFull(ex, program, pos, { ...opts, sessions: (opts.sessions || []).filter(s => Date.parse(s.date) < ease.from) });
  const imp = ex.implement || implementOf(ex.baseName || ex.name, program) || "barbell";
  return { ...rx, sets: rx.sets.map(s => (s.weight > 0 ? { ...s, weight: snapToOwned(roundToLoadable(s.weight * ease.share, opts.unit || "lb", imp), imp, program?.answers, opts.unit) } : s)),
    note: rx.sets.some(s => s.weight > 0) ? `Lighter on purpose: ${Math.round(ease.share * 100)}% while your ${ease.area.toLowerCase()} gets used to it.` : `Stop well short of failure while your ${ease.area.toLowerCase()} gets used to it.` };
}
function prescribeFull(ex, program, pos, opts = {}) {
  const imp = ex.implement || implementOf(ex.baseName || ex.name, program);
  const build = impl => {
    const raw = prescribeSetsRaw(ex, program, pos, { ...opts, implement: impl });
    // Week-to-week regulation from this lift's last session (micro-cycle.mjs); snap and heaviest-weight cap run right after
    // so `heaviestIsTooLight` sees the unsnapped wanted load and prescribes slow-lowering + extra reps when the rack tops out.
    const pain = opts.pain?.[PR.painKey(ex.baseName || ex.name)]?.level ?? "clear";
    const rx = MC.regulate(raw, ex, { last: MC.lastExposure(opts.sessions, ex, opts.now ?? Date.now()), pain, deload: !!pos?.deload,
      unit: opts.unit || "lb", equipment: impl || "barbell" });
    if (raw.wave) ex.wave = raw.wave; else delete ex.wave; // saved with the workout, so the next wave builds on this training max (smart-coach.mjs)
    if (ex.wave && rx.sets.length < ex.wave.reps.length) ex.wave = { ...ex.wave, reps: ex.wave.reps.slice(0, rx.sets.length) }; // sets taken off for pain are not missed sets
    if (impl && ownedList(impl, program?.answers)?.length) {
      const wanted = Math.max(0, ...rx.sets.map(s => s.weight || 0)), prev = MC.lastExposure(opts.sessions, ex, opts.now ?? Date.now());
      rx.sets = rx.sets.map(s => ({ ...s, weight: snapToOwned(s.weight, impl, program.answers, opts.unit) }));
      if (!heaviestIsTooLight(rx, wanted, impl, program.answers, ex, opts.unit)) ownedStep(rx, prev, wanted, impl, program.answers, ex);
    }
    else if (impl === "dumbbell" && Math.max(0, ...rx.sets.map(s => s.weight || 0)) > 50) {
      const top = Math.max(...rx.sets.map(s => s.weight || 0)), shown = opts.unit === "kg" ? `${Math.round(top / 2.20462)} kg` : `${Math.round(top)} lb`;
      rx.note = `${rx.note || ""} No ${shown} dumbbells? Tick the ones you have under Equipment and the weights will match them.`.trim();
    }
    return rx;
  };
  let rx = build(imp), fellBack = false;
  if (imp === "barbell" && !ex.implement && !/landmine/i.test(ex.baseName || ex.name) && !/^(warm-?up)/i.test(ex.name || "")) {
    // Nobody chose the bar: when it cannot go this light, dumbbells are the prescription, not an unloadable bar.
    const light = lightestBarLb(program?.answers), top = Math.max(0, ...rx.sets.map(s => s.weight || 0));
    // Owned means ticked, or a full gym's assumed rack — never the home set the planner merely assumes (ownedList fills that in).
    const tickedDb = (program?.answers?.weights?.dumbbell || []).filter(x => typeof x === "number");
    const haveDb = tickedDb.length > 0 || (!program?.answers?.gearExact && program?.answers?.equipment === "Full Gym") || (program?.answers?.gear || []).includes("dumbbell");
    const dbOk = top > 0 && top < light * 0.75 && haveDb
      && SP.CATALOG.some(x => x.name === (ex.baseName || ex.name) && x.gear.includes("dumbbell"));
    if (dbOk) {
      const alt = build("dumbbell");
      if (Math.max(0, ...alt.sets.map(s => s.weight || 0)) > 0) {
        ex.implement = "dumbbell"; ex.name = displayName(ex.baseName || ex.name, "dumbbell");
        const barName = (opts.unit || "lb") === "kg" ? `${Math.round(light / 2.20462)} kg bar` : `${Math.round(light)} lb bar`;
        alt.note = `Your lightest bar is the ${barName}, so dumbbells instead — same work, a load you own.`;
        rx = alt; fellBack = true; // falls through to the shared tail below (pause, fatigue, bodyweight) with the dumbbell prescription
      }
    }
    if (!fellBack) barFloor(rx, opts.unit || "lb", light);
  } else if (imp === "barbell" && !/landmine/i.test(ex.baseName || ex.name)) barFloor(rx, opts.unit || "lb", lightestBarLb(program?.answers));
  if ((ex.tracking === "weighted" || ex.tracking === "bodyweight") && !ex.protocol && ex.kind !== "metcon" && !/^(warm-?up|skill):/i.test(ex.name || "")) ex.pause = pauseFor(ex.baseName || ex.name, program?.primaryGoal);
  const fat = FL.prescriptionAdjustment(ex, opts.sessions || [], { now: opts.now ?? Date.now() });
  if (fat.note) rx.note = `${rx.note || ""} ${fat.note}`.trim();
  if (!pos?.deload && !ex.protocol && ex.kind !== "metcon" && ex.tracking !== "timed") {
    if (fat.holdSetBump) {
      const prevSets = MC.lastExposure(opts.sessions, ex, opts.now ?? Date.now())?.sets?.length || 0;
      if (prevSets > 0 && rx.sets.length > prevSets) rx.sets = rx.sets.slice(0, Math.max(2, prevSets));
    }
    if (fat.trimSet && rx.sets.length > 2) rx.sets = rx.sets.slice(0, rx.sets.length - 1);
    if (fat.rirDelta > 0) {
      rx.sets = rx.sets.map(s => ({ ...s, rir: Math.min(5, (s.rir ?? ex.targetRir ?? 2) + fat.rirDelta) }));
      rx.rirDelta = fat.rirDelta;
    }
    if (!rx.wave && fat.maxReps > 0) {
      rx.sets = rx.sets.map(s => (s.reps >= 12 ? { ...s, reps: fat.maxReps } : s));
    } else if (!rx.wave && fat.repShift > 0) {
      rx.sets = rx.sets.map(s => (s.reps > 0 && s.reps < 15 ? { ...s, reps: Math.min(15, s.reps + fat.repShift) } : s));
    }
  }
  if (fat.restDelta > 0) rx.restDelta = fat.restDelta;
  const bwSpec = BW.bwMoveSpec(ex.baseName || ex.name);
  if (bwSpec && (bwSpec.highRisk || isBodyweightMove(ex.baseName || ex.name, ex.tracking)) && !pos?.deload) {
    const est = BW.estimateBodyweight({ profile: opts.profile, weighins: opts.weighins, answers: program?.answers, bwMemory: opts.bwMemory });
    const eff = BW.effectiveBodyweightLoad(ex, est.lb, { addedLb: Math.max(0, ...rx.sets.map(s => Number(s.weight) || 0)) });
    const hadRecent = !!MC.lastExposure(opts.sessions, ex, opts.now ?? Date.now());
    const baseRir = Number.isFinite(ex.targetRir) ? ex.targetRir : (pos?.rir ?? 2);
    const safeRir = BW.safeBodyweightRir(ex, baseRir, { hasRecentHistory: hadRecent, bwConfidence: est.confidence });
    if (safeRir > baseRir) {
      rx.sets = rx.sets.map(s => ({ ...s, rir: Math.max(s.rir ?? 0, safeRir) }));
      rx.rirDelta = Math.max(rx.rirDelta || 0, safeRir - baseRir);
    }
    if (bwSpec.highRisk && !/warm-up ramp|est\. bodyweight|bodyweight/i.test(rx.note || "")) {
      const bwText = est.confidence === "exact" ? `${fmtWeight(est.lb, opts.unit || "lb")} bodyweight` : `~${fmtWeight(est.lb, opts.unit || "lb")} est. bodyweight`;
      rx.note = `${rx.note || ""} (${bwText}, ~${fmtWeight(eff.lb, opts.unit || "lb")} effective — complete the warm-up ramp right above before working sets.)`.trim();
    }
  }
  return rx;
}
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
  // From the range before any compensation, not the already-bumped one: swapping back and forth must not ratchet the reps up.
  const omin = oldEx?.repBase?.min ?? oldEx?.targetRepMin, omax = oldEx?.repBase?.max ?? oldEx?.targetRepMax;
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
  rx2.note = "Lighter weight, so a few more reps.";
  return rx2;
}
/** Metcon + intensifier rows. Metcon rounds stay fixed (no autoregulation: the protocol IS the progression);
 *  myo/rest-pause lift the SmartCoach/seeded weight of the underlying lift with an intensified rep scheme. */
function metconSets(ex) {
  const done = o => ({ ...o, completed: false });
  if (ex.protocol === "tabata") return { sets: Array.from({ length: ex.rounds || 8 }, () => done({ reps: 0, weight: 0, rir: 0, durationSecs: 20 })), note: "Tap Start timer: 20 seconds on, 10 off. Log your lowest and highest round after." };
  if (ex.protocol === "amrap") return { sets: [], note: `As many rounds as you can in ${ex.minutes} minutes. Tap + Round after each one.` };
  if (ex.protocol === "chipper") return { sets: (ex.movements || []).map(m => done({ reps: m.reps || 0, weight: 0, rir: 0, durationSecs: 0 })), note: "One pass, for time. Check off each movement." };
  const rounds = ex.rounds || 10, per = (ex.movements || []).reduce((s, m) => s + (m.reps || 0), 0);
  return { sets: Array.from({ length: rounds }, () => done({ reps: per, weight: 0, rir: 0, durationSecs: 60 })), note: `Start a round every minute, ${rounds} rounds.` };
}
const CLUSTER_REPS = 4, clampTo = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const ACT_RIR = program => (Number(program?.answers?.age) >= 55 ? 2 : 1);
function intensifierSets(ex, program, pos, opts) {
  const act = ex.activation ?? ex.targetRepMax ?? 8;
  // The weight is for the first set, the one that counts: `act` reps with one left. Its own past first sets drive it, and it climbs
  // a rep at a time over CLUSTER_REPS before the weight does: 5 lb a session is a third of what a small lift weighs.
  const plain = prescribeSetsRaw({ ...ex, protocol: undefined, track: trackOf(ex), targetRepMin: act, targetRepMax: act + CLUSTER_REPS, targetRir: ACT_RIR(program) }, program, pos, opts);
  const w = plain.sets[0]?.weight ?? 0, first = pos?.deload ? act : clampTo(plain.sets[0]?.reps || act, act, act + CLUSTER_REPS);
  const total = ex.targetSets ?? 3;
  const n = pos?.deload ? Math.max(1, Math.floor((ex.baseSets ?? total) / 2)) : total;
  const minis = Math.max(1, Math.min(ex.protocol === "restpause" ? 2 : 3, n - 1));
  const miniReps = ex.protocol === "restpause" ? Math.max(3, Math.round(act / 2)) : (ex.miniReps ?? 5);
  const rows = [{ reps: first, weight: w, rir: 1, completed: false },
    ...Array.from({ length: minis }, () => ({ reps: miniReps, weight: w, rir: 0, completed: false }))];
  return { sets: rows, note: `${first} reps, rest 20 seconds, then ${minis} short set${minis > 1 ? "s" : ""} of ${miniReps} with 20 seconds between.` };
}
const bandNote = rir => `A band tension to start with. Use a lighter band if you can't reach the reps, a heavier one if you have more than ${rir} rep${rir === 1 ? "" : "s"} left. Log the tension printed on the band you use.`;
function prescribeSetsRaw(ex, program, pos, { sessions = [], profile = null, weighins = null, bwMemory = null, unit = "lb", now = Date.now(), implement = null } = {}) {
  if (ex.kind === "metcon") return metconSets(ex);
  if (ex.protocol === "myo" || ex.protocol === "restpause") return intensifierSets(ex, program, pos, { sessions, profile, unit, now, implement });
  const reps = ex.targetRepMin ?? 8, rir = ex.targetRir ?? pos?.rir ?? 2, n = Math.max(1, ex.targetSets ?? 3);
  const blank = (weight, note) => ({ sets: Array.from({ length: n }, () => ({ reps, weight, rir, completed: false })), note });
  if (ex.tracking === "timed") {
    const rpe = EF.prescribedRpe({ ...ex, targetRir: ex.targetRir ?? pos?.rir ?? null });
    return { sets: Array.from({ length: n }, () => ({ reps: 0, weight: 0, durationSecs: ex.targetSeconds ?? 60, rpe, rir: EF.rirFromRpe(rpe), completed: false })), note: null };
  }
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
        if (e1 > 0) rows = rows.map(r => ({ ...r, weightLb: roundToLoadable(loadAt(e1, r.reps, 10 - rir), unit, implement || "barbell") }));
      }
      // A band lift logged before tension was asked for has reps but no number: it starts from the estimate like a new one.
      const tension = isBandLoaded(ex.baseName || ex.name, implement) && !rows.some(r => r.weightLb > 0) ? estimateLoad(ex.baseName || ex.name, profile, program.answers, reps, rir, unit, implement) : 0;
      return { sets: rows.map(r => ({ reps: r.reps, weight: r.weightLb || tension || 0, rir, completed: false })), note: tension ? bandNote(rir) : rx.reason, ...(rx.wave ? { wave: rx.wave } : {}) };
    }
  }
  const base = ex.baseName || ex.name, seed = LOAD_SEEDS[base];
  const seeded = !seed || !implement || seed[2] === implement || (seed[2] === "barbell" && implement === "machine") ? seedLoad(base, profile, reps, rir, unit) : null; // a barbell seed doesn't fit a dumbbell choice
  if (seeded) return blank(seeded, "Starting weight from your 5-rep max.");
  const est = estimateLoad(base, profile, program?.answers, reps, rir, unit, implement);
  if (est && isBandLoaded(base, implement)) return blank(est, bandNote(rir));
  if (est) return blank(est, "An estimate to start with. Adjust it after the first set.");
  if (isBoxSquatMove({ ...ex, baseName: base, implement })) return blank(0, `Use the box height to adjust depth. Stop with about ${rir} rep${rir === 1 ? "" : "s"} left.`);
  if (isBodyweightSquat({ ...ex, baseName: base, implement })) return blank(0, `Use the incline angle to adjust difficulty. Stop with about ${rir} rep${rir === 1 ? "" : "s"} left.`);
  if (isBodyweightMove(base, ex.tracking)) {
    const est = BW.estimateBodyweight({ profile, weighins, answers: program?.answers, bwMemory });
    const eff = BW.effectiveBodyweightLoad(base, est.lb);
    const bwSpec = BW.bwMoveSpec(base);
    const safeRir = BW.safeBodyweightRir(ex, rir, { hasRecentHistory: false, bwConfidence: est.confidence });
    const bwTxt = est.confidence === "exact" ? `${fmtWeight(est.lb, unit)} bodyweight` : `~${fmtWeight(est.lb, unit)} est. bodyweight`;
    const note = bwSpec?.highRisk
      ? `${bwTxt} (~${fmtWeight(eff.lb, unit)} effective). Complete the warm-up ramp above first, and stop with about ${safeRir} rep${safeRir === 1 ? "" : "s"} left.`
      : `Your bodyweight is the load. ${bwTxt} (~${fmtWeight(eff.lb, unit)} effective). Stop with about ${safeRir} rep${safeRir === 1 ? "" : "s"} left.`;
    return { ...blank(0, note), sets: blank(0, note).sets.map(s => ({ ...s, rir: safeRir })) };
  }
  return blank(0, `Pick a weight you could lift for ${rir} more rep${rir === 1 ? "" : "s"}.`);
}

// ---------- Best-estimate loads (no history, no 5RM) ----------
/** Typical 5-rep maxes (lb) for a 180 lb man by experience; women ×0.55, not given ×0.8; squat/deadlift scale off bench. */
const BENCH5 = { Beginner: 95, Intermediate: 155, Advanced: 205, Veteran: 245, Expert: 245 };
const ANCHOR_SCALE = { bench: 1, squat: 1.3, deadlift: 1.55 };
/** The player's 5RM for an anchor lift: their own number when given, else a population estimate from their answers. */
export function fiveRMFor(anchor, profile, answers) {
  const own = Number(profile?.[FIVE_RM[anchor]]);
  if (own > 0) return own;
  const typical = typicalFiveRM(anchor, profile, answers);
  // Someone who squats twice the typical load does not pull the typical deadlift. The lifts they gave us scale the one they
  // did not, a tenth lighter than a straight read across because lifts differ. The first logged set replaces it.
  const known = Object.keys(FIVE_RM).filter(k => Number(profile?.[FIVE_RM[k]]) > 0);
  if (!known.length) return typical;
  const ratio = known.reduce((n, k) => n + Number(profile[FIVE_RM[k]]) / typicalFiveRM(k, profile, answers), 0) / known.length;
  return typical * Math.min(2.5, Math.max(0.5, ratio)) * 0.9;
}
/** What a lifter of this experience, sex, body weight and age typically moves for 5, before anything is known about them. */
function typicalFiveRM(anchor, profile, answers) {
  const a = answers || {}, exp = PG.experienceFor(PG.yearsOf(a)); // the measured goal (pursuit or tracked) shapes experience; otherwise training years
  const sex = a.sex || profile?.sex, sx = sex === "female" ? 0.55 : sex === "male" ? 1 : 0.8;
  const bw = Number(profile?.weight || profile?.bodyWeight || profile?.initialWeight) || 0, ref = sex === "female" ? 145 : 180;
  const bwF = bw > 60 && bw < 500 ? Math.min(1.3, Math.max(0.7, (bw / ref) ** 0.67)) : 1;
  const age = Number(a.age) || 35, ageF = age >= 55 ? 0.85 : age >= 40 ? 0.95 : 1;
  return BENCH5[exp] * ANCHOR_SCALE[anchor] * sx * bwF * ageF;
}
/** [pattern, anchor, fraction of anchor e1RM, implement]. First match wins; dumbbell fractions are per hand. */
const LOAD_RULES = [
  // Jumps, throws, sprints and drags: nothing here can be guessed from a lift.
  [/\b(hops?|hurdles?|jumps?|bounds?|throws?|slams?|sprints?|medicine ball|sled|yoke|car deadlift|tire|keg|atlas|stones?)\b/, null, 0, "bodyweight"],
  [/pallof/, "bench", 0.12, "cable"],
  // Bodyweight first: these names also match the loaded rules below (an incline push-up is not an incline press, a pistol squat is not a squat, a suspension or inverted row is not a barbell row).
  [/dip|pull-?up|chin-?up|push-?up|pistol|sissy|nordic|skin-the-cat|l-sit|handstand|planche|front lever|back lever|muscle-?up|rope climb|knee-to-elbow|toes-to-bar|wall sit|dead bug|bird dog|plank|bodyweight|suspension|\brings?\b|\btrx\b|inverted|australian|body rows?|doorframe|towel row/, null, 0, "bodyweight"],
  [/kettlebell swing/, "deadlift", 0.18, "kettlebell"], [/goblet/, "squat", 0.25, "dumbbell"], [/leg press/, "squat", 1.6, "machine"],
  [/leg curl|hamstring curl/, "squat", 0.3, "machine"], [/leg extension/, "squat", 0.35, "machine"], [/calf/, "squat", 0.55, "machine"],
  [/lunge|split squat|step-?up/, "squat", 0.18, "dumbbell"], [/hip thrust|glute bridge/, "deadlift", 0.7, "barbell"],
  [/romanian|\brdls?\b|stiff|good morning/, "deadlift", 0.55, "barbell"], [/shrug/, "deadlift", 0.35, "dumbbell"], [/farmer|carry/, "deadlift", 0.3, "dumbbell"],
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
  [/pec deck|machine (chest )?fl(y|ye|yes|ies)\b/, "bench", 0.4, "machine"], // a stack, not a dumbbell in each hand
  [/\bfl(y|ye|yes|ies)\b|pec deck/, "bench", 0.14, "dumbbell"],
  [/barbell curl|ez.?bar curl/, "bench", 0.38, "barbell"], [/curl/, "bench", 0.16, "dumbbell"],
  [/pushdown|push-down/, "bench", 0.3, "cable"], [/skull|tricep|extension|kickback/, "bench", 0.14, "dumbbell"],
  [/pulldown|pull-down/, "bench", 0.65, "cable"], [/cable row|seated row|machine row/, "bench", 0.6, "cable"],
  [/dumbbell.*row|one-arm row/, "bench", 0.3, "dumbbell"], [/\brows?\b/, "bench", 0.65, "barbell"],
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
/** True when a band is the load (Daniel, 2026-12-24: band lat pulldowns said "Your bodyweight is the load"). A band that helps you up, as in band-assisted pull-ups, is not: there the load is still you. */
export function isBandLoaded(name, implement = null) {
  const n = String(name || "");
  if (/(^|[^a-z])assisted\b/i.test(n)) return false;
  if (implement) return implement === "band";
  const cat = SP.CATALOG.find(m => m.name === n);
  return cat ? cat.gear.length > 0 && cat.gear.every(g => g === "bandHandle" || g === "bandLoop" || g === "band") : /\bband(s|ed)?\b/i.test(n);
}
/** A band move inside another line of the workout: "Warm-up: Band Pull-Aparts (15)", "Warm-up: Practice Set of Band Rows (...)", "Rehab: Band Row". */
const BAND_LINE = /^(?:warm-?up|rehab)\s*:\s*(?:practice set of\s+)?/i;
const NOT_A_BAND = /\b(?:it|iliotibial)[\s-]+band\b/i; // the IT band is a part of the leg
/**
 * True when a band is what this workout item is loaded with, so its number is the band's tension: a band lift, a band drill
 * in a warm-up, the practice set of a band lift, a band rehab move, an exercise filed under bands in the library. A band that
 * helps you up is not (its tension comes off your bodyweight: setup.mjs).
 */
export function bandIsLoad(e, equipment = null) {
  const n = String(e?.baseName || e?.name || "").replace(BAND_LINE, "");
  if (!n || /(^|[^a-z])assisted\b/i.test(n) || NOT_A_BAND.test(n)) return false;
  if (e.implement) return e.implement === "band";
  if (equipment) return equipment === "bands";
  return /\bband(s|ed)?\b/i.test(n);
}
/** A band drill in a warm-up, with the reps its name asks for: "Warm-up: Band Pull-Aparts (15)" is 15 reps against a band. */
export function bandDrill(name) {
  const m = /^warm-?up\s*:\s*(band\b[^()]*?)\s*\((\d+)\b[^)]*\)\s*$/i.exec(String(name || ""));
  return m && !/practice set|ramp-up/i.test(m[1]) ? { base: m[1].trim(), reps: Number(m[2]) } : null;
}
/** [movement, share of the bench press e1RM]. Tension a band move starts at; first match wins. The small joint drills come
 *  first so "Band External Rotation" is never read as a press or a row. */
const BAND_RULES = [
  [/pull-?apart|rotation|ankle|turn-?out|side steps?|lateral walk|monster walk|clamshell|dislocat|pass-?through/, 0.07],
  [/lateral raise|front raise|face pull|rear delt|reverse fl|pallof|\bfl(y|ye|yes|ies)\b|y-t-w/, 0.1],
  [/curl|pushdown|push-down|tricep|extension|kickback/, 0.18],
  [/pulldown|pull-down|\brows?\b/, 0.33],
  [/good morning|pull-?through|hip thrust|glute bridge|abduction|adduction/, 0.3],
  [/squat|deadlift|press|push-?up|chest|lunge/, 0.35],
];
const BAND_DEFAULT = 0.15, BAND_EASY = 0.6; // any other band move; a warm-up, a practice set or a rehab move against the same rule
/**
 * The band tension to start a move at, in lb, before the player has logged one (Daniel, 2026-12-29: "i need a weight for
 * all band movements, even warmups"). Sized from the player's pressing strength, kept light for warm-ups and rehab, then
 * brought to a band they ticked (the next one down, never above), or to 5 lb / 2.5 kg steps when none are ticked. Never 0.
 */
export function bandTension(name, profile, answers, { reps = 10, rir = 2, unit = "lb", easy = false } = {}) {
  const n = String(name || "").replace(BAND_LINE, "").toLowerCase();
  const frac = (BAND_RULES.find(r => r[0].test(n)) || [null, BAND_DEFAULT])[1];
  const raw = loadAt(e1RM(fiveRMFor("bench", profile, answers), 5) * frac, Math.max(1, reps), 10 - Math.max(0, Math.min(5, rir ?? 2))) * (easy ? BAND_EASY : 1);
  const owned = ownedList("band", answers);
  if (owned?.length) return snapToOwned(Math.max(raw, 0.01), "band", answers, unit);
  return roundToLoadable(Math.max(raw, 1), unit, "band");
}
/** True for exercises where your own bodyweight is the load (rows on straps, rings or a bar, push-ups, pull-ups...). A lift named "Weighted ..." is not. */
export function isBodyweightMove(name, tracking = null) {
  if (/^weighted\b/i.test(String(name))) return false;
  if (tracking === "bodyweight") return true;
  const cat = SP.CATALOG.find(m => m.name === name);
  if (cat) return !cat.gear.some(g => WEIGHT_GEAR.has(g)) && !isBandLoaded(name);
  if (isBandLoaded(name)) return false;
  const rule = LOAD_RULES.find(r => r[0].test(String(name).toLowerCase()));
  return !!rule && !rule[1];
}
/** Best-estimate working weight (lb) for any lift at `reps` × `rir`, or null when it's bodyweight / unknown. */
export function estimateLoad(name, profile, answers, reps = 8, rir = 2, unit = "lb", implement = null) {
  if (/^skill:/i.test(String(name))) return null; // skill drills are bodyweight practice (gymnastics.mjs)
  if (name === BOX_LIFT) { const back = estimateLoad(BACK_LIFT, profile, answers, reps, rir, unit, "barbell"); return back == null ? null : roundToLoadable(back * BOX_FACTOR, unit, "barbell"); }
  if (isBandLoaded(name, implement)) return bandTension(name, profile, answers, { reps, rir, unit });
  const cat = SP.CATALOG.find(m => m.name === name);
  if (cat && !cat.gear.some(g => WEIGHT_GEAR.has(g))) return null; // the catalog lists no gear that holds weight (straps, bar hang, floor): nothing to load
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
  const finalImp = imp === "kettlebell" ? "dumbbell" : imp;
  const r = roundToLoadable(lb, unit, finalImp);
  if (!(r > 0)) return null;
  const snapped = snapToOwned(r, imp, answers, unit);
  return snapped > 0 ? snapped : r;
}

// ---------- Plain-words explanations ----------
const LABEL = id => PG.PRIORITIES.find(p => p.id === id)?.label || id;
const EQUIPMENT_TEXT = { "Full Gym": "any gym equipment", "Home Gym": "a barbell, dumbbells, kettlebells, a pull-up bar and bands", Minimal: "dumbbells, kettlebells, bands and a pull-up bar", Bodyweight: "your bodyweight only" };
const short = d => (/^Day\s+\d+/i.test(d || "") ? d : (d || "").slice(0, 3));
const lifts = p => p.days.flatMap(d => d.items.filter(it => it.kind === "lift"));
/** The program at a glance: [label, fact] rows. Facts a player can use, no reasoning (Docs/DESIGN_SYSTEM.md, "Voice"). */
export function explainProgram(program, profile = null) {
  const a = program.answers, out = [], m = program.meso;
  const goal = a.pursuitGoal, level = goal && GL.levelById(goal.programLevel || goal.level).name;
  if (goal) out.push(["Goal", `${GL.goalById(goal.id).name}, ${level} level`]);
  const pctList = a.priorityMode === "custom" && a.priorityPercents
    ? a.priorities.filter(id => (a.priorityPercents[id] || 0) > 0).map(id => `${LABEL(id)} ${a.priorityPercents[id]}%`).join(", ")
    : (a.priorityMode === "custom" ? a.priorities : a.priorities.slice(0, 3)).map(LABEL).join(", ");
  out.push(["Focus", pctList]);
  { const main = program.days.filter(d => !d.session);
    out.push(["Schedule", `${scheduleText(a)}${a.scheduleMode === "rolling" ? "" : ` (${main.map(d => short(d.weekday)).join(", ")})`}, about ${a.sessionLength} minutes each${a.dailyMinutes ? `, ${a.dailyMinutes} minutes a day at most` : ""}`]); }
  const extras = program.days.filter(d => d.session).length;
  if (extras) out.push(["Extra sessions", `${extras} a week, on top of your main workouts`]);
  { const plan = goalPlan(goal), days = a.scheduleMode === "rolling" ? null : a.daysPerWeek;
    if (plan?.idealDays && days && days < plan.idealDays) out.push(["To go further", `${GL.goalById(goal.id).name} goes faster on ${plan.idealDays} days a week`]); }
  { const exp = PG.experienceFor(PG.yearsOf(a));
    const span = { Beginner: "Under 1 year", Intermediate: "1 to 2 years", Advanced: "3 to 5 years" }[exp] || (PG.yearsOf(a) >= 10 ? "10 years or more" : "6 to 9 years");
    out.push(["Experience", goal && !(a.yearsOwn && a.trainingYears >= PG.LEVEL_YEARS[goal.programLevel || goal.level]) ? `${level} (from your goal)` : span]); }
  out.push(["Equipment", a.gear?.length ? a.gear.map(g => PG.GEAR_ITEMS.find(([id]) => id === g)?.[1] || g).join(", ") : `${a.equipment}: ${EQUIPMENT_TEXT[a.equipment]}`]);
  if (a.injuries.length) {
    const healthy = PG.generateProgram({ ...a, injuries: [] }), now = new Set(lifts(program).map(it => it.name));
    const avoided = [...new Set(lifts(healthy).map(it => it.name).filter(n => !now.has(n) && PG.injuryFlags(n).some(f => a.injuries.includes(f))))];
    out.push(["Working around", `${a.injuries.join(", ")}${avoided.length ? `. Left out: ${avoided.slice(0, 4).join(", ")}` : ""}`]);
  }
  { const fails = (PG.ROM_AREAS || []).filter(([id]) => a.rom?.[id] === "fail");
    if (fails.length) out.push(["Mobility", `Extra work for ${fails.map(([, l]) => l.toLowerCase()).join(", ")}`]); }
  if (a.maxHR) out.push(["Zone 2", `${Math.round(a.maxHR * 0.6)} to ${Math.round(a.maxHR * 0.7)} bpm, easy enough to talk`]);
  if (profile && !["benchPress5RM", "squat5RM", "deadlift5RM"].some(k => Number(profile[k]) > 0)) out.push(["Starting weights", "Set by your first workouts"]);
  { const peak = m.weeks.find(w => w.peak);
    out.push(["Training block", `${m.loadingWeeks} building weeks, then a lighter week${peak ? `, then a test week for ${a.peakDate}` : ""}`]); }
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
    else if (st.missedRepsTwice) out.push({ kind: "form", lift: base, text: missedText(base) });
    if (out.length >= 2) break;
  }
  return out.length === 2 && out.every(x => x.kind === "form") ? [{ ...out[0], text: missedText(`${out[0].lift} and ${out[1].lift}`) }] : out;
}
const missedText = lifts => `${lifts}: reps missed two workouts in a row. Drop the weight about 10%, hit every rep, then build back up.`;
/** "4 days a week" or "3 on / 1 off". */
export const scheduleText = a => (a.scheduleMode === "rolling" ? `${a.daysOn} on / ${a.daysOff} off` : `${a.daysPerWeek} days a week`);
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** True when a session matching this exact program day was logged in the mesocycle week. Extra sessions
 *  share one label across the week ("Midday · Accessories"), so matching is by workout name on the same
 *  weekday — a same-named session on another day never marks this one done. Rolling "Day N" entries have
 *  no weekday to match, so they fall back to the exact schedule index when both sides recorded it. */
export function dayDoneThisWeek(t, weekStartMs, day) {
  return (t.sessions || []).some(s => trainedThisWeek(s, weekStartMs, day));
}
function trainedThisWeek(s, weekStartMs, { label, weekday, dayIndex }) {
  if (!s || !sameWorkout(s.programName, label) || !(new Date(s.date).getTime() >= weekStartMs)) return false; // a rebuild may change the note in brackets
  if (Number.isInteger(s.dayIndex) && Number.isInteger(dayIndex)) return s.dayIndex === dayIndex;
  if (!weekday || /^Day \d+$/i.test(weekday)) return true;
  return WEEKDAY_NAMES[new Date(s.date).getDay()] === weekday;
}
/** How that program day stands in the mesocycle week: null when nothing was logged for it, else { status: "done" | "partly", planned, done, left } (calendar.mjs workStatus). */
export function dayStatusThisWeek(t, weekStartMs, day) {
  return workStatus((t.sessions || []).filter(s => trainedThisWeek(s, weekStartMs, day)));
}
const ANSWER_LABEL = { priorities: "Priorities", priorityPercents: "Priority mix", age: "Age", sex: "Sex", trainingYears: "Experience", injuries: "Injuries", equipment: "Equipment", scheduleMode: "Schedule", daysPerWeek: "Days per week", daysOn: "Days on", daysOff: "Days off", sessionLength: "Main session length", sessionsPerDay: "Max sessions per day", dailyMinutes: "Max daily time", weekdays: "Training days", pursuitGoal: "Pursuit goal", trackedGoal: "Tracked goal", focusAreas: "Focus areas" };
const formatPct = (pct, order) => (order || PG.PRIORITY_IDS).filter(id => Number(pct?.[id]) > 0).map(id => `${LABEL(id)} ${pct[id]}%`).join(", ");
const showAnswer = (k, v, a) => k === "priorityPercents" ? (v ? formatPct(v, a?.priorities) : "preset") : k === "priorities" ? v.slice(0, 3).map(LABEL).join(" > ") : k === "pursuitGoal" || k === "trackedGoal" ? (v ? GL.goalLabel(v) : "none") : k === "injuries" ? (v.length ? v.join(", ") : "none")
  : k === "sessionLength" ? `${v} min` : k === "dailyMinutes" ? (v > 0 ? `${v} min` : "no limit") : k === "scheduleMode" ? (v === "rolling" ? "days on / days off" : "same days each week") : k === "trainingYears" ? (EXPERIENCE_OPTIONS.find(o => o[1] === v)?.[2] || `${v} years`) : k === "weekdays" ? (v?.length ? v.map(short).join(", ") : "spread out")
  : k === "sex" ? (PG.SEXES.find(s => s[0] === v)?.[1] || v) : k === "focusAreas" ? ((v || []).map(id => PG.FOCUS_LABEL[id] || id).join(", ") || "none") : String(v);
/** Structured before/after preview metrics for adjusting priority percentages mid-mesocycle. */
export function explainMixDiff(before, after) {
  if (!after) return null;
  const cardioMin = p => (p?.days || []).reduce((n, d) => n + d.items.filter(it => ["cardio", "intervals", "metcon"].includes(it.kind)).reduce((m, it) => m + (Number(it.minutes) || 0), 0), 0);
  const mobMin = p => (p?.days || []).reduce((n, d) => n + d.items.filter(it => ["mobility", "balance", "stability"].includes(it.kind)).reduce((m, it) => m + (Number(it.minutes) || 0), 0), 0);
  const v0 = before ? PG.weeklySets(before) : {}, v1 = PG.weeklySets(after);
  const total0 = Object.values(v0).reduce((s, x) => s + x, 0), total1 = Object.values(v1).reduce((s, x) => s + x, 0);
  const groupDeltas = SP.MUSCLE_GROUPS.map(g => ({ group: g, before: Math.round((v0[g] || 0) * 10) / 10, after: Math.round((v1[g] || 0) * 10) / 10, delta: Math.round(((v1[g] || 0) - (v0[g] || 0)) * 10) / 10 }))
    .filter(x => Math.abs(x.delta) >= 0.5).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  return {
    totalSetsBefore: Math.round(total0 * 10) / 10, totalSetsAfter: Math.round(total1 * 10) / 10,
    setsDelta: Math.round((total1 - total0) * 10) / 10,
    cardioMinBefore: Math.round(cardioMin(before)), cardioMinAfter: Math.round(cardioMin(after)),
    mobMinBefore: Math.round(mobMin(before)), mobMinAfter: Math.round(mobMin(after)),
    loadingWeeksBefore: before?.meso?.loadingWeeks ?? null, loadingWeeksAfter: after.meso.loadingWeeks,
    endRirBefore: before?.meso?.endRir ?? null, endRirAfter: after.meso.endRir,
    sessionsBefore: before?.days?.length ?? 0, sessionsAfter: after.days.length,
    groupDeltas,
    auditScore: after.audit?.score ?? null,
    summary: explainChanges(before, after),
  };
}
/** Mid-mesocycle live reprogramming with new percentage priorities: switches to custom mode, keeps history/XP/streaks,
 *  and preserves the current mesocycle week by default (`continueMeso: true`). */
export function reprogramMix(t, priorityPercents, { continueMeso = true, now = Date.now() } = {}) {
  const before = t.customProgram;
  const cur = PG.normalizeAnswers(t.programming || answersFor(t, {}).answers);
  const nextPct = PG.normalizePercents(priorityPercents, cur.priorities);
  const custom = GL.setPriorityMode(cur, "custom");
  const nextAns = { ...custom, priorityMode: "custom", priorityPercents: nextPct, customPriorityPercents: nextPct, priorities: PG.orderFromPercents(nextPct, custom.priorities) };
  const after = buildFromAnswers(t, nextAns, now, { continueMeso });
  t.lastRebuild = { at: now, changes: explainChanges(before, after) };
  t.prefs ||= {}; t.prefs.log ||= [];
  t.prefs.log.unshift({ at: now, kind: "mix", text: `Priority mix updated (${formatPct(nextPct, after.answers.priorities)})${continueMeso ? " — current mesocycle reprogrammed." : " — new mesocycle started at week 1."}` });
  t.prefs.log = t.prefs.log.slice(0, 20);
  return after;
}
/** What a rebuild changed, in plain words: the answers, then the program (days, exercises, weekly sets, mesocycle). */
export function explainChanges(before, after) {
  const out = [];
  if (!before) return [after.answers?.pursuitGoal ? `Your program was built around your goal, ${GL.goalById(after.answers.pursuitGoal.id).name}.` : after.answers?.trackedGoal ? `Your program follows your priorities and measures ${GL.goalById(after.answers.trackedGoal.id).name} benchmarks.` : "Your program was built from your answers."];
  const a = before.answers, b = after.answers;
  for (const k of Object.keys(ANSWER_LABEL)) {
    const x = k === "priorities" ? a[k].slice(0, 3) : a[k], y = k === "priorities" ? b[k].slice(0, 3) : b[k];
    if (k === "priorities" && (a.priorityPercents || b.priorityPercents)) continue;
    if (JSON.stringify(x ?? null) !== JSON.stringify(y ?? null)) out.push(`${ANSWER_LABEL[k]}: ${showAnswer(k, a[k], a)} → ${showAnswer(k, b[k], b)}.`);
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
  const ctx = SP.makeCtx(program.config), injuries = program.answers.injuries, avoid = [...(program.avoid || []), ...PG.restingKeys(program.rehab)];
  const inDay = new Set(d.items.map(x => x.name)), v = PG.weeklySets(program);
  const orig = SP.CATALOG.find(m => m.name === it.name), rank = orig ? Math.max(1, SP.gearRank(orig, ctx)) : 3; // a loaded lift is swapped for a loadable one
  const liftDays = program.days.filter(x => x.items.some(y => y.kind === "lift")), use = J.useFrom(liftDays, PG.jointOpts(program.config || {}), { items: d.items.filter(x => x !== it) });
  return SP.CATALOG.filter(m => m.pattern === it.pattern && m.name !== it.name && !inDay.has(m.name) && SP.usableGear(m, ctx.gear).length && SP.gearRank(m, ctx) <= rank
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
  const ctx = SP.makeCtx(program.config), injuries = program.answers?.injuries || [], avoid = [...(program.avoid || []), ...PG.restingKeys(program.rehab)];
  const sameGear = x => x.gear.some(g => m.gear.includes(g)) ? 1 : 0;
  return SP.CATALOG.filter(x => x.pattern === m.pattern && x.name !== name && !exclude.includes(x.name) && SP.usableGear(x, ctx.gear).length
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
// ---------- Progression ladders (ladders.mjs) ----------
/** True when a ladder rung can be used in this program: gear the player has, no marked injury it loads, not held out by pain. */
export function rungOk(program, name) {
  const m = SP.CATALOG.find(x => x.name === name);
  if (!m || !program?.config) return false;
  const ctx = SP.makeCtx(program.config), injuries = program.answers?.injuries || [], avoid = [...(program.avoid || []), ...PG.restingKeys(program.rehab)];
  return !!SP.usableGear(m, ctx.gear).length && !PG.injuryFlags(m.name).some(f => injuries.includes(f)) && !avoid.includes(PR.painKey(m.name));
}
/** The move a program lift was built as, before any ladder step. */
export const ladderRoot = it => it?.ladderFrom || it?.name;
/**
 * Puts rung `to` in place of every lift the program built as `root` (on every day; sets and reps kept). Stepping back to `root`
 * clears the mark. Returns the program unchanged when the rung can't be used or nothing matches.
 */
export function setRung(program, root, to) {
  if (!rungOk(program, to)) return program;
  const m = SP.CATALOG.find(x => x.name === to), p = structuredClone(program); let n = 0;
  for (const d of p.days || []) d.items.forEach((it, i) => {
    if (it.kind !== "lift" || ladderRoot(it) !== root || it.name === to) return;
    if (d.items.some(x => x !== it && x.name === to)) return; // already in that day
    const next = { ...it, name: m.name, muscles: { ...m.muscles }, gear: [...m.gear], heavyLoad: !!(it.heavyLoad && m.heavy), ladderFrom: root };
    if (to === root) delete next.ladderFrom;
    d.items[i] = next; n++;
  });
  if (!n) return program;
  p.audit = PG.auditProgram(p);
  return p;
}
/** Applies an approved swap (sets and reps kept; the rest follows the new exercise). Throws if the swap is not allowed. */
export function applySwap(program, dayIndex, itemIndex, name) {
  if (!swapOptions(program, dayIndex, itemIndex).includes(name)) throw Error(`${name} isn't an approved swap for this exercise.`);
  const p = structuredClone(program), it = p.days[dayIndex].items[itemIndex], m = SP.CATALOG.find(x => x.name === name);
  p.days[dayIndex].items[itemIndex] = { ...it, name: m.name, muscles: { ...m.muscles }, gear: [...m.gear], heavyLoad: it.heavyLoad && m.heavy, swappedFrom: it.swappedFrom || it.name };
  p.audit = PG.auditProgram(p);
  return p;
}
