// cardio-modality.mjs — which cardio activity a session uses, and why. Pure rules, no screens.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Daniel, 2026-12-14: "I don't like being told to pick a random zone 2 modality. I want specific elite programming,
// which is always purposefully chosen."
//
// A program never says "bike, rower or incline walk" any more. Every cardio block names ONE activity and says why, from
// what a good coach would weigh, in this order:
//  1. Walls the player set: injuries rule activities out (a bad knee means no running or stairs, a bad shoulder no rowing or
//     ski erg), and equipment limits what exists (a home gym with no machine means walking, running or an outdoor ride).
//  2. The days around it: the day after (or before) heavy leg work is not the day to pound the pavement, so it goes on the
//     bike, a low-damage activity. The goal's one long session is the exception: it keeps the goal's own activity.
//  3. The goal: a half marathon gets easy running, a century ride the bike, a 2k row the rower, a triathlon takes turns
//     swimming, biking and running, CrossFit and Hyrox take turns on the machines they race on, hiking gets incline walking.
//  4. Everything else (lifters, fat loss, health): the activity that builds an aerobic base and costs the least recovery.
// The same inputs always give the same answer, and one activity is kept week to week (except in the goals that rotate on
// purpose) so the player can see their pace or power at the same heart rate improve.
//
// Roles: "zone2" and "long" (a Zone 2 block), "pulse" (the easy warm-up before lifting), "finisher" (30 s hard / 30 s easy
// after lifting), "intervals" (a VO2max session).

export const MODES = Object.freeze(["run", "walk", "bike", "airbike", "row", "ski", "swim", "elliptical", "stairs"]);

/** Injury areas (program-generator INJURY_AREAS) that rule an activity out. */
export const BLOCKED_BY = Object.freeze({
  run: ["Knee", "Hip", "Ankle", "Chest"], stairs: ["Knee", "Hip", "Ankle", "Chest"], row: ["Low back", "Shoulder", "Chest"], ski: ["Low back", "Shoulder", "Chest"],
  swim: ["Shoulder", "Chest"], airbike: ["Shoulder", "Elbow", "Wrist", "Chest"], bike: ["Chest"], walk: [], elliptical: ["Chest"],
});

