// coach-notes.mjs — one plain line on why a workout day looks the way it does, and short notes on the exercises that changed.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org
//
// Daniel, 2026-12-17, after asking why microcycle 2 had no chest work and two shoulder sessions (his elbow and neck pain was holding
// every press out): the app should say so itself. 7.59.0: every day card on Workouts carries a coach line, and the exercises that stand
// in for held-out lifts say what they replace.
//
// Pure: player data in, words out. Nothing is saved and nothing is sent anywhere. The reasons, strongest first:
//   10 pain or a ticked injury held lifts out of THIS day     ("Presses and rows are held out for your elbow until about Jan 10.")
//    9 deload week (and whether two tired or sick skips moved it up)
//    8 week 1 again after two tired or sick skips
//    7 the next workout starts lighter or heavier: today's check-in, a skip, a break of 8+ days, what was asked for last time
//    6 weekly sets cut after a "too hard" skip               5 shorter sessions after a skip for time
//    3 the player's own swaps on this day                     2 where the day sits in the mesocycle (always there on lifting days)
//    1 why a cardio day's activity was picked, the equipment
// The strongest reason is the day's line; the rest are listed under it. Not medical advice.
import * as PG from "./program-generator.mjs";
import * as PM from "./program-model.mjs";
import * as PR from "./pain-rules.mjs";
import * as PH from "./pain-hold.mjs";
import * as PP from "./pain-plan.mjs";
import * as SR from "./skip-reasons.mjs";
import * as CK from "./checkins.mjs";
import * as AW from "./away.mjs";
import * as GL from "./goals.mjs";
import * as SP from "./smart-planner.mjs";

const DAY = 864e5;
const MAX_MORE = 6;

/** What a movement pattern is called in a coach line ("Presses and rows are held out..."). */
export const PATTERN_WORDS = Object.freeze({
  hPush: "presses", vPush: "overhead presses", hPull: "rows", vPull: "pulldowns", squat: "squats", hinge: "hinges",
  lunge: "lunges", core: "core moves", carry: "carries", calf: "calf raises", biceps: "curls", triceps: "triceps moves",
  lateral: "lateral raises", rearDelt: "rear-delt moves", chestIso: "chest flyes", glute: "hip thrusts", hamIso: "leg curls", quadIso: "leg extensions",
});
const patternOf = name => SP.CATALOG.find(m => m.name === name)?.pattern || null;
const listWords = xs => (xs.length <= 1 ? xs[0] || "" : xs.length === 2 ? `${xs[0]} and ${xs[1]}` : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : s);
const lower = s => (s ? s[0].toLowerCase() + s.slice(1) : s);
const pct = f => Math.round(Math.abs(1 - f) * 100);
export const shortDate = (ms, locale = "en-US") => new Date(ms).toLocaleDateString(locale, { month: "short", day: "numeric" });

// ---------- What pain and ticked injuries took out of each day ----------
const lifts = day => (day?.items || []).filter(i => i.kind === "lift").map(i => i.name);
const memo = new WeakMap();
/** The same program built as if nothing hurt (no pain holds, no ticked injuries, same learned swaps), once per saved program. */
function unheldProgram(t) {
  const p = t.customProgram;
  const key = JSON.stringify([p.avoid || [], p.answers?.injuries || [], (t.prefs?.learnedSwaps || []).map(s => `${s.from}>${s.to}`)]);
  const hit = memo.get(p);
  if (hit && hit.key === key) return hit.program;
  let program = null;
  try {
    const built = PG.generateProgram({ ...p.answers, injuries: [] }, { calibration: p.calibration, zone2: p.zone2, avoid: [] });
    program = PM.applyLearned(built, t.prefs);
  } catch { program = null; }
  memo.set(p, { key, program });
  return program;
}

/**
 * Why lifts are held out right now: { areas: { area: { kind: "pain"|"injury", untilMs|null } }, keys: { painKey: untilMs|null }, holdDays }.
 * Pain counts as held when it is a stop now or was at the start of this microcycle (moves only come back when a cycle starts, pain-hold.mjs).
 */
