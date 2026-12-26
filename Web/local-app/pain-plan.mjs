// pain-plan.mjs — the app's own answer to pain: what it already did, what to do now, how to come back, when to stop.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
//
// Pure logic, no screens (views-pain.mjs draws the sheet). Nothing is emailed or sent to a person: the plan is written here
// and the program already routes around the pain on its own (pain-rules.mjs, program-model.mjs painAvoidKeys).
// General guidance only. Not medical advice, not a diagnosis.
import * as PR from "./pain-rules.mjs";

const DAY = 86400;
export const AREAS = PR.PAIN_AREAS;
/** The name a player sees for an area: two of them need more than one word to be told apart. */
export const areaLabel = a => (a === "Chest" ? "Chest (pressure or tightness)" : a === "Ribs" ? "Ribs or chest wall" : a);
/** The kinds of pain a player can pick: [value, name, how it feels]. */
export const KINDS = Object.freeze([
  ["muscle", "Muscle", "an ache, pull or cramp in the muscle"],
  ["joint", "Joint", "in or around a joint"],
  ["bone", "Bone", "sharp and on the bone, or sore to press"],
  ["nerve", "Nerve", "tingling, numb, burning or shooting"],
]);
export const kindLabel = k => KINDS.find(x => x[0] === k)?.[1] || "";
/** One paragraph per kind for the pain plan. General guidance, no diagnosis. */
export const KIND_NOTES = Object.freeze({
  muscle: "You logged this as muscle pain. A pull or an ache in the muscle usually eases with lighter work and gentle movement over a few days. Sharp pain when you tense it, a dent or bruising needs checking.",
  joint: "You logged this as joint pain. Keep the joint moving inside the range that does not hurt and take load off it. Swelling, locking or giving way needs checking.",
  bone: "You logged this as bone pain. A sharp, pinpoint pain on a bone, or a spot that is sore to press, should not be trained through. If it lasts more than a few days, hurts at rest or at night, or followed a fall or a blow, get it checked before you load it again.",
  nerve: "You logged this as nerve pain. Stop the movement that sets off tingling, numbness, burning or shooting pain. If it does not clear quickly, or you notice weakness, get it checked.",
});

