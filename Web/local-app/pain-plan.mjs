// pain-plan.mjs — the app's own answer to pain: what it already did, what to do now, how to come back, when to stop.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
//
// Pure logic, no screens (views-pain.mjs draws the sheet). Nothing is emailed or sent to a person: the plan is written here
// and the program already routes around the pain on its own (pain-rules.mjs, program-model.mjs painAvoidKeys).
// General guidance only. Not medical advice, not a diagnosis.
import * as PR from "./pain-rules.mjs";

const DAY = 86400;
export const AREAS = PR.PAIN_AREAS;

/** Per area: what to skip, what is usually still fine, and gentle care. Plain words, no diagnosis. */
export const AREA_TIPS = Object.freeze({
  Shoulder: { avoid: "Skip overhead pressing, dips and wide-grip pressing while it is sore.", train: "Keep training legs and core. Rows with a neutral grip and light band pull-aparts are usually comfortable.", care: "Easy arm circles and wall slides inside the pain-free range. Never stretch into pain." },
  Knee: { avoid: "Skip deep squats, lunges and jumping.", train: "Hip hinges, upper body and easy cycling are usually fine when they do not hurt.", care: "Short walks and gentle bending inside the pain-free range. Stop if it swells or catches." },
  "Low back": { avoid: "Skip heavy deadlifts, good mornings and loaded twisting.", train: "Walk every day. Bird dogs and dead bugs, and supported upper-body work (chest-supported rows, seated presses) are usually fine.", care: "Keep moving. Long sitting and lying around tend to make a sore back worse." },
  Wrist: { avoid: "Skip push-ups on flat hands, front-rack holds and heavy barbell curls.", train: "Use neutral-grip dumbbells, fists or straps. Legs and core carry on as usual.", care: "Gentle open-and-close and wrist circles inside the pain-free range." },
  Hip: { avoid: "Skip deep squats, wide-stance work and heavy lunges.", train: "Upper body, easy cycling and short walks are usually fine when they do not hurt.", care: "Gentle hip movement such as glute bridges inside the pain-free range." },
  Neck: { avoid: "Skip heavy shrugs, overhead work and anything that makes you crane your neck.", train: "Lower body and supported upper-body work, keeping your head neutral.", care: "Slow chin tucks and gentle shoulder rolls. Never hold a stretch into pain." },
  Elbow: { avoid: "Skip heavy curls, skull-crushers, dips and hard gripping.", train: "Lighter, higher-rep work with a comfortable grip. Legs and core as usual.", care: "Gentle wrist and forearm movement. Never stretch into pain." },
  Other: { avoid: "Skip any movement that brings the pain on.", train: "Train what does not hurt, in a range where it does not hurt.", care: "Short walks and easy movement help most things settle." },
});

/** Stop training and get medical care promptly if any of these happen. Always shown. */
export const RED_FLAGS = Object.freeze([
  "Pain after a fall or a blow, a pop or crack followed by weakness, or you cannot put weight on it.",
  "Numbness, tingling or weakness that does not go away.",
  "Swelling, redness or heat in a joint, or a joint that locks or gives way.",
  "Pain that wakes you at night or does not ease with rest.",
  "Fever, or feeling generally unwell along with the pain.",
  "Chest pain, dizziness or trouble breathing at any time: stop and call emergency services.",
]);

/** How to come back after the program has been routing around it. */
export const RETURN_STEPS = Object.freeze([
  "Wait until the area is quiet at rest and in daily life (stairs, carrying shopping, sleeping).",
  "First session back: about half your usual weight, slow reps, pain no higher than 2 out of 10.",
  "If it is still quiet the next day, add about 10% each session until you are back at your normal weight (roughly 2 to 3 weeks).",
  "If pain climbs above 3 out of 10, or it is sore the next day, drop back one step and log it here.",
]);

/** The area the player named most recently on this exercise (or, with no exercise, anywhere). Null when none was named. */
export function areaOf(events, key) {
  const mine = (events || []).filter(e => e.area && (!key || e.key === key)).sort((a, b) => b.at - a.at);
  return mine[0]?.area || null;
}

