// pain-hold.mjs — how long pain keeps moves out of the program, and how the check-ins move that.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org
//
// Daniel, 2026-12-17: "we need to take into consideration how the user feels (pain or no pain) from check ins before programming
// micro cycle 3. I don't think we need a it's better button. I would also alter the duration of injury avoidance based on the goal.
// For a CrossFit beginner 28 days is fine. For a CrossFit games athlete goal, it should be minimal as to not affect training quality."
//
// Three rules, all pure (no screens, no saving):
//  1. HOLD LENGTH BY GOAL LEVEL. A pain "stop" (one severe report, or two moderate ones) lasts HOLD_DAYS[level]:
//       beginner 28 · intermediate 21 · advanced 14 · competitor (e.g. CrossFit Games level) 7.
//     Why: a beginner loses little by waiting four weeks and has the least feel for "sore" versus "hurt", so caution costs nothing.
//     The higher the level, the more a long hold costs (detraining a lift the athlete needs for their sport) and the better they
//     can judge pain, so the hold shrinks and the check-ins (rule 2) do more of the deciding. 7 days is the floor: an acute flare
//     needs about a week to settle before loading it again. No goal: the level comes from training years (under 1 beginner,
//     under 3 intermediate, otherwise advanced); "competitor" needs a competitor goal.
//  2. CHECK-INS COUNT. The after-workout question "Any pain?" and the before-workout "Joints sore" both name areas:
//       sharp pain → counts like a severe report (7), mild ache → moderate (4), sore joints before training → mild (3: it restarts the
//       clock for an early release but never stops lifts on its own).
//     A check-in that names no pain in an area ("No pain", "Feeling fresh", "Muscles sore", or other areas only) is a clean check-in
//     for it. An area comes back EARLY when its last report is at least earliestReleaseDays old (half the hold, never under 4 days)
//     and at least MIN_CLEAN_CHECKINS clean check-ins came after it. Pain logged without an area can only wait out its hold.
//  3. CHANGES LAND AT THE START OF A MICROCYCLE. New pain takes moves out at once (safety first). Moves only come back, early or at the
//     end of the hold, when a microcycle starts (rolling: the day the current cycle began; weekly: Monday), so a cycle is never
//     reshuffled halfway. A rolling cycle left open for a long time still counts as at most one cycle length old.
// Not medical advice; nothing here diagnoses anything.
import * as PR from "./pain-rules.mjs";
import { localDay } from "./checkins.mjs";
import { rollingState, cycleDays } from "./rolling.mjs";

export const HOLD_DAYS = Object.freeze({ beginner: 28, intermediate: 21, advanced: 14, competitor: 7 });
export const MIN_CLEAN_CHECKINS = 2;
/** The soonest an area can come back from check-ins: half the hold, never under 4 days. 28 → 14, 21 → 11, 14 → 7, 7 → 4. */
export const earliestReleaseDays = holdDays => Math.max(4, Math.round(holdDays / 2));
const DAY = 86400; // seconds
const LEVEL_YEARS = [[1, "beginner"], [3, "intermediate"]];

/** The level the hold follows: the goal level the program is built at, else training years. */
export function holdLevel(answers) {
  const g = answers?.pursuitGoal, lvl = g?.programLevel || g?.level;
  if (HOLD_DAYS[lvl]) return lvl;
  const years = Number(answers?.trainingYears) || 0;
  return (LEVEL_YEARS.find(([y]) => years < y) || [0, "advanced"])[1];
}
export const holdDaysFor = answers => HOLD_DAYS[holdLevel(answers)];

const PAIN_SEVERITY = { sharp: 7, mild: 4 };
/**
 * Every check-in as a reading: { at (s), hurt: { area: severity }, clean } where `clean` says the areas not in `hurt` were fine.
 * The before-workout answers are asked once a day and copied onto that day's other sessions (checkins.mjs dayCheckin), so only the
 * day's first copy counts.
 */
export function checkinReadings(sessions, nowSec = Math.floor(Date.now() / 1000)) {
  const out = [], preDays = new Set();
  const list = (Array.isArray(sessions) ? sessions : []).filter(s => s?.checkin && s.date)
    .map(s => ({ s, at: Math.floor(new Date(s.date).getTime() / 1000) })).filter(x => Number.isFinite(x.at) && x.at <= nowSec + 300)
    .sort((a, b) => a.at - b.at);
  for (const { s, at } of list) {
    const { pre, post } = s.checkin;
    if (pre?.sore && !preDays.has(localDay(at * 1000))) {
      preDays.add(localDay(at * 1000));
      if (pre.sore !== "joints") out.push({ at, hurt: {}, clean: true });
      else if (pre.areas?.length) out.push({ at, hurt: Object.fromEntries(pre.areas.map(a => [a, 3])), clean: true });
    }
    if (post?.pain === "none") out.push({ at: at + 1, hurt: {}, clean: true });
    else if (PAIN_SEVERITY[post?.pain] && post.areas?.length) out.push({ at: at + 1, hurt: Object.fromEntries(post.areas.map(a => [a, PAIN_SEVERITY[post.pain]])), clean: true });
  }
  return out;
}
/** Check-in readings that name pain, as pain events for pain-rules.mjs stopAreas (area only: no lift is blamed). */
export const checkinEvents = readings => readings.flatMap(r => Object.entries(r.hurt).map(([area, severity]) =>
  ({ id: `checkin-${r.at}-${area}`, exercise: "Check-in", key: "", area, severity, timing: "during", note: "", at: r.at, checkin: true })));