// The goals (goals.mjs ids) grouped by what their aerobic base should look like. `list` is the preference order; `rotate`
// means the goal races on several activities, so Zone 2 days take turns through the list.
const FAMILIES = [
  { id: "run", goals: ["run-5k", "run-10k", "run-half", "marathon", "ultra", "middle", "steeple", "trail", "xc"], list: ["run", "bike", "elliptical", "walk"],
    why: "your goal is running, and easy running is the most specific way to build the base for it" },
  { id: "sprint", goals: ["sprints", "run-400", "hurdles"], list: ["bike", "row", "elliptical", "walk"],
    why: "sprinters build their aerobic base on a bike or rower: the same engine, without long runs that wear on hamstrings and tendons" },
  { id: "cycle", goals: ["road-bike", "century", "mtb", "track-bike"], list: ["bike", "elliptical", "walk"], why: "your goal is on a bike, so the base is built on one" },
  { id: "swim", goals: ["swim-pool", "swim-open"], list: ["swim", "bike", "elliptical", "walk"], why: "your goal is swimming, so the base is built in the water" },
  { id: "row", goals: ["row-2k", "row-long"], list: ["row", "bike", "ski", "elliptical"], why: "your goal is rowing, so the base is built on the rower" },
  { id: "tri", goals: ["tri-sprint", "tri-olympic", "tri-70-3", "ironman"], list: ["bike", "run", "swim"], rotate: true,
    why: "a triathlon is three sports, so each easy block takes a turn on one of them" },
  { id: "mixed", goals: ["crossfit", "functional-fitness", "deka"], list: ["row", "bike", "run", "ski"], rotate: true,
    why: "your goal tests several machines, so each easy block takes a turn on a different one" },
  { id: "hyrox", goals: ["hyrox"], list: ["run", "row", "run", "ski"], rotate: true, why: "Hyrox is running between stations, so most easy blocks are runs, with the rower and ski erg in between" },
  { id: "hike", goals: ["hiking", "backpacking", "mountaineering"], list: ["walk", "stairs", "bike"], why: "your goal is carrying yourself and a pack uphill for hours, and incline walking is the most specific way to build that" },
  { id: "roadwork", goals: ["boxing", "muay-thai", "mma"], list: ["run", "bike", "row", "elliptical"], why: "easy road running is the traditional aerobic base for fighters" },
  { id: "tactical", goals: ["military", "firefighter", "police", "selection", "ocr"], list: ["run", "walk"], rotate: true, why: "the job asks for running and for carrying a load on foot, so easy blocks alternate between the two" },
  { id: "lowImpactSport", goals: ["bjj", "wrestling", "judo", "basketball", "soccer", "football", "rugby", "volleyball", "hockey", "baseball", "tennis", "snow", "bouldering", "sport-climbing", "surf", "golf"], list: ["bike", "row", "elliptical", "walk"],
    why: "your sport already pounds your joints, so the aerobic base goes on a low-impact machine" },
  { id: "fatloss", goals: ["fat-loss", "recomp", "restart"], list: ["walk", "bike", "elliptical"], why: "it is easy enough to do often and costs little recovery, which is what fat loss needs" },
  { id: "health", goals: ["healthy-aging", "older-adults", "heart-health", "energy", "general-fitness", "back-health", "general-mobility", "flexibility", "yoga", "gymnastics"], list: ["walk", "bike", "elliptical"],
    why: "it builds a steady aerobic base that is kind to your joints and easy to keep up" },
  { id: "lifting", goals: ["general-strength", "powerlifting", "oly", "strongman", "strongman-static", "strongman-moving", "strongman-stones", "calisthenics", "grip-arms", "build-muscle", "bodybuilding", "glutes", "upper-body", "athletic-look", "gain"], list: ["bike", "walk", "row", "elliptical"],
    why: "it builds your aerobic base without muscle damage or pounding, so your legs stay fresh for lifting" },
];
const FAMILY_OF = new Map(FAMILIES.flatMap(f => f.goals.map(g => [g, f])));
// With no pursuit goal the program's main aim (smart-planner goal names) decides.
const BY_AIM = {
  "Lose Fat": FAMILIES.find(f => f.id === "fatloss"), "Longevity": FAMILIES.find(f => f.id === "health"), "Increase Flexibility": FAMILIES.find(f => f.id === "health"),
  "Improve Conditioning": { id: "conditioning", list: ["bike", "row", "walk", "elliptical"], rotate: true, why: "it builds your base while sharing the work between different muscles" },
};
const DEFAULT_FAMILY = FAMILIES.find(f => f.id === "lifting");
export const familyOf = (goalId, aim) => FAMILY_OF.get(goalId) || BY_AIM[aim] || DEFAULT_FAMILY;

const LEG_POUNDERS = new Set(["run", "stairs"]); // high-impact or high-eccentric: not on or next to heavy leg days
// Warm-up pulse raise before lifting: what warms the day's own muscles without tiring them.
const PULSE = { lower: ["bike", "walk", "elliptical"], upper: ["row", "ski", "bike", "walk"], full: ["row", "bike", "walk", "elliptical"] };
// Finisher after lifting: the activity that works what the lifting did not.
const FINISH = { lower: ["ski", "airbike", "row", "bike"], upper: ["bike", "stairs", "walk", "elliptical"], full: ["airbike", "bike", "row", "ski"] };
// VO2max sessions: hard work needs an activity that is safe to push hard on.
const INTERVAL_DEFAULT = ["bike", "airbike", "row", "ski", "run", "walk"];

const LABEL = { run: "Easy run", walk: "Incline walk", bike: "Bike", airbike: "Air bike", row: "Rower", ski: "Ski erg", swim: "Swim", elliptical: "Elliptical", stairs: "Stair climber" };
const lower = s => s.charAt(0).toLowerCase() + s.slice(1);