/**
 * When the restriction should lift if no new pain is logged: the first day (seconds) on which the status is no longer
 * stop (for a stop) or clear (for a watch). Null if it is not restricted or does not lift within 120 days.
 */
export function clearsOn(events, now, { key = null, area = null } = {}) {
  const mine = (events || []).filter(e => (!key || e.key === key));
  const status = at => {
    if (key) return PR.restrictionFor(mine, at).level;
    const stop = area && PR.stopAreas(mine, at).includes(area);
    return stop ? "stop" : mine.some(e => e.area === area && at - e.at <= 14 * DAY && e.at <= at + 300) ? "watch" : "clear";
  };
  const start = status(now);
  if (start === "clear") return null;
  for (let d = 1; d <= 120; d++) {
    const level = status(now + d * DAY);
    if (start === "stop" ? level !== "stop" : level === "clear") return now + d * DAY;
  }
  return null;
}

/**
 * The plan for one exercise (`exercise` + `events`) or one area (`area`, no exercise).
 * Returns { level, area, headline, appDid[], avoid, train, care, comeBack[], redFlags[], clearsOn } with `level` one of
 * "stop" | "watch" | "clear" (`injuries` are the areas the player marked in their answers) and `severe` true when the pain was severe or kept coming back (the old "review").
 */
export function painPlan({ exercise = null, area = null, events = [], injuries = [], now = Math.floor(Date.now() / 1000) } = {}) {
  const key = exercise ? PR.painKey(exercise) : null;
  const mine = (events || []).filter(e => !key || e.key === key);
  const r = key ? PR.restrictionFor(mine, now) : null;
  const pickedArea = AREAS.includes(area) ? area : areaOf(events, key);
  const stopAreaNow = !!pickedArea && PR.stopAreas(events || [], now).includes(pickedArea);
  const recentInArea = !!pickedArea && (events || []).some(e => e.area === pickedArea && now - e.at <= 14 * DAY && e.at <= now + 300);
  const level = key ? (r.level === "stop" || stopAreaNow ? "stop" : r.level) : (stopAreaNow ? "stop" : recentInArea ? "watch" : "clear");
  const severe = !!(r?.review) || (stopAreaNow && (events || []).some(e => e.area === pickedArea && e.severity >= 7 && now - e.at <= 28 * DAY));
  const lower = pickedArea ? pickedArea.toLowerCase() : "that spot";
  const appDid = [];
  if (level === "stop") {
    if (exercise) appDid.push(`${exercise} is out of your program and out of the swap suggestions, so you will not be asked to do it.`);
    if (stopAreaNow) appDid.push(`Every lift that loads your ${lower} is routed around too, until the pain log settles.`);
    if (severe) appDid.push("Because the pain was severe or kept coming back, the restriction runs for the full four weeks from your latest entry. Testing it early only resets the clock.");
  } else if (level === "watch") {
    appDid.push(exercise ? `Next time ${exercise} gets one set fewer and the weight is held where it is.` : `Lifts that load your ${lower} get one set fewer and the weight is held.`);
  } else {
    if (pickedArea && (injuries || []).includes(pickedArea)) appDid.push(`You marked your ${lower} as an injury, so your program steers around it wherever it can.`);
    appDid.push("Nothing from your pain log is restricted right now. If something hurts during a workout, log it from that exercise's ⋯ menu and the program adjusts on its own.");
  }
  const tips = AREA_TIPS[pickedArea] || AREA_TIPS.Other;
  const when = level === "clear" ? null : clearsOn(events, now, key ? { key } : { area: pickedArea });
  return {
    level, severe, area: pickedArea, exercise, clearsOn: when,
    headline: level === "stop" ? (exercise ? `${exercise}: stopped for now` : `${pickedArea}: protected for now`)
      : level === "watch" ? (exercise ? `${exercise}: take it easy` : `${pickedArea}: take it easy`) : (exercise ? `${exercise}: no restriction` : "No pain restriction"),
    appDid, avoid: tips.avoid, train: tips.train, care: tips.care,
    comeBack: [...RETURN_STEPS], redFlags: [...RED_FLAGS],
  };
}