/** Per area: what to skip, what is usually still fine, and gentle care. Plain words, no diagnosis. */
export const AREA_TIPS = Object.freeze({
  Shoulder: { avoid: "Skip overhead pressing, dips and wide-grip pressing while it is sore.", train: "Keep training legs and core. Rows with a neutral grip and light band pull-aparts are usually comfortable.", care: "Easy arm circles and wall slides inside the pain-free range. Never stretch into pain." },
  Knee: { avoid: "Skip deep squats, lunges and jumping.", train: "Hip hinges, upper body and easy cycling are usually fine when they do not hurt.", care: "Short walks and gentle bending inside the pain-free range. Stop if it swells or catches." },
  "Low back": { avoid: "Skip heavy deadlifts, good mornings and loaded twisting.", train: "Walk every day. Bird dogs and dead bugs, and supported upper-body work (chest-supported rows, seated presses) are usually fine.", care: "Keep moving. Long sitting and lying around tend to make a sore back worse." },
  Wrist: { avoid: "Skip push-ups on flat hands, front-rack holds and heavy barbell curls.", train: "Use neutral-grip dumbbells, fists or straps. Legs and core carry on as usual.", care: "Gentle open-and-close and wrist circles inside the pain-free range." },
  Hip: { avoid: "Skip deep squats, wide-stance work and heavy lunges.", train: "Upper body, easy cycling and short walks are usually fine when they do not hurt.", care: "Gentle hip movement such as glute bridges inside the pain-free range." },
  Neck: { avoid: "Skip heavy shrugs, overhead work and anything that makes you crane your neck.", train: "Lower body and supported upper-body work, keeping your head neutral.", care: "Slow chin tucks and gentle shoulder rolls. Never hold a stretch into pain." },
  Elbow: { avoid: "Skip heavy curls, skull-crushers, dips and hard gripping.", train: "Lighter, higher-rep work with a comfortable grip. Legs and core as usual.", care: "Gentle wrist and forearm movement. Never stretch into pain." },
  Ankle: { avoid: "Skip running, jumping, calf raises and lunges while it is sore.", train: "Upper body, seated and lying leg work, and easy cycling are usually fine when they do not hurt.", care: "Gentle ankle circles and short walks inside the pain-free range." },
  Head: { avoid: "Skip heavy lifting that makes you hold your breath, upside-down positions (handstands, pike push-ups) and jarring jumps while a headache is active or building.", train: "Easy walking, light cycling and steady cardio you could talk through; lighter weights with smooth breathing (breathe out on the effort); mobility and stretching.", care: "Drink water, eat regularly, keep the room cool and the lights low if they bother you, and stop if the pain climbs. Never push through an aura or a headache that is building." },
  Abdomen: { avoid: "Skip squats, deadlifts, overhead pressing, bent-over rows, pull-ups, lunges, carries and direct core work — anything that braces your midsection under load.", train: "Supported machines (chest-supported rows, machine presses, leg curls), light arms and shoulders, and easy walking are usually fine when they do not hurt.", care: "Gentle walking and rest. Get care promptly for severe or sudden pain, or pain with fever, vomiting, or blood in stool or urine." },
  Chest: { avoid: "Stop exercising. Skip everything that raises your heart rate or makes you strain or hold your breath: lifting, running, intervals, metcon.", train: "Easy walking and gentle mobility only, and only once the pain has fully settled.", care: "Rest now. Chest pain during or after exercise needs prompt medical attention: do not push through it." },
  Ribs: { avoid: "Skip heavy pressing, dips, pull-overs, loaded twisting and anything that makes you brace hard against the sore spot.", train: "Leg machines, easy cycling or walking and light arm work are usually fine while breathing stays comfortable.", care: "Breathe normally and fully, and do not strap or bind your ribs. A sore rib or chest-wall muscle usually hurts more when you press on it, twist or take a deep breath." },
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

/** Extra red flags for one area, shown after the general ones. */
export const AREA_RED_FLAGS = Object.freeze({
  Head: [
    "A sudden, severe headache that peaks within a minute (the worst of your life), or any headache after a blow to the head: call emergency services.",
    "A headache with fever and a stiff neck, confusion, trouble speaking, loss of vision, or weakness or numbness on one side of the body.",
    "Headaches that start during exercise for the first time, or a change in your usual migraine pattern: tell your doctor before you train hard again.",
  ],
  Ribs: [
    "Rib pain after a fall or a blow, pain that stops you taking a full breath, or shortness of breath: get checked promptly.",
    "Pressure, tightness or heaviness inside the chest, or pain spreading to your arm, neck or jaw, is not rib pain: stop and call emergency services.",
  ],
  Chest: [
    "Chest pain, pressure, tightness or heaviness during or after exercise: stop and get checked promptly. Call emergency services for severe pain, pain spreading to the arm, neck or jaw, trouble breathing, cold sweats or nausea.",
  ],
});
/** Coming back, for the areas where the general steps do not fit. */
export const AREA_RETURN = Object.freeze({
  Head: [
    "Train when your head is clear at rest. If an aura or a headache is building, take an easy walk or skip the day.",
    "Start with light weights and smooth breathing, never holding your breath.",
    "Add weight and intensity slowly, a little each session. If a headache starts, stop and log it here.",
    "Your program leaves heavy straining lifts, upside-down moves and jolting jumps out until your log has been quiet for your full hold (4 weeks for a beginner, less at higher goal levels).",
  ],
  Abdomen: [
    "Train only when your abdomen is quiet at rest and in daily life.",
    "Come back through supported machines first — chest-supported rows, machine presses, leg curls — before free-standing compounds.",
    "Brace lightly on the first sessions back: slower reps, weight you could lift for several more.",
    "If pain climbs above 3 out of 10, or it is sore the next day, drop back one step and log it here.",
  ],
  Chest: [
    "Do not train through chest pain. Come back only once cleared and pain-free at rest.",
    "First sessions back: easy walking only, then light isolation if walking stays pain-free.",
    "If chest pain returns at any point, stop and get checked again.",
  ],
});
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
export function clearsOn(events, now, { key = null, area = null, holdDays = PR.DEFAULT_HOLD_DAYS } = {}) {
  const mine = (events || []).filter(e => (!key || e.key === key));
  const watch = PR.watchDaysFor(holdDays);
  const status = at => {
    if (key) return PR.restrictionFor(mine, at, { holdDays }).level;
    const stop = area && PR.stopAreas(mine, at, { holdDays }).includes(area);
    return stop ? "stop" : mine.some(e => e.area === area && at - e.at <= watch * DAY && e.at <= at + 300) ? "watch" : "clear";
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
export function painPlan({ exercise = null, area = null, events = [], checkins = [], injuries = [], holdDays = PR.DEFAULT_HOLD_DAYS, now = Math.floor(Date.now() / 1000) } = {}) {
  // `checkins`: pain named in check-ins (pain-hold.mjs checkinEvents). They act through their area only, never on one lift.
  // `holdDays`: how long a stop lasts for this player's goal level (pain-hold.mjs holdDaysFor).
  const key = exercise ? PR.painKey(exercise) : null;
  const mine = (events || []).filter(e => !key || e.key === key);
  const r = key ? PR.restrictionFor(mine, now, { holdDays }) : null;
  const areaEvents = [...(events || []), ...(checkins || [])];
  const pickedArea = AREAS.includes(area) ? area : areaOf(events, key);
  const stopAreaNow = !!pickedArea && PR.stopAreas(areaEvents, now, { holdDays }).includes(pickedArea);
  const recentInArea = !!pickedArea && areaEvents.some(e => e.area === pickedArea && now - e.at <= PR.watchDaysFor(holdDays) * DAY && e.at <= now + 300);
  const level = key ? (r.level === "stop" || stopAreaNow ? "stop" : r.level) : (stopAreaNow ? "stop" : recentInArea ? "watch" : "clear");
  const severe = !!(r?.review) || (stopAreaNow && areaEvents.some(e => e.area === pickedArea && e.severity >= 7 && now - e.at <= holdDays * DAY));
  const lower = pickedArea === "Head" ? "head pain" : pickedArea ? pickedArea.toLowerCase() : "that spot";
  const appDid = [];
  if (level === "stop") {
    if (exercise) appDid.push(`${exercise} is out of your program and out of the swap suggestions, so you will not be asked to do it.`);
    if (stopAreaNow) appDid.push(pickedArea === "Head" ? "Heavy straining lifts, upside-down moves and jarring jumps are routed around until the pain log settles." : `Every lift that loads your ${lower} is routed around too, until the pain log settles.`);
    if (severe) appDid.push(`Because the pain was severe or kept coming back, the restriction runs for your full hold of ${holdDays} days from your latest entry, unless your check-ins say it feels fine sooner. Testing it early only resets the clock.`);
    appDid.push("Your check-ins count: pain you name after a workout keeps the restriction on, and check-ins with no pain there can bring the moves back early. Changes that bring moves back wait for the start of your next microcycle.");
  } else if (level === "watch") {
    appDid.push(pickedArea === "Head" ? "Head pain is not blamed on the lift you were doing, so no single exercise changes. If it is serious or keeps coming back, heavy straining lifts, upside-down moves and jarring jumps are left out for your full hold." : exercise ? `Next time ${exercise} gets one set fewer and the weight is held where it is.` : `Lifts that load your ${lower} get one set fewer and the weight is held.`);
  } else {
    if (pickedArea && (injuries || []).includes(pickedArea)) appDid.push(`You marked your ${lower} as an injury, so your program steers around it wherever it can.`);
    appDid.push("Nothing from your pain log is restricted right now. If something hurts during a workout, log it from that exercise's menu (the three dots) and the program adjusts on its own.");
  }
  const tips = AREA_TIPS[pickedArea] || AREA_TIPS.Other;
  // The kind named on the latest entry for this lift (or this area) picks one more paragraph.
  const kind = [...mine].filter(e => e.kind && (!pickedArea || !e.area || e.area === pickedArea)).sort((a, b) => b.at - a.at)[0]?.kind || null;
  const when = level === "clear" ? null : clearsOn(key ? events : areaEvents, now, key ? { key, holdDays } : { area: pickedArea, holdDays });
  return {
    level, severe, area: pickedArea, exercise, clearsOn: when, kind, kindNote: KIND_NOTES[kind] || "",
    headline: level === "stop" ? (exercise ? `${exercise}: stopped for now` : `${pickedArea}: protected for now`)
      : level === "watch" ? (exercise ? `${exercise}: take it easy` : `${pickedArea}: take it easy`) : (exercise ? `${exercise}: no restriction` : "No pain restriction"),
    appDid, avoid: tips.avoid, train: tips.train, care: tips.care,
    comeBack: [...(AREA_RETURN[pickedArea] || RETURN_STEPS)], redFlags: [...RED_FLAGS, ...(AREA_RED_FLAGS[pickedArea] || [])],
  };
}