/** What the player can actually do, from the Equipment checklist (smart-planner ctx.gear). */
export function available(gear = [], goalId = null, family = null) {
  const g = new Set(gear), cardioKeys = ["treadmill", "bike", "rower", "elliptical", "stairClimber", "skiErg", "airBike"];
  const explicit = cardioKeys.some(k => g.has(k)), gym = !explicit && g.has("machine"); // a gym with machines has a bike, a rower, a treadmill and an elliptical
  const out = new Set(["run", "walk"]); // no equipment needed (road, track, trail or treadmill)
  if (g.has("bike") || gym || family?.id === "cycle") out.add("bike"); // a cyclist rides outdoors
  if (g.has("airBike")) out.add("airbike");
  if (g.has("rower") || gym) out.add("row");
  if (g.has("skiErg")) out.add("ski");
  if (g.has("elliptical") || gym) out.add("elliptical");
  if (g.has("stairClimber")) out.add("stairs");
  if (["swim", "tri"].includes(family?.id) || goalId === "surf") out.add("swim"); // a goal that is swimming means the player has water
  return { modes: out, treadmill: g.has("treadmill") || gym };
}

/**
 * Pick the activity for one cardio block.
 * @param {object} i
 *   role: "zone2" | "long" | "pulse" | "finisher" | "intervals";  gear: string[];  injuries: string[];  goalId: string|null;  aim: string (smart-planner goal);
 *   jointSafe: boolean;  beginner: boolean;  legsBefore / legsAfter / legsSame: heavy leg training the day before, the day after, or earlier that day;
 *   trained: "lower" | "upper" | "full" (what the lifting that day works, for pulse and finisher);  k: how many cardio days came earlier in the week (rotation).
 * @returns {{ id: string, name: string, why: string, tags: string[] }}
 */
export function chooseModality(i = {}) {
  const role = i.role || "zone2", fam = familyOf(i.goalId, i.aim), inj = i.injuries || [];
  const av = available(i.gear, i.goalId, fam);
  const runGoal = ["run", "roadwork", "tactical", "hyrox"].includes(fam.id);
  const blocked = id => (BLOCKED_BY[id] || []).filter(a => inj.includes(a));
  const sparing = (i.jointSafe || i.beginner) && !runGoal; // older, longevity-minded or new players keep off high-impact work unless the goal is running
  const nearLegs = !!(i.legsBefore || i.legsAfter || i.legsSame);
  // The goal's one long session keeps its own activity unless it would land on tired legs (the same day, or right after leg work).
  const longKeepsIt = id => role === "long" && fam.list.includes(id) && !i.legsSame && !i.legsBefore;
  const legsOk = id => !(nearLegs && LEG_POUNDERS.has(id)) || longKeepsIt(id);
  const wallsOk = id => !blocked(id).length && !(sparing && LEG_POUNDERS.has(id));

  // 1. The list this block draws from, in order of preference.
  let order;
  if (role === "pulse") order = PULSE[i.trained] || PULSE.full;
  else if (role === "finisher") order = FINISH[i.trained] || FINISH.full;
  else if (role === "intervals") order = fam.id === "run" ? ["run", "bike", "row", "airbike"] : fam.rotate ? fam.list : INTERVAL_DEFAULT;
  else order = fam.list;
  const turn = !!fam.rotate && ["zone2", "long", "intervals"].includes(role); // goals that race on several activities take turns, one per cardio day
  const k = Number(i.k) || 0;
  const pick = list => (turn ? list[k % list.length] : list[0]);

  // 2. What a coach would pick with no limits at all, then what survives the player's walls and the days around it.
  const wanted = order.filter(id => av.modes.has(id)), ideal = pick(wanted.length ? wanted : ["walk"]);
  const afterWalls = wanted.filter(wallsOk), afterLegs = afterWalls.filter(legsOk);
  let pool = afterLegs.length ? afterLegs : afterWalls;
  if (!pool.length) pool = ["walk"]; // walking needs nothing and hurts nothing
  const id = pick(pool);

  // 3. The reason: what changed the answer, or else why this is the right activity.
  let why;
  if (id !== ideal && blocked(ideal).length) {
    const cut = wanted.filter(x => blocked(x).length && (x === ideal || wanted.indexOf(x) < wanted.indexOf(id)));
    const areas = [...new Set(cut.flatMap(blocked))];
    why = `your ${areas.map(a => a.toLowerCase()).join(" and ")} rules out ${joinWords([...new Set(cut.map(ruledOut))])}, so ${WORK[role] || WORK.zone2} ${doneAs(id, av)}`;
  } else if (id !== ideal && sparing && LEG_POUNDERS.has(ideal)) {
    why = `${doneAs(id, av)} builds the same base with the least wear on your joints`;
  } else if (id !== ideal && nearLegs && LEG_POUNDERS.has(ideal)) {
    const when = i.legsSame ? "comes right after your leg work today" : i.legsBefore ? "follows heavy leg training" : "comes just before heavy leg training";
    why = `it ${when}, so do it ${doneAs(id, av)}: no pounding or muscle damage on tired legs`;
  } else if (role === "pulse") why = pulseWhy(id, i.trained);
  else if (role === "finisher") why = finisherWhy(id, i.trained);
  else if (role === "intervals") why = intervalsWhy(id, turn);
  else why = fam.why;
  why = capital(`${why}.`);
  if (turn && new Set(pool).size > 1 && ["zone2", "long"].includes(role)) why += ` Your easy blocks rotate through ${joinWords([...new Set(pool)].map(x => plain(x, av)))}.`;
  return { id, name: nameOf(id, av, role), why };
}
const WORK = { zone2: "the same easy aerobic work is done", long: "the same long, easy aerobic work is done", pulse: "the warm-up is done", finisher: "the finisher is done", intervals: "the same hard intervals are done" };
/** "running", "rowing", "the stair climber": what an injury rules out. */
const ruledOut = id => ({ run: "running", row: "rowing", swim: "swimming", stairs: "the stair climber", ski: "the ski erg", airbike: "the air bike" }[id] || plain(id));
/** "on the bike", "as an easy run": how the replacement is done. */
const doneAs = (id, av) => ({ run: "as an easy run", walk: `as ${/^[aeiou]/i.test(plain(id, av)) ? "an" : "a"} ${plain(id, av)}`, swim: "as a swim" }[id] || `on the ${plain(id, av)}`);
const plain = (id, av) => lower(nameOf(id, av || { treadmill: true })).replace(/^easy /, "");