export function holdCauses(t, now = Date.now()) {
  const h = PH.holdInputs(t, now), nowSec = Math.floor(now / 1000), events = [...h.pain, ...h.checkins], opts = { holdDays: h.holdDays };
  const areas = {}, keys = {};
  for (const area of new Set([...PR.stopAreas(events, nowSec, opts), ...PR.stopAreas(events, h.boundary, opts)])) {
    const clears = PP.clearsOn(events, nowSec, { area, holdDays: h.holdDays });
    areas[area] = { kind: "pain", untilMs: clears ? clears * 1000 : null };
  }
  for (const area of t.programming?.injuries || t.customProgram?.answers?.injuries || []) if (!areas[area]) areas[area] = { kind: "injury", untilMs: null };
  const stops = { ...PR.restrictionsByKey(h.pain, h.boundary, opts), ...PR.restrictionsByKey(h.pain, nowSec, opts) };
  for (const r of Object.values(stops)) if (r.level === "stop") {
    const clears = PP.clearsOn(h.pain, nowSec, { key: r.key, holdDays: h.holdDays });
    keys[r.key] = clears ? clears * 1000 : null;
  }
  return { areas, keys, holdDays: h.holdDays };
}

/** The cause that kept `name` out: { area, kind, untilMs } for an area, { kind: "lift", untilMs } for pain logged on that lift, or null. */
function causeFor(name, causes) {
  const flagged = PG.injuryFlags(name);
  const area = flagged.find(a => causes.areas[a]?.kind === "pain") || flagged.find(a => causes.areas[a]);
  if (area) return { area, ...causes.areas[area] };
  const key = PR.painKey(name);
  if (key in causes.keys) return { kind: "lift", untilMs: causes.keys[key] };
  return null;
}

/**
 * Lifts pain or a ticked injury kept out of one program day: { removed: [{ name, pattern, cause }], standIns: { name: removedName } }.
 * Only lifts that load a held area (or carry their own pain stop) are blamed: anything else that moved is ordinary programming.
 */
export function heldOnDay(t, dayIndex, causes = holdCauses(t)) {
  const p = t.customProgram, empty = { removed: [], standIns: {} };
  if (!p || p.source !== "generated" || !p.days?.[dayIndex]) return empty;
  if (!Object.keys(causes.areas).length && !Object.keys(causes.keys).length) return empty;
  const free = unheldProgram(t);
  if (!free || free.days.length !== p.days.length) return empty;
  const now = new Set(lifts(p.days[dayIndex])), was = lifts(free.days[dayIndex]);
  const removed = was.filter(n => !now.has(n)).map(name => ({ name, pattern: patternOf(name), cause: causeFor(name, causes) })).filter(r => r.cause);
  const added = [...now].filter(n => !was.includes(n)), standIns = {};
  for (const r of removed) {
    const i = added.findIndex(a => r.pattern && patternOf(a) === r.pattern);
    if (i >= 0) standIns[added.splice(i, 1)[0]] = r.name;
  }
  return { removed, standIns };
}

const causeWords = (c, locale) => c.kind === "injury" ? `while your ${c.area.toLowerCase()} is marked injured`
  : c.kind === "lift" ? (c.untilMs ? `after the pain you logged on them, until about ${shortDate(c.untilMs, locale)}` : "after the pain you logged on them, until your next microcycle")
  : c.untilMs ? `for your ${c.area.toLowerCase()} until about ${shortDate(c.untilMs, locale)}` : `for your ${c.area.toLowerCase()} until your next microcycle starts`;
const settleWords = c => c.kind === "injury" ? `while your ${c.area.toLowerCase()} is marked injured`
  : c.kind === "lift" ? "while the pain you logged on it settles" : `while your ${c.area.toLowerCase()} settles`;

/** The pain lines for one day: groups the held-out lifts by cause and names them by pattern ("Presses and rows"). */
function heldLines(held, locale) {
  const groups = new Map();
  for (const r of held.removed) {
    const id = `${r.cause.kind}:${r.cause.area || ""}`;
    if (!groups.has(id)) groups.set(id, { cause: r.cause, names: [] });
    groups.get(id).names.push(r);
  }
  return [...groups.values()].map(({ cause, names }) => {
    const words = [...new Set(names.map(r => PATTERN_WORDS[r.pattern] || r.name))];
    const what = words.length > 3 ? `${words.slice(0, 3).join(", ")} and more` : listWords(words);
    const plural = words.length > 1 || !!PATTERN_WORDS[names[0].pattern];
    return {
      line: `${cap(what)} ${plural ? "are" : "is"} held out ${causeWords(cause, locale)}.`,
      more: [`Held out today: ${listWords(names.map(r => r.name))}.`,
        cause.kind === "injury" ? "They come back when you untick the injury, or once your check-ins stay clean for a full hold."
          : "They come back at the start of the first microcycle after that, sooner if your check-ins say it feels fine."],
    };
  });
}