/** Start of the current microcycle in seconds (see rule 3), never more than one cycle length ago. */
export function cycleStartSec(t, nowMs = Date.now()) {
  const today = new Date(nowMs); today.setHours(0, 0, 0, 0);
  const r = rollingState(t, nowMs);
  let start;
  if (r) start = Math.max(r.lapStartMs, today.getTime() - cycleDays(t) * DAY * 1000);
  else { const d = new Date(today); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); start = d.getTime(); }
  return Math.floor(Math.min(start, nowMs) / 1000);
}

/** Latest report (pain log or check-in) naming `area` at or before `at`. */
const lastReport = (events, area, at) => events.reduce((m, e) => e.area === area && e.at <= at + 300 ? Math.max(m, e.at) : m, -Infinity);

/**
 * Protection the player cancelled (the injury guide), stored with the answers so it follows the account:
 * { [area | "lift:<pain key>"]: { at (s), checkins (s) } }. Returns a clean copy, or null when there is nothing to keep.
 */
export function cleanCleared(map) {
  const ok = ([id, m]) => (PR.PAIN_AREAS.includes(id) || (id.startsWith("lift:") && id.length <= 90))
    && Number.isSafeInteger(m?.at) && m.at > 0 && Number.isSafeInteger(m.checkins) && m.checkins > 0;
  const list = Object.entries(map || {}).filter(ok).sort((a, b) => b[1].at - a[1].at).slice(0, 60);
  return list.length ? Object.fromEntries(list.map(([id, m]) => [id, { at: m.at, checkins: m.checkins }])) : null;
}
/** True when this report was made before the player cancelled protection for its area or lift. Later reports count again. */
const cancelled = (e, cleared) => [cleared[e.area], cleared[`lift:${e.key}`]].some(m => m && e.at <= (e.checkin ? m.checkins : m.at));

/**
 * Everything the program needs to decide what pain holds out, for player `t` at `nowMs`:
 *   { holdDays, boundary (s), pain (the pain log, minus areas released early), checkins (check-in pain events, same), released[] }
 * An area held at the start of this microcycle is released early when its last report is old enough and enough clean check-ins
 * followed it (rule 2); its reports up to that point stop counting. A report after the release counts as usual.
 */
export function holdInputs(t, nowMs = Date.now()) {
  const nowSec = Math.floor(nowMs / 1000), holdDays = holdDaysFor(t?.programming || {}), boundary = cycleStartSec(t, nowMs);
  const cleared = t?.programming?.painCleared || {};
  const readings = checkinReadings(t?.sessions, nowSec), fromCheckins = checkinEvents(readings).filter(e => !cancelled(e, cleared));
  const pain = (t?.pain || []).filter(e => !cancelled(e, cleared));
  const all = [...pain, ...fromCheckins];
  const released = PR.stopAreas(all, boundary, { holdDays }).filter(area => {
    const last = lastReport(all, area, boundary);
    if (boundary - last < earliestReleaseDays(holdDays) * DAY) return false;
    return readings.filter(r => r.at > last && r.at <= boundary && r.clean && !r.hurt[area]).length >= MIN_CLEAN_CHECKINS;
  });
  const keep = e => !(released.includes(e.area) && e.at <= boundary + 300);
  return { holdDays, boundary, released, pain: pain.filter(keep), checkins: fromCheckins.filter(keep), readings };
}

/**
 * Ticked injuries (Build Your Program) that come off on their own, now that there is no "It's better" button: at the start of a
 * microcycle, once the injury has been ticked for a full hold, every check-in in the last hold that mentions the area was clean,
 * at least MIN_CLEAN_CHECKINS of them, and no pain was logged there in that time. With check-ins turned off a ticked injury
 * stays until it is un-ticked.
 */
export function injuriesToRelease(t, nowMs = Date.now()) {
  if (t?.active || t?.customProgram?.source !== "generated") return [];
  const nowSec = Math.floor(nowMs / 1000), holdDays = holdDaysFor(t.programming || {}), boundary = cycleStartSec(t, nowMs);
  const from = boundary - holdDays * DAY, readings = checkinReadings(t.sessions, nowSec).filter(r => r.at > from && r.at <= boundary);
  return (t.programming?.injuries || []).filter(area => {
    if (t.programming.rehab?.[area]) return false; // its rehab plan decides (rehab.mjs review)
    const since = Math.floor((t.injurySince?.[area] || nowMs) / 1000);
    if (boundary - since < holdDays * DAY) return false;
    if (readings.some(r => r.hurt[area])) return false;
    if ((t.pain || []).some(e => e.area === area && e.at > from && e.at <= nowSec + 300)) return false;
    return readings.filter(r => r.clean).length >= MIN_CLEAN_CHECKINS;
  });
}