const joinWords = a => (a.length <= 1 ? a.join("") : a.length === 2 ? a.join(" and ") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);
const capital = s => s.charAt(0).toUpperCase() + s.slice(1);

/** The name printed in the program: one activity, never a list. */
export function nameOf(id, av = { treadmill: true }, role = "zone2") {
  if (id === "run") return role === "intervals" ? "Hill run" : role === "finisher" ? "Run" : role === "pulse" ? "Jog" : "Easy run";
  if (id === "walk") return role === "pulse" ? (av.treadmill ? "Brisk incline walk" : "Brisk walk") : av.treadmill ? "Incline walk" : "Brisk walk";
  return LABEL[id] || "Brisk walk";
}
const pulseWhy = (id, trained) => ({
  bike: trained === "lower" ? "the bike warms your hips and knees for today's leg work without tiring them" : "the bike raises your pulse with almost no strain",
  row: trained === "upper" ? "the rower warms your back, shoulders and hips together before today's upper-body work" : "the rower warms your whole body before you lift",
  ski: "the ski erg warms your lats, shoulders and core before today's upper-body work",
  walk: "an incline walk raises your pulse and wakes up your glutes and calves with no impact",
  elliptical: "the elliptical raises your pulse with no impact",
}[id] || "it raises your pulse and warms the joints you are about to load");
const finisherWhy = (id, trained) => ({
  ski: "after leg work the ski erg gives your heart a hard finish through your back, arms and core, while your legs recover",
  airbike: "the air bike gives a hard finish where the effort is set by you, with your lifting muscles already done",
  bike: trained === "upper" ? "your arms have done their work, so your legs take the finish on the bike" : "the bike makes an all-out finish safe: no impact on tired legs",
  row: "the rower finishes the day with the whole body in rhythm and no impact",
  stairs: "your upper body has done its work, so your legs take the finish on the stairs",
  walk: "an uphill walk gives a hard but low-impact finish",
  elliptical: "the elliptical gives a hard finish with no impact",
}[id] || "it finishes the day hard without adding strain to what you just lifted");
const intervalsWhy = (id, turn) => (turn ? `it takes its turn in your rotation, so every machine your goal tests gets a hard session`
  : id === "run" ? "hard running is the most specific way to raise your top-end running fitness"
  : id === "bike" ? "the bike is the safest way to go hard: you can push to your limit with no impact"
  : id === "airbike" ? "the air bike makes the effort scale with you, so it is easy to go hard and easy to stop"
  : id === "row" ? "the rower lets you go hard with the whole body and no impact"
  : id === "ski" ? "the ski erg lets you go hard through your back and core with no impact on the legs"
  : "it is the safest activity you have available to push hard on");