// ---------- The day's coach note ----------
/**
 * The coach note for one schedule entry `w`.
 * opts: { at: the day's date (ms, for the mesocycle week), next: true when this is the workout that starts next, plan: its planned
 *         exercises (views-train.mjs plansFor), restrictions: pain restrictions by key (local-game.mjs painRestrictions), now, locale }
 * Returns { line, more: [], exercises: { name: note } } or null when there is nothing to explain (no generated program).
 */
export function dayCoach(t, w, { at = Date.now(), next = false, plan = [], restrictions = {}, now = Date.now(), locale = "en-US" } = {}) {
  const p = t?.customProgram;
  if (!w || !p || p.source !== "generated" || w.dayIndex == null || !p.days?.[w.dayIndex]) return null;
  const day = p.days[w.dayIndex], liftDay = lifts(day).length > 0, reasons = [], exercises = {};
  const add = (rank, text) => { if (text) reasons.push({ rank, text, i: reasons.length }); };

  // 10: pain and ticked injuries
  const causes = holdCauses(t, now), held = heldOnDay(t, w.dayIndex, causes);
  const extra = [];
  for (const g of heldLines(held, locale)) { add(10, g.line); extra.push(...g.more); }
  for (const [name, from] of Object.entries(held.standIns)) {
    const c = held.removed.find(r => r.name === from)?.cause;
    exercises[name] = `Stands in for ${from} ${settleWords(c)}.`;
  }

  // 9 and 8: the mesocycle, and what skips did to it
  const pos = PM.mesoPosition(t, at), skips = Array.isArray(t.workoutSkips) ? t.workoutSkips : [];
  const recentSkip = (type, days) => skips.filter(s => (s.effects || []).some(e => e.type === type) && now - s.at <= days * DAY && now - s.at >= -DAY).at(-1);
  if (pos && liftDay) {
    const wk = p.meso.weeks[pos.week - 1] || {};
    if (pos.deload) {
      const moved = recentSkip("deload", 14);
      add(9, `Deload week: about half the sets at ${pos.rir} reps in reserve, so fatigue clears before your next block.${moved ? ` It came early because you skipped twice in two weeks for tiredness or illness.` : ""}`);
    } else if (wk.peak) add(9, `Peak week: half the sets at ${pos.rir} reps in reserve, so you arrive fresh for your test day.`);
    else if (pos.week === 1 && recentSkip("repeatWeek", 10)) add(8, "Back to week 1: you skipped twice in two weeks for tiredness or illness, so loads don't go up until you've recovered.");
  }

  // 7: the workout that starts next
  if (next && liftDay) {
    const today = CK.dayCheckin(t, { now })?.pre, adv = today ? CK.adviceFor(today) : null;
    if (adv && adv.factor < 1) add(7, `Today's check-in put your readiness at ${adv.score}/100, so loads are ${pct(adv.factor)}% lighter with one more rep in reserve.`);
    const st = t.skipTrim;
    if (st && st.left > 0 && now <= st.until) {
      const last = skips.at(-1), why = last ? SR.reasonById(last.reason)?.label : null;
      add(7, `Loads start ${pct(st.factor)}% lighter with one more rep in reserve${why ? ` after you skipped your last workout (${lower(why)})` : " after your last skip"}.`);
    }
    const away = AW.layoffTrim(AW.daysAway(t.sessions, now));
    if (away) add(7, `First workout back after ${away.days} days, so loads start ${pct(away.factor)}% lighter. Add the weight back over the next sessions.`);
    const fb = CK.nextAdvice(t.sessions, { now, used: t.feedbackUsed });
    if (fb) add(7, fb.factor < 1 ? `You asked for an easier one last time, so loads start ${pct(fb.factor)}% lighter with one more rep in reserve.` : `You asked for a harder one last time, so loads start ${pct(fb.factor)}% heavier and sets can finish one rep closer to failure.`);
  }

  // 6 and 5: what skips changed for the next weeks
  if (liftDay && (p.skipVolume ?? 1) < 1) {
    const last = skips.filter(s => s.reason === "hard").at(-1);
    add(6, `Weekly sets are at ${Math.round(p.skipVolume * 100)}% of the plan${last ? ` until about ${shortDate(last.at + SR.RULES.volumeWindowDays * DAY, locale)}` : ""}, since you said workouts were too hard. They build back up after that.`);
  }
  const cut = recentSkip("dailyMinutes", 21);
  if (cut && t.programming?.dailyMinutes) add(5, `Sessions fit about ${t.programming.dailyMinutes} minutes a day since you skipped for time on ${shortDate(cut.at, locale)}.`);

  // 3: the player's own swaps
  const swaps = (t.prefs?.learnedSwaps || []).filter(s => lifts(day).includes(s.to));
  for (const s of swaps) exercises[s.to] ||= `Your swap for ${s.from}.`;
  if (swaps.length) add(3, swaps.length === 1 ? `${swaps[0].to} is in because you swapped it for ${swaps[0].from}.` : `Your swaps are in: ${listWords(swaps.map(s => `${s.to} for ${s.from}`))}.`);

  // 2: where the day sits in the mesocycle (lifting days)
  if (pos && liftDay && !pos.deload && !p.meso.weeks[pos.week - 1]?.peak) {
    const ph = pos.phase, focus = ph?.focus ? lower(ph.focus.replace(/\.$/, "")) : "";
    add(2, `Week ${pos.week} of ${pos.total}${ph?.name ? `, ${ph.name}` : ""}: ${focus ? `${focus}, ` : ""}${pos.rir} reps in reserve.`);
    if (pos.week === pos.loadingWeeks) extra.push("This is the hardest week before your deload.");
    const goal = p.answers?.pursuitGoal ? GL.goalById(p.answers.pursuitGoal.id)?.name : null;
    if (goal) extra.push(`The whole block is built for your goal, ${goal}.`);
  }

  // 1: cardio and mobility days say why their activity was picked; the equipment
  if (!liftDay) {
    const it = plan.find(x => x.reason && x.kind !== "warmup") || day.items.find(i => i.why && i.kind !== "warmup");
    const why = it?.reason || it?.why;
    if (why) add(1, `Today is ${it.name}: ${lower(why)}`);
  }
  const gear = p.answers?.equipment;
  if (liftDay && gear && gear !== "Full Gym") add(1, `Every lift is picked for ${({ "Home Gym": "your home gym", Minimal: "dumbbells, kettlebells and bands", Bodyweight: "bodyweight only" })[gear] || "your equipment"}.`);

  // exercise notes: lifts with recent (watch-level) pain keep their load and lose a set
  for (const x of plan) {
    const name = x.baseName || x.name, r = restrictions?.[PR.painKey(name)];
    if (r?.level === "watch" && !exercises[name]) exercises[name] = "One set fewer and the load held, since you logged pain on it recently.";
  }

  if (!reasons.length) return Object.keys(exercises).length ? { line: null, rank: 0, more: [], exercises } : null;
  reasons.sort((a, b) => b.rank - a.rank || a.i - b.i);
  const more = [...new Set([...reasons.slice(1).map(r => r.text), ...extra])].slice(0, MAX_MORE);
  return { line: reasons[0].text, rank: reasons[0].rank, more, exercises };
}

/** One note for a day of several sessions: the strongest line leads, the other sessions' lines join the list under it. */
export function mergeCoach(coaches) {
  const list = coaches.filter(Boolean);
  if (!list.length) return null;
  const lead = [...list].filter(c => c.line).sort((a, b) => b.rank - a.rank)[0];
  const more = [...new Set(list.flatMap(c => [c === lead ? null : c.line, ...c.more]).filter(x => x && x !== lead?.line))].slice(0, MAX_MORE);
  return { line: lead?.line || null, rank: lead?.rank || 0, more, exercises: Object.assign({}, ...list.map(c => c.exercises)) };
}

/** The note for one planned exercise (plan item from views-train.mjs plansFor), or "". */
export const exerciseNote = (coach, item) => coach?.exercises?.[item?.baseName || item?.name] || coach?.exercises?.[item?.name] || "";