/** How to do each activity at an easy, Zone 2 effort: short and specific. */
/** The how-to line for an activity (a walk with no treadmill says to find a hill). */
export const howFor = (id, av = { treadmill: true }) => (id === "walk" && !av.treadmill ? "Walk briskly, on the steepest hill or route you have, at a pace where you can still talk in full sentences. Swing your arms." : HOW[id] || HOW.walk);
export const HOW = Object.freeze({
  run: "Easy pace, short quick steps, breathing through your nose. If your heart rate climbs above the band, walk for a minute until it comes back.",
  walk: "Incline 4 to 8 percent at a pace where you can still talk in full sentences. Swing your arms and don't hold the rails.",
  bike: "Light to moderate resistance and a smooth 85 to 95 pedal turns a minute. Keep the same effort the whole time.",
  airbike: "Easy and steady, arms light on the handles. Keep the effort the same the whole time; it gets harder by itself if you speed up.",
  row: "About 18 to 22 strokes a minute: legs drive first, then lean back, then arms. Keep your grip loose.",
  ski: "A steady 20 to 26 pulls a minute: hinge at the hips, let your lats do the pulling and keep the pull smooth.",
  swim: "Long, relaxed strokes, breathing every three strokes. Rest 10 seconds at the wall if your breathing gets short.",
  elliptical: "Stand tall with light hands on the handles and a smooth, steady rhythm. Reverse direction halfway to change the load.",
  stairs: "Use full steps and keep your weight over your feet. Don't lean on the rails. Slow down before you stop.",
});

// ---------- The week around a cardio block ----------
const LEG_TEMPLATES = new Set(["lower", "legs", "fullBody"]);
/** Does this planned session (smart-planner spec) load the legs: a lower, legs or full-body lifting day? */
export const trainsLegs = spec => !!spec && (spec.kind === "strength" || spec.kind === "mixed") && (LEG_TEMPLATES.has(spec.template) || (spec.groups || []).some(g => LEG_TEMPLATES.has(g)));
const trainedBy = spec => (["lower", "legs"].includes(spec?.template) || (spec?.groups || []).length && spec.groups.every(g => ["lower", "legs"].includes(g)) ? "lower"
  : ["upper", "push", "pull"].includes(spec?.template) || (spec?.groups || []).length && spec.groups.every(g => ["upper", "push", "pull"].includes(g)) ? "upper" : "full");
const CARDIO_DAYS = new Set(["zone2", "intervals", "gentleIntervals", "mixed"]);
/**
 * For each planned day of the week: whether heavy leg training is the day before or after it (calendar days next to each
 * other, not just neighbours in the list), whether its own lifting loads the legs, what that lifting trains, and how many
 * cardio days came earlier in the week (for goals that rotate activities).
 * @param {object[]} specs the week's planned sessions;  @param {{day:number}[]} week the slots, with calendar day numbers
 */
export function daysAround(specs, week) {
  let k = 0;
  const calendarWeek = week.length > 0 && week.every(w => w && w.day >= 0 && w.day <= 6); // a plain Monday-to-Sunday week wraps round
  return specs.map((spec, i) => {
    const gap = (a, b) => { const d = Math.abs(week[a].day - week[b].day); return calendarWeek && d === 6 ? 1 : d; }; // Sunday and the next Monday sit side by side
    const beside = j => j !== i && week[j] && week[i] && gap(i, j) === 1 && trainsLegs(specs[j]);
    const out = { legsBefore: specs.some((_, j) => beside(j) && week[j].day < week[i].day || beside(j) && calendarWeek && week[i].day === 0 && week[j].day === 6), legsAfter: specs.some((_, j) => beside(j) && week[j].day > week[i].day || beside(j) && calendarWeek && week[i].day === 6 && week[j].day === 0), legsSame: trainsLegs(spec), trained: trainedBy(spec), k };
    if (CARDIO_DAYS.has(spec.kind)) k++;
    return out;
  });
}
