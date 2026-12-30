// program-generator.mjs — priority-weighted custom programs and mesocycles on top of the SmartPlanner port.
// Takes the onboarding answers (ranked priorities, age, sex, training age, injuries, equipment, days, session
// length, preferred weekdays) and builds one week of sessions plus a single mesocycle, never letting a muscle go over
// its (age-adjusted) MRV. This is the ONLY program source in the app: there is no library, combiner or from-scratch
// editor (archived 2026-11-29 in _archive/prebuilt-programs-2026-11-29/).
// See Docs/PROGRAMMING_MODEL.md for every rule and constant.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import * as RH from "./rehab.mjs";
import * as PH from "./pain-hold.mjs";
import * as SP from "./smart-planner.mjs";
import * as GY from "./gymnastics.mjs";
import { variantFlags } from "./variants.mjs";
import * as J from "./joints.mjs";
import { LANDMARKS, coachContext, prescribe, state as coachState } from "./smart-coach.mjs";
import { planFor, parseTarget, newId } from "./plan-text.mjs";
import { painKey } from "./pain-rules.mjs";
import { normalizePursuitGoal, mergeGoalLevels, goalById } from "./goals.mjs";
import { planFor as trainingPlan, mixFor, cardioMinutesOf, STYLE_IDS, goalMix } from "./goal-plan.mjs";
import { eventFor, EVENTS, eventOption, eventFlags } from "./strongman.mjs";
import * as CM from "./cardio-modality.mjs";

// ---------- Questions ----------
export const PRIORITIES = [
  { id: "muscle", label: "Build muscle", goal: "Build Muscle", icon: "💪" },
  { id: "strength", label: "Get stronger", goal: "Get Stronger", icon: "🏋️" },
  { id: "longevity", label: "Longevity & healthspan", goal: "Longevity", icon: "🌱" },
  { id: "mobility", label: "Mobility & range of motion", goal: "Increase Flexibility", icon: "🤸" },
  { id: "fatloss", label: "Lose fat", goal: "Lose Weight", icon: "🔥" },
  { id: "conditioning", label: "Conditioning & endurance", goal: "Improve Endurance", icon: "🏃" },
  { id: "sport", label: "Sport performance", goal: "General Fitness", icon: "⚡" },
];
export const PRIORITY_IDS = PRIORITIES.map(p => p.id);
export const INJURY_AREAS = ["Shoulder", "Knee", "Low back", "Wrist", "Hip", "Neck", "Elbow", "Ankle", "Head", "Abdomen", "Chest"];
/** Focus areas (Daniel, 2026-12-19): body parts follow the engine's own muscle groups, plus the two
 *  anaerobic energy systems. Up to three; they boost volume and bend the week's mix toward them. */
export const FOCUS_SYSTEMS = [["phosphagen", "Explosive power (ATP-PC)"], ["glycolytic", "Lactate power (glycolytic)"]];
export const FOCUS_BODY = [...SP.MUSCLE_GROUPS];
export const FOCUS_AREAS = [...FOCUS_BODY.map(g => [g, g]), ...FOCUS_SYSTEMS];
export const FOCUS_IDS = FOCUS_AREAS.map(([id]) => id);
export const FOCUS_LABEL = Object.fromEntries(FOCUS_AREAS);
/** Range-of-motion screen areas (WORLD_CLASS_GAPS Objective 4): restricted areas steer mobility drills. */
export const ROM_AREAS = [["shoulder", "Shoulders"], ["hip", "Hips"], ["ankle", "Ankles"], ["tspine", "Upper back"]];
/**
 * Training styles weighted by the attributes they enhance (0-3). Every style choice the generator makes
 * is scored against the user's ranked priorities: styleScore(style, priorityWeights) picks the winner.
 * Metcon flavors share one style; the specific protocol follows the top conditioning-relevant desire.
 */
export const STYLE_AFFINITIES = {
  heavy: { strength: 3, muscle: 2, longevity: 1, sport: 1 },
  hypertrophy: { muscle: 3, strength: 1, longevity: 1 },
  power: { strength: 2, sport: 2, muscle: 1, conditioning: 1 },
  metcon: { conditioning: 3, fatloss: 3, longevity: 1, sport: 1 },
  zone2: { longevity: 3, conditioning: 2, fatloss: 2 },
  intervals: { conditioning: 3, fatloss: 2, longevity: 1 },
  mobility: { mobility: 3, longevity: 2 },
  skill: { sport: 2, mobility: 2, strength: 1 },
  recovery: { longevity: 2, mobility: 1 },
};
export const styleScore = (style, weights) => Object.entries(STYLE_AFFINITIES[style] || {})
  .reduce((s, [attr, v]) => s + (weights[attr] || 0) * v, 0);
/** Metcon finishers rotate bodyweight staples (exact library names); no gear, no excuses. */
export const METCON_MOVES = ["Pushups", "Bodyweight Squats", "Mountain Climbers", "Bodyweight Walking Lunge", "Superman", "Flutter Kicks"];
/** A goal's metcons draw on what the player has: kettlebells, a bar to hang from. Every name is a library name. */
export function metconMovesFor(gear = []) {
  return [...METCON_MOVES.slice(0, 4), "Sit-Up",
    ...(gear.includes("kettlebell") ? ["Kettlebell Swings", "Goblet Squats"] : []), ...(gear.includes("pullupBar") ? ["Pull-ups"] : [])];
}
const METCON_REPS = { "Sit-Up": 12, "Kettlebell Swings": 15, "Goblet Squats": 10, "Pull-ups": 5, Pushups: 8, "Bodyweight Squats": 12, "Mountain Climbers": 20, "Bodyweight Walking Lunge": 10, Superman: 10, "Flutter Kicks": 20 };
/** Sport templates (WORLD_CLASS_GAPS Objective 7): optional specialization of the athleticism work. */
export const SPORTS = [["court", "Court / field sports"], ["mat", "Mat / grappling sports"]];
export const SEXES = [["male", "Male"], ["female", "Female"], ["unspecified", "Prefer not to say"]];
export const DECAY = 0.6;
/** Equal-rounding defaults and quick presets for percentage-based priority customization. */
export const DEFAULT_CUSTOM_PERCENTS = Object.freeze({ muscle: 25, strength: 25, longevity: 15, mobility: 10, fatloss: 10, conditioning: 10, sport: 5 });
export const PRIORITY_PRESETS = Object.freeze([
  { id: "hypertrophy90", label: "90% Hypertrophy", percents: { muscle: 90, strength: 4, longevity: 2, mobility: 1, fatloss: 1, conditioning: 1, sport: 1 } },
  { id: "strengthPeak", label: "Strength Peak", percents: { muscle: 15, strength: 75, longevity: 3, mobility: 3, fatloss: 1, conditioning: 1, sport: 2 } },
  { id: "longevity", label: "Longevity Balance", percents: { muscle: 25, strength: 20, longevity: 30, mobility: 15, fatloss: 0, conditioning: 10, sport: 0 } },
  { id: "cutCondition", label: "Cut & Condition", percents: { muscle: 30, strength: 10, longevity: 5, mobility: 5, fatloss: 30, conditioning: 20, sport: 0 } },
  { id: "athletic", label: "Athletic Hybrid", percents: { muscle: 20, strength: 25, longevity: 5, mobility: 10, fatloss: 0, conditioning: 20, sport: 20 } },
  { id: "balanced", label: "Even Split", percents: { muscle: 15, strength: 15, longevity: 14, mobility: 14, fatloss: 14, conditioning: 14, sport: 14 } },
]);
/** Focus tiers for the default simple priority picker; maps cleanly onto the same normalized percentage engine. */
export const FOCUS_TIERS = Object.freeze([["primary", "Primary"], ["secondary", "Secondary"], ["maintain", "Maintain"], ["off", "Off"]]);
export const TIER_WEIGHTS = Object.freeze({ primary: 18, secondary: 5, maintain: 1, off: 0 });
/** Convert per-category focus tiers into normalized percentages summing to 100. */
export function percentsFromTiers(tiers = {}) {
  const raw = {};
  let sum = 0;
  for (const id of PRIORITY_IDS) {
    const w = TIER_WEIGHTS[tiers?.[id]] ?? TIER_WEIGHTS.maintain;
    raw[id] = w; sum += w;
  }
  return sum > 0 ? normalizePercents(raw) : { ...DEFAULT_CUSTOM_PERCENTS };
}
/** Infer simple focus tiers from any percentage map (used when switching from Expert sliders back to Focus Tiers). */
export function tiersFromPercents(percents = DEFAULT_CUSTOM_PERCENTS) {
  const p = normalizePercents(percents);
  const max = Math.max(...PRIORITY_IDS.map(id => p[id] || 0));
  return Object.fromEntries(PRIORITY_IDS.map(id => {
    const v = p[id] || 0;
    if (v <= 0.5) return [id, "off"];
    if (v >= 25 || (max >= 18 && Math.abs(v - max) < 0.2)) return [id, "primary"];
    if (v >= 10) return [id, "secondary"];
    return [id, "maintain"];
  }));
}
/** Convert a ranked priority list into default percentages matching the rank-decay weights (rounded to 0.1%, summing to 100). */
export function percentsFromOrder(order = PRIORITY_IDS) {
  const ids = [...new Set([...(Array.isArray(order) ? order : []).filter(id => PRIORITY_IDS.includes(id)), ...PRIORITY_IDS])];
  const raw = ids.map((_, i) => DECAY ** i), total = raw.reduce((a, b) => a + b, 0);
  return normalizePercents(Object.fromEntries(ids.map((id, i) => [id, (raw[i] / total) * 100])));
}
/** Normalize any percentage map to non-negative tenths summing to exactly 100. */
export function normalizePercents(raw, fallbackOrder = PRIORITY_IDS) {
  if (!raw || typeof raw !== "object") return percentsFromOrder(fallbackOrder);
  const vals = PRIORITY_IDS.map(id => {
    const n = Number(raw[id]);
    return Number.isFinite(n) && n > 0 ? n : 0;
  });
  const total = vals.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return percentsFromOrder(fallbackOrder);
  const scaled = vals.map(v => Math.round((v / total) * 1000) / 10);
  const diff = Math.round((100 - scaled.reduce((a, b) => a + b, 0)) * 10) / 10;
  if (Math.abs(diff) > 0) {
    let pick = 0;
    for (let i = 1; i < scaled.length; i++) if (scaled[i] > scaled[pick]) pick = i;
    scaled[pick] = Math.max(0, Math.round((scaled[pick] + diff) * 10) / 10);
  }
  return Object.fromEntries(PRIORITY_IDS.map((id, i) => [id, scaled[i]]));
}
/** Order priority IDs descending by percentage allocation (tie-broken by previous order). */
export function orderFromPercents(percents, tieOrder = PRIORITY_IDS) {
  const p = normalizePercents(percents, tieOrder);
  const idx = id => { const i = tieOrder.indexOf(id); return i < 0 ? 99 : i; };
  return [...PRIORITY_IDS].sort((a, b) => p[b] - p[a] || idx(a) - idx(b));
}
/** Goals the player deleted with the X in Set-my-own-mix, as valid ids. Never all seven: wiping the whole board is refused. */
export function offList(a) {
  const off = [...new Set(Array.isArray(a?.pctOff) ? a.pctOff : [])].filter(id => PRIORITY_IDS.includes(id));
  return off.length >= PRIORITY_IDS.length ? [] : off;
}
/** A percentage map with removed goals forced to 0%, renormalized across whatever is left. */
export function zeroOff(percents, off, fallbackOrder = PRIORITY_IDS) {
  const gone = new Set((Array.isArray(off) ? off : []).filter(id => PRIORITY_IDS.includes(id)));
  if (!gone.size || gone.size >= PRIORITY_IDS.length) return normalizePercents(percents, fallbackOrder);
  return normalizePercents(Object.fromEntries(PRIORITY_IDS.map(id => [id, gone.has(id) ? 0 : Number(percents?.[id]) || 0])), fallbackOrder.filter(id => !gone.has(id)));
}
/** Adjust one priority slider to `newVal` while honoring locked sliders and rebalancing the rest to exactly 100%. */
export function rebalancePercents(current, changedKey, newVal, lockedKeys = []) {
  if (!PRIORITY_IDS.includes(changedKey)) return normalizePercents(current);
  const base = normalizePercents(current);
  const locked = new Set((Array.isArray(lockedKeys) ? lockedKeys : []).filter(id => PRIORITY_IDS.includes(id) && id !== changedKey));
  const lockedSum = [...locked].reduce((s, id) => s + base[id], 0);
  const maxForKey = Math.max(0, Math.round((100 - lockedSum) * 10) / 10);
  const target = Math.min(maxForKey, Math.max(0, Math.round((Number(newVal) || 0) * 10) / 10));
  const unlocked = PRIORITY_IDS.filter(id => id !== changedKey && !locked.has(id));
  if (!unlocked.length) return { ...base, [changedKey]: target };
  const rem = Math.max(0, Math.round((100 - lockedSum - target) * 10) / 10);
  const prevUnlockSum = unlocked.reduce((s, id) => s + base[id], 0);
  const out = { ...base, [changedKey]: target };
  for (const id of unlocked) {
    out[id] = prevUnlockSum > 0
      ? Math.round(((base[id] / prevUnlockSum) * rem) * 10) / 10
      : Math.round((rem / unlocked.length) * 10) / 10;
  }
  const actual = PRIORITY_IDS.reduce((s, id) => s + out[id], 0);
  const drift = Math.round((100 - actual) * 10) / 10;
  if (Math.abs(drift) > 0) {
    const sink = [...unlocked].sort((a, b) => out[b] - out[a])[0];
    out[sink] = Math.max(0, Math.round((out[sink] + drift) * 10) / 10);
  }
  return out;
}
/** Equipment tab checklist. Bodyweight is always available. An empty list means "use the equipment level preset". */
export const GEAR_ITEMS = [
  ["barbell", "Barbell & plates", "🏋️", "Free weights"], ["dumbbell", "Dumbbells", "💪", "Free weights"], ["kettlebell", "Kettlebells", "🔔", "Free weights"],
  ["bench", "Adjustable bench", "🪑", "Free weights"], ["rack", "Squat rack / power cage", "🏗️", "Free weights"], ["landmine", "Landmine", "📐", "Free weights"],
  ["cable", "Cable machine", "🔗", "Machines & stations"], ["machine", "Machines (leg press, chest press, belt squat, trap bar…)", "⚙️", "Machines & stations"],
  ["pullupBar", "Pull-up bar / dip station", "🧗", "Machines & stations"], ["suspension", "Suspension trainer (TRX, rings)", "🪢", "Machines & stations"], ["sled", "Sled", "🛷", "Machines & stations"],
  ["bandHandle", "Resistance bands (with handles)", "➰", "Balls & small gear"], ["bandLoop", "Loop bands (pull-up assist)", "⭕", "Balls & small gear"], ["medicineBall", "Medicine ball", "🏐", "Balls & small gear"], ["slamBall", "Slam ball", "⚫", "Balls & small gear"],
  ["stabilityBall", "Stability ball", "🔵", "Balls & small gear"], ["abWheel", "Ab wheel", "🛞", "Balls & small gear"], ["plyoBox", "Plyo box / step", "📦", "Balls & small gear"],
  ["gripTrainer", "Squeeze grips / grip trainer", "✊", "Balls & small gear"], ["thighToner", "Thigh toner (Thighmaster-type)", "mobility", "Balls & small gear"], ["foamRoller", "Foam roller", "🧻", "Balls & small gear"], ["jumpRope", "Jump rope", "🪢", "Balls & small gear"],
  ["treadmill", "Treadmill", "🏃", "Cardio machines"], ["bike", "Exercise bike", "🚴", "Cardio machines"], ["rower", "Rowing machine", "🚣", "Cardio machines"],
  ["elliptical", "Elliptical", "🌀", "Cardio machines"], ["stairClimber", "Stair climber", "🪜", "Cardio machines"], ["skiErg", "Ski erg", "⛷️", "Cardio machines"], ["airBike", "Air / assault bike", "💨", "Cardio machines"],
  // Strongman implements (7.63.0): strongman.mjs swaps in a substitute for any event whose implement isn't ticked.
  ["log", "Log", "🪵", "Strongman"], ["axle", "Axle bar", "🔩", "Strongman"], ["yoke", "Yoke", "⛩️", "Strongman"],
  ["farmersHandles", "Farmer's walk handles", "🧳", "Strongman"], ["atlasStone", "Atlas stones", "🪨", "Strongman"],
  ["sandbag", "Sandbag", "💰", "Strongman"], ["keg", "Keg", "🛢️", "Strongman"],
];
export const CARDIO_GEAR = ["treadmill", "bike", "rower", "elliptical", "stairClimber", "skiErg", "airBike"];
/** Weights the user can untick. Lists per unit; defaults: the heaviest most gyms (or homes) are likely to have. */
export const WEIGHT_SETS = {
  dumbbell: { lb: Array.from({ length: 24 }, (_, i) => 5 * (i + 1)), kg: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40, 42, 44, 46, 48, 50], max: { gym: { lb: 100, kg: 40 }, home: { lb: 50, kg: 24 } } },
  kettlebell: { lb: [9, 13, 18, 26, 35, 44, 53, 62, 70, 80, 88, 97, 106], kg: [4, 6, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48], max: { gym: { lb: 70, kg: 32 }, home: { lb: 53, kg: 24 } } },
  barbell: { lb: [2.5, 5, 10, 25, 35, 45], kg: [1.25, 2.5, 5, 10, 15, 20, 25], max: { gym: { lb: 45, kg: 25 }, home: { lb: 45, kg: 20 } }, label: "Plates" },
  medicineBall: { lb: [4, 6, 8, 10, 12, 14, 16, 20, 25, 30], kg: [2, 3, 4, 5, 6, 8, 10, 12], max: { gym: { lb: 20, kg: 8 }, home: { lb: 12, kg: 5 } } },
  slamBall: { lb: [6, 8, 10, 12, 15, 20, 25, 30, 40, 50], kg: [3, 4, 5, 6, 8, 10, 12, 15, 20], max: { gym: { lb: 30, kg: 12 }, home: { lb: 20, kg: 8 } } },
  band: { lb: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150], kg: [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70], max: { gym: { lb: 80, kg: 35 }, home: { lb: 50, kg: 20 } }, label: "Resistance" },
  plyoBox: { lb: [6, 12, 16, 20, 24, 30, 36], kg: [15, 30, 40, 50, 60, 75, 90], max: { gym: { lb: 36, kg: 90 }, home: { lb: 20, kg: 50 } }, label: "Heights", unitLabel: { lb: "in", kg: "cm" } },
  jumpRope: { lb: ["Basic", "Speed", "Weighted", "Beaded"], kg: ["Basic", "Speed", "Weighted", "Beaded"], max: { gym: { lb: "Weighted", kg: "Weighted" }, home: { lb: "Basic", kg: "Basic" } }, label: "Types", unitLabel: { lb: "", kg: "" } },
};
export const defaultWeights = (gear, unit = "lb", equipment = "Full Gym") => {
  const w = WEIGHT_SETS[gear]; if (!w) return [];
  const cap = w.max[equipment === "Full Gym" ? "gym" : "home"][unit === "kg" ? "kg" : "lb"];
  const list = w[unit === "kg" ? "kg" : "lb"];
  return typeof cap === "number" ? list.filter(x => x <= cap) : list.slice(0, list.indexOf(cap) + 1);
};
/** Barbell bars, not plates: a 15 lb prescription needs a bar that light. Full gyms have the rack of bars; home gyms get the one standard bar. */
export const BARS = { lb: [15, 35, 45], kg: [10, 15, 20] };
export const defaultBars = (unit = "lb", equipment = "Full Gym") => equipment === "Full Gym" ? [...BARS[unit === "kg" ? "kg" : "lb"]] : [unit === "kg" ? 20 : 45];
export const GEAR_IDS = GEAR_ITEMS.map(g => g[0]);
/** The ticked equipment. Lists saved before the bench and rack counted never had them ticked by a quick setup, so they are taken as there. */
export function gearList(a) {
  const ticked = Array.isArray(a?.gear) ? a.gear : [];
  const expanded = ticked.includes("band") && !ticked.includes("bandHandle") && !ticked.includes("bandLoop") ? [...ticked, "bandHandle", "bandLoop"] : ticked;
  const own = [...new Set(expanded.filter(g => GEAR_IDS.includes(g)))];
  if (!own.length || a.gearExact) return own;
  const add = own.includes("barbell") ? ["bench", "rack"] : own.includes("dumbbell") && a.equipment !== "Minimal" ? ["bench"] : [];
  return GEAR_IDS.filter(g => own.includes(g) || add.includes(g));
}

/** Lifts the Swift catalog does not tag for these areas (Swift tags only Shoulder, Knee and Low back). */
export const EXTRA_FLAGS = (() => {
  // Abdomen pain keeps out anything that braces the midsection under load; supported machines and light arms stay.
  const ABD_LIFTS = ["Back Squats", "Barbell Box Squats", "Front Squats", "Goblet Squats", "Safety Bar Squats", "Pistol Squats", "Bodyweight Squats", "Box Squats", "Belt Squats",
    "Leg Press", "Deadlifts", "Trap Bar Deadlifts", "High-Handle Trap Bar Deadlifts", "Dumbbell Romanian Deadlifts", "Romanian Deadlifts", "Kettlebell Swings",
    "Back Extensions", "Single-Leg Hip Hinges", "Bulgarian Split Squats", "Split Squats", "Walking Lunges", "Reverse Lunges", "Step-ups",
    "Overhead Press", "Handstand Push-ups", "Pike Push-ups", "Incline Pike Push-ups", "Landmine Press", "Half-Kneeling Landmine Press", "Dumbbell Shoulder Press",
    "Barbell Rows", "Suspension Rows", "One-Arm Dumbbell Rows", "Inverted Rows", "Band-Assisted Pull-ups", "Weighted Pull-ups", "Pull-ups", "Chin-ups", "Strict Muscle-ups", "Assisted Pull-ups",
    "Push-ups", "Incline Push-ups", "Archer Push-ups", "Diamond Push-ups", "Ring Dips", "Weighted Dips",
    "Plank", "Side Plank", "Pallof Press", "Stability Ball Rollouts", "Ab Wheel Rollouts", "L-Sit Hold", "Toes-to-Bar", "Hanging Knee Raises",
    "Medicine Ball Slams", "Farmer's Carry", "Suitcase Carry", "Barbell Hip Thrusts", "Hip Thrusts", "Wall Sits", "Sliding Leg Curls", "Hamstring Walkouts", "Nordic Curls",
    "Standing Calf Raises", "Overhead Dumbbell Extensions", "Skull Crushers"];
  // Chest pain keeps out everything above a light effort: only supported isolation, gentle core and easy walks stay.
  // Anything not named here that is not easy walking, mobility or breathing is caught by the Chest keyword flags.
  const CHEST_STAYS = new Set(["Barbell Curls", "Dumbbell Curls", "Hammer Curls", "Cable Curls", "Band Curls",
    "Cable Pushdowns", "Band Pushdowns", "Lateral Raises", "Cable Lateral Raises", "Band Lateral Raises",
    "Face Pulls", "Band Face Pulls", "Rear Delt Flyes", "Reverse Snow Angels", "Prone Y-T-W Raises",
    "Stair Calf Raises", "Single-Leg Stair Calf Raises", "Dumbbell Calf Raises", "Single-Leg Calf Raises", "Leg Curls", "Leg Extensions",
    "Glute Bridges", "Single-Leg Glute Bridges", "Dead Bug", "Bird Dog", "Grip Trainer Squeezes"]);
  const t = {
    Wrist: ["Push-ups", "Incline Push-ups", "Archer Push-ups", "Diamond Push-ups", "Pike Push-ups", "Incline Pike Push-ups", "Front Squats", "Barbell Curls", "Skull Crushers", "Ab Wheel Rollouts", "Plank", "Side Plank",
      "Scapular Push-ups (10)", "Inchworm Walkouts (5)"],
    Shoulder: ["Hanging Knee Raises", "Toes-to-Bar"], // hanging from a bar hangs from the shoulder
    Elbow: ["Skull Crushers", "Overhead Dumbbell Extensions", "Weighted Dips", "Diamond Push-ups", "Barbell Curls", "Chin-ups", "Weighted Pull-ups"],
    Neck: ["Back Squats", "Barbell Box Squats", "Overhead Press", "Pike Push-ups", "Incline Pike Push-ups"],
    Ankle: ["Standing Calf Raises", "Stair Calf Raises", "Single-Leg Stair Calf Raises", "Dumbbell Calf Raises", "Single-Leg Calf Raises", "Walking Lunges", "Reverse Lunges", "Bulgarian Split Squats", "Split Squats", "Pistol Squats", "Step-ups"],
    Hip: ["Pistol Squats", "Bulgarian Split Squats", "Deadlifts", "Kettlebell Swings", "Front Squats", "Walking Lunges"],
    Abdomen: ABD_LIFTS,
    Chest: SP.CATALOG.filter(m => !CHEST_STAYS.has(m.name)).map(m => m.name),
  };
  const out = {};
  for (const [area, names] of Object.entries(t)) for (const n of names) (out[n] ||= []).push(area);
  return out;
})();

export function defaultAnswers() {
  return { priorities: [...PRIORITY_IDS], priorityPercents: null, priorityUi: "tiers", pctOff: [], focusAreas: [], trackedGoal: null, priorityMode: "goal", customPriorities: [...PRIORITY_IDS], customPriorityPercents: null, parkedGoal: null, styles: [], age: 35, sex: "unspecified", trainingYears: 1, yearsOwn: false, injuries: [], rehab: {}, equipment: "Full Gym", gear: [], weights: {}, weightsUnit: "lb", skills: [], skillsAnswered: false, rom: { shoulder: null, hip: null, ankle: null, tspine: null }, romAnswered: false, peakDate: null, maxHR: null, sport: null, daysPerWeek: 4, sessionLength: 60, sessionLengthAuto: true, dailyMinutes: 0, sessionsPerDay: 2, weekdays: [], scheduleMode: "weekly", daysOn: 3, daysOff: 1, pursuitGoal: null, goalLevels: {}, goalConfirmed: null, intensity: "balanced" };
}
const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
/** Whitelisted, clamped answers: only the Build Your Program questions survive (old saves carried every onboarding field). */
export function normalizeAnswers(a = {}) {
  const d = defaultAnswers(), o = { ...d };
  for (const k of Object.keys(d)) if (a[k] !== undefined && a[k] !== null) o[k] = a[k];
  const rank = list => [...new Set([...(Array.isArray(list) ? list : []).filter(id => PRIORITY_IDS.includes(id)), ...PRIORITY_IDS])];
  o.priorities = rank(o.priorities);
  // Goal or custom (7.63.0). Daniel, 2026-12-18: "the user has to pick between a goal or customizing it themselves? That way the
  // goal programming can be accurate". "goal": a goal, when picked, alone sets the priorities (as since 7.20.0). "custom": the
  // player's own ranking (priorities) sets them, and the goal is parked so it steers nothing until they switch back.
  // Saves from before 7.63.0 have no mode: they read as "goal", and their own ranking is the one they had with no goal, so
  // every existing program builds exactly as before.
  o.priorityMode = a.priorityMode === "custom" ? "custom" : "goal";
  o.priorityUi = ["sliders", "rank"].includes(a.priorityUi) ? a.priorityUi : "tiers";
  // customPriorities only remembers the player's own ranking while a goal sets the order, so switching to custom brings it back
  // (goals.mjs setPriorityMode). Without a goal, `priorities` itself is the player's ranking, as it always was.
  o.customPriorities = Array.isArray(a.customPriorities) ? rank(a.customPriorities) : [...PRIORITY_IDS];
  o.customPriorityPercents = a.customPriorityPercents && typeof a.customPriorityPercents === "object" ? normalizePercents(a.customPriorityPercents, o.customPriorities) : null;
  o.priorityPercents = a.priorityPercents && typeof a.priorityPercents === "object" ? normalizePercents(a.priorityPercents, o.priorities) : null;
  // Goals deleted with the X in Set-my-own-mix: kept as a list, forced to 0% wherever percents normalize.
  o.pctOff = [...new Set(Array.isArray(a.pctOff) ? a.pctOff : [])].filter(id => PRIORITY_IDS.includes(id));
  if (o.pctOff.length >= PRIORITY_IDS.length) o.pctOff = [];
  if (o.pctOff.length) {
    o.customPriorityPercents = o.customPriorityPercents && zeroOff(o.customPriorityPercents, o.pctOff, o.customPriorities);
    o.priorityPercents = o.priorityPercents && zeroOff(o.priorityPercents, o.pctOff, o.priorities);
  }
  o.styles = [...new Set((Array.isArray(a.styles) ? a.styles : []).filter(id => STYLE_IDS.includes(id)))];
  o.age = clamp(Math.round(Number(o.age) || d.age), 13, 100);
  o.trainingYears = clamp(Number(o.trainingYears) || 0, 0, 60);
  o.yearsOwn = a.yearsOwn === true; // the player answered "how long have you lifted" themselves (yearsOf)
  o.injuries = [...new Set((Array.isArray(o.injuries) ? o.injuries : []).filter(x => INJURY_AREAS.includes(x)))];
  o.rehab = RH.normalizeRehab(a.rehab, o.injuries); // the rehab plan of each marked joint (rehab.mjs)
  const cleared = PH.cleanCleared(a.painCleared); // protection the player cancelled; only present when there is some
  if (cleared) o.painCleared = cleared;
  o.focusAreas = [...new Set((Array.isArray(a.focusAreas) ? a.focusAreas : []).filter(id => FOCUS_IDS.includes(id)))].slice(0, 3);
  o.daysPerWeek = clamp(Math.round(Number(o.daysPerWeek) || d.daysPerWeek), 2, 7);
  o.sessionLength = clamp(Math.round(Number(o.sessionLength) || d.sessionLength), 20, 120);
  // Saves from before two-a-days keep one session a day; new answers start from defaultAnswers() (2, optimal).
  o.sessionsPerDay = a.sessionsPerDay === undefined ? 1 : clamp(Math.round(Number(o.sessionsPerDay)) || 1, 1, 4);
  // Max daily workout time: everything that day (main session, warm-up, extra sessions) fits inside it; 0 = no limit,
  // every session sized to its work. Older saves carry a fixed main-session length instead (sessionLengthAuto false):
  // they keep it, unchanged, until the player rebuilds from the Build Your Program sheet.
  o.dailyMinutes = Number(a.dailyMinutes) > 0 ? clamp(Math.round(Number(a.dailyMinutes)), 20, 300) : 0;
  o.sessionLengthAuto = a.sessionLengthAuto === undefined ? a.sessionLength === undefined : !!o.sessionLengthAuto;
  if (o.dailyMinutes) o.sessionLengthAuto = true;
  if (!["Full Gym", "Home Gym", "Minimal", "Bodyweight"].includes(o.equipment)) o.equipment = d.equipment;
  // Training intensity (Daniel, 2026-12-19): "maxTime" fills the whole session, "allOut" programs the maximum
  // recoverable workload. "maxTraining" (Maximum, fastest progress) is all-out work run as often as the schedule
  // allows: it maxes the sessions and time dials while days, equipment, injuries and age rules stay untouched.
  // "minimum" (Daniel, 2026-12-20) is the smallest dose that still progresses; "light" sits between minimum and
  // balanced. Anything else reads as the balanced default, so old saves build exactly as before.
  o.intensity = ["minimum", "light", "balanced", "maxTime", "allOut", "maxTraining"].includes(a?.intensity) ? a.intensity : "balanced";
  // Under 18 the hardest settings are not offered: they build as "fill my time", with the sessions a day the player chose.
  if (o.age < 18 && (o.intensity === "allOut" || o.intensity === "maxTraining")) o.intensity = "maxTime";
  if (o.intensity === "maxTraining") { o.sessionsPerDay = 4; o.dailyMinutes = 0; }
  o.peakDate = /^\d{4}-\d{2}-\d{2}$/.test(a?.peakDate || "") ? a.peakDate : null;
  o.pursuitGoal = normalizePursuitGoal(a?.pursuitGoal);
  o.parkedGoal = normalizePursuitGoal(a?.parkedGoal);
  o.trackedGoal = normalizePursuitGoal(a?.trackedGoal);
  if (o.priorityMode === "custom") {
    if (o.pursuitGoal) o.parkedGoal = o.pursuitGoal; // parked, not lost: switching back to the goal brings it (and its level) back
    o.pursuitGoal = null; // the tracked goal measures; it never rules the priorities
    if (o.priorityPercents) {
      o.priorities = orderFromPercents(o.priorityPercents, o.priorities);
      o.customPriorityPercents = { ...o.priorityPercents };
    }
    // Removed with the X is out of the ranking too, so order-based weights and "your list" never revive it.
    if (o.pctOff.length) {
      const gone = new Set(o.pctOff);
      o.priorities = o.priorities.filter(id => !gone.has(id));
      o.customPriorities = o.customPriorities.filter(id => !gone.has(id));
    }
    o.customPriorities = [...o.priorities];
  } else {
    if (!o.pursuitGoal && o.parkedGoal) o.pursuitGoal = o.parkedGoal; // back to following the goal they had
    o.parkedGoal = null;
    o.trackedGoal = null; // goal mode: the pursuit goal measures; nothing is tracked on the side
    o.styles = []; // the goal decides the specialised work
    o.priorityPercents = null; // goal mode derives weights from the goal's preset priority order
    // The goal is the main determinant of the programming: with one, the priorities are the goal's own, in its order, and the
    // rest follow in the default order. The player's own ranking (customPriorities) is kept for a switch to custom, but steers nothing here.
    if (o.pursuitGoal) o.priorities = [...new Set([...goalById(o.pursuitGoal.id).priorities, ...PRIORITY_IDS])];
    else o.customPriorities = [...o.priorities];
  }
  o.goalConfirmed = typeof a?.goalConfirmed === "string" ? a.goalConfirmed : null; // goal id whose questionnaire answers the player confirmed
  o.goalLevels = mergeGoalLevels(a?.goalLevels, o.pursuitGoal || o.trackedGoal); // best level reached in each goal, shown on the profile
  o.maxHR = finite(Number(a?.maxHR)) && a.maxHR >= 120 && a.maxHR <= 220 ? Math.round(a.maxHR) : null;
  o.sport = SPORTS.some(([id]) => id === a?.sport) ? a.sport : null;
  o.gear = gearList({ ...o, gearExact: a?.gearExact });
  o.gearExact = true;
  o.rom = Object.fromEntries(ROM_AREAS.map(([id]) => [id, ["pass", "fail"].includes(a?.rom?.[id]) ? a.rom[id] : null]));
  o.romAnswered = !!a.romAnswered;
  o.skills = [...new Set((Array.isArray(o.skills) ? o.skills : []).filter(s => GY.SKILL_IDS.includes(s)))];
  o.skillsAnswered = !!o.skillsAnswered;
  o.weightsUnit = o.weightsUnit === "kg" ? "kg" : "lb";
  o.weights = Object.fromEntries(Object.entries(o.weights && typeof o.weights === "object" ? o.weights : {}).filter(([k, v]) => WEIGHT_SETS[k] && Array.isArray(v))
    .map(([k, v]) => [k, [...new Set(v.map(x => (typeof WEIGHT_SETS[k][o.weightsUnit][0] === "number" ? Number(x) : x)).filter(x => WEIGHT_SETS[k][o.weightsUnit].includes(x)))].sort((a, b) => (typeof a === "number" ? a - b : WEIGHT_SETS[k][o.weightsUnit].indexOf(a) - WEIGHT_SETS[k][o.weightsUnit].indexOf(b)))]));
  o.barbells = [...new Set((Array.isArray(a?.barbells) ? a.barbells : []).map(Number).filter(x => x > 0 && BARS[o.weightsUnit].includes(x)))];
  if (!o.barbells.length) o.barbells = defaultBars(o.weightsUnit, o.equipment);
  if (!SEXES.some(([v]) => v === o.sex)) o.sex = "unspecified";
  // Days on / days off (rolling cycle) instead of fixed weekdays: weekly volume follows the average days per week.
  o.scheduleMode = o.scheduleMode === "rolling" ? "rolling" : "weekly";
  o.daysOn = clamp(Math.round(Number(o.daysOn)) || 3, 1, MAX_DAYS_ON);
  o.daysOff = o.daysOff === 0 || o.daysOff === "0" ? 0 : clamp(Math.round(Number(o.daysOff)) || 1, 0, MAX_DAYS_OFF);
  if (o.scheduleMode === "rolling") { o.daysPerWeek = clamp(Math.round(7 * o.daysOn / (o.daysOn + o.daysOff)), 2, 7); o.weekdays = []; }
  const wd = WEEKDAY_NAMES.filter(n => (Array.isArray(o.weekdays) ? o.weekdays : []).includes(n));
  o.weekdays = wd.length === o.daysPerWeek ? wd : [];
  if (o.sessionLengthAuto) o.sessionLength = mainBudget(o); // derived, never asked; generateProgram refines it
  return o;
}
/**
 * Main-session estimate before generating (generateProgram refines it). With a daily limit the main session comes
 * first: it keeps a share of the day set by the top priority (75% when muscle or strength leads), and the rest is
 * reserved for the minimum useful length of the day's extra sessions. Extras that don't fit are swapped for a shorter
 * kind or dropped (fitExtras), never squeezed into the main session's time.
 */
export function mainBudget(a) { return Math.min(autoSessionLength(a), mainCeiling(a)); }
/** The most minutes the main session may take: the daily limit minus the extras' reserve, or an experience maximum. */
export function mainCeiling(a) {
  const cap = a.dailyMinutes;
  // No limit: lifting-first goals may grow to the experience maximum; other goals stay within 10 minutes of the estimate
  // (a mobility- or conditioning-first week shouldn't stretch into 90-minute lifting sessions to chase set counts).
  if (!cap) return ["muscle", "strength", "sport"].includes(a.priorities[0]) ? MAX_MAIN[experienceFor(yearsOf(a))] : autoSessionLength(a) + 10;
  // The main session never drops under 30 minutes (or the whole limit, if smaller) to make room for extras.
  const share = a.priorityPercents ? PRIORITY_IDS.reduce((s, id) => s + (weightsOf(a)[id] || 0) * MAIN_SHARE[id], 0) : MAIN_SHARE[a.priorities[0]];
  const floor = Math.max(Math.min(cap, 30), Math.round(cap * share));
  return clamp(cap - sum(extrasReserve(a, cap - floor)), Math.min(20, cap), 120);
}
const MAX_MAIN = { Beginner: 75, Intermediate: 90, Advanced: 100, Veteran: 110 };
const MAIN_SHARE = { muscle: 0.75, strength: 0.75, sport: 0.65, longevity: 0.6, fatloss: 0.6, conditioning: 0.5, mobility: 0.5 };
const sum = xs => xs.reduce((s, x) => s + x, 0);
/** Minimum minutes reserved for the busiest day's extra sessions, within `room` minutes. */
function extrasReserve(a, room) {
  if (a.sessionsPerDay <= 1) return [];
  const q = extraQuotas(a, weightsOf(a)), out = [];
  for (const k of ["zone2", "accessory", "mobility"]) {
    if ((k === "zone2" || k === "mobility") && !(q[k] > 0)) continue;
    if (out.length < a.sessionsPerDay - 1 && sum(out) + EXTRA_MIN[k] <= room) out.push(EXTRA_MIN[k]);
  }
  return out;
}
/** Main-session minutes that fit the work: experience sets the volume per session; fewer days pack more into each. */
export function autoSessionLength(a) {
  const exp = experienceFor(yearsOf(a));
  let m = { Beginner: 45, Intermediate: 60, Advanced: 70, Veteran: 75 }[exp];
  if (a.daysPerWeek <= 3) m += 15; else if (a.daysPerWeek >= 6) m -= 10;
  if (Number(a.age) >= 55) m -= 5;
  return clamp(m, 30, 90);
}
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const r1 = v => Math.round(v * 10) / 10;

/** Priority weights summing to 1: exact percentages when provided, else rank-decaying (0.6^rank). */
/** The weights a set of answers trains by: a followed goal's own mix when it has one (goal-catalog.mjs), otherwise the
 *  player's percentages or ranked order. */
export function weightsOf(a) {
  return (a?.pursuitGoal && goalMix(a.pursuitGoal)) || priorityWeights(a.priorities, a.priorityPercents);
}
export function priorityWeights(order, percents = null) {
  if (percents && typeof percents === "object") {
    const p = normalizePercents(percents, order);
    return Object.fromEntries(PRIORITY_IDS.map(id => [id, p[id] / 100]));
  }
  const ids = normalizeAnswers({ priorities: order }).priorities;
  const raw = ids.map((_, i) => DECAY ** i), sum = raw.reduce((a, b) => a + b, 0);
  return Object.fromEntries(ids.map((id, i) => [id, raw[i] / sum]));
}
export function experienceFor(years) {
  return years < 1 ? "Beginner" : years < 3 ? "Intermediate" : years < 6 ? "Advanced" : "Veteran";
}
/** Years of training each pursuit-goal level stands for (Beginner / Intermediate / Advanced / Competitor → 0 / 1 / 3 / 10). */
export const LEVEL_YEARS = { beginner: 0, intermediate: 1, advanced: 3, competitor: 10 };
/**
 * The years of lifting the program is built for: how many lifts a session holds, how many sets, how long it runs, how hard a
 * muscle is trained in a week.
 * - No goal followed: the player's own answer. A goal that is only measured alongside their own priorities (trackedGoal) can
 *   raise it (a competitor has trained for years), never lower it: the builder asks the question and the answer has to count.
 * - Following a goal: the goal's level, until the player has said how long they have lifted (`yearsOwn`); then whichever is
 *   higher. A level is how far along they are in that goal, which says little about a ten-year lifter who starts a new one at
 *   level 1. Players start at level 1 and earn each level by meeting its benchmarks; a level-up reaches the program at the
 *   next mesocycle (`programLevel` holds the level the program was built at until then).
 */
/** The goal that measures the player: the pursuit goal, else a goal tracked alongside custom priorities. */
export const measuredGoal = a => a?.pursuitGoal || a?.trackedGoal || null;
const levelYears = g => (g ? LEVEL_YEARS[g.programLevel ?? g.level] : undefined);
export function yearsOf(a) {
  const own = Number(a?.trainingYears) || 0, followed = levelYears(a?.pursuitGoal);
  if (followed != null) return a?.yearsOwn ? Math.max(own, followed) : followed;
  return Math.max(own, a?.pursuitGoal ? 0 : levelYears(a?.trackedGoal) ?? 0);
}
/** Age tiers: recovery/volume factor, MRV factor, loading weeks before a deload, joint-safe selection. */
export function ageTier(age) {
  // Under 18: the same training, a step back from the edge. A little less volume, no set taken to failure, and loaded lifts kept
  // to 6 reps or more (8 or more under 16). "All out" builds as "fill my time" (normalizeAnswers).
  if (age < 18) return { id: "youth", volume: 0.9, mrv: 0.9, maxLoadingWeeks: 4, jointSafe: false, preferLongevity: true, minRir: 2, balance: false, repFloor: age < 16 ? 8 : 6 };
  if (age >= 55) return { id: "55+", volume: 0.8, mrv: 0.8, maxLoadingWeeks: 3, jointSafe: true, preferLongevity: true, minRir: 2, balance: true };
  if (age >= 40) return { id: "40+", volume: 0.9, mrv: 0.9, maxLoadingWeeks: 4, jointSafe: false, preferLongevity: true, minRir: 1, balance: false };
  return { id: "under40", volume: 1, mrv: 1, maxLoadingWeeks: 6, jointSafe: false, preferLongevity: false, minRir: 0, balance: false };
}
/** Modest sex adjustments: women tolerate a little more volume and recover faster between sets at the same relative load. */
export function sexFactors(sex) {
  if (sex === "female") return { volumeHi: 1.1, mrv: 1.1, isoRepBonus: 2 };
  if (sex === "male") return { volumeHi: 1, mrv: 1, isoRepBonus: 0 };
  return { volumeHi: 1.05, mrv: 1.05, isoRepBonus: 0 }; // not given: halfway on volume
}

// ---------- Weekly targets ----------
/** Blended weekly set range per group: Σ weight × SmartPlanner.targetRange(goal), then age/sex, capped at the adjusted MRV. */
export function volumeTargets(answers, weights = weightsOf(answers), cal, fatigue = null) {
  const a = normalizeAnswers(answers), exp = experienceFor(yearsOf(a)), tier = ageTier(a.age), sx = sexFactors(a.sex);
  const covered = coveredGroups(a.priorities[0]);
  const out = {};
  const focused = new Set((a.focusAreas || []).filter(id => id !== "phosphagen" && id !== "glycolytic"));
  for (const lm of LANDMARKS) {
    let lo = 0, hi = 0;
    const focus = focused.has(lm.group); // a focused part trains ~1.5x within its recoverable cap
    for (const p of PRIORITIES) { const [l, h] = SP.targetRange(lm.group, { goal: p.goal, experience: exp }); lo += weights[p.id] * l; hi += weights[p.id] * h; }
    const cap = Math.floor(lm.mrv * tier.mrv * sx.mrv);
    // The #1 priority's groups get at least the literature MEV (age-scaled): a blended floor alone left muscle-first
    // programs under MEV for calves, biceps and shoulders (audit 2026-11-29, E1).
    const mev = covered.includes(lm.group) ? lm.mev * tier.volume : 0;
    // Individual calibration (WORLD_CLASS_GAPS Objective 2): the user's own response scales the population
    // targets. MRV caps and MEV floors stay population — safety limits are not personalized.
    const calF = Number(cal?.[lm.group]?.factor ?? cal?.[lm.group] ?? 1) || 1;
    const fatF = Number(fatigue?.byGroup?.[lm.group]?.volumeFactor ?? 1) || 1;
    const f = calF * fatF;
    hi = Math.min(cap, Math.max(hi * tier.volume * sx.volumeHi * f * (focus ? 1.5 : 1), mev + 2));
    // All-out (Daniel, 2026-12-19): weekly volume targets sit at the MRV caps — the maximum recoverable workload.
    if (a.intensity === "allOut" || a.intensity === "maxTraining") hi = cap;
    // Minimum (Daniel, 2026-12-20): the smallest dose that keeps progress — the floor of the range. Light sits
    // three-fifths of the way from there to the balanced target. The floor is this group's own: the top priority's groups have
    // their MEV, the rest the low end of their blended range, so a row or a press can still reach the floor of the muscle it is
    // for without being stopped by a tighter cap on the muscles that assist it.
    const floor = Math.max(lo * tier.volume * f * (focus ? 1.25 : 1), mev);
    if (a.intensity === "minimum") hi = Math.min(cap, floor + 2);
    else if (a.intensity === "light") hi = Math.min(cap, Math.max(r1(mev + 2 + (hi - (mev + 2)) * 0.6), floor + 2));
    lo = Math.min(hi, floor);
    // What the sets are built up to while the session has time: the floor, or, when the player asked for full sessions, the top of
    // the range (Max time) and close enough to the cap that the ramp weeks reach it (All-out and Maximum).
    // With percentage-based customization, a dominant top priority (e.g. 90% hypertrophy) scales target volume higher inside [lo, hi].
    const topW = a.priorityPercents ? (weights[a.priorities[0]] || 0) : 0;
    const pctBias = a.priorityPercents && covered.includes(lm.group) && topW >= 0.45 && a.intensity === "balanced"
      ? Math.min(0.85, (topW - 0.35) * 1.15) : 0;
    // A muscle the player asked to bring up is built well into its range, not left at the floor: three-fifths of the way up on a
    // balanced program, and to the top wherever the program fills its sessions.
    const full = a.intensity === "maxTime" || a.intensity === "allOut" || a.intensity === "maxTraining";
    const want = focus && full ? hi : a.intensity === "maxTime" ? hi : full ? Math.max(lo, hi * 0.85)
      : lo + (hi - lo) * Math.max(pctBias, focus && a.intensity === "balanced" ? 0.6 : 0);
    out[lm.group] = { lo: r1(lo), hi: r1(hi), mrv: cap, want: r1(want), priority: covered.includes(lm.group) || focus };
  }
  return out;
}
/** How much of a week one lap of the schedule is: 1 on a weekly schedule, 3/7 on "2 on, 1 off". */
/** Days on, days off: how long a run of training days and a run of rest days may be. No days off is a choice: the cycle
 *  repeats back to back and its easy days sit inside it. Eight days on is where building a cycle is still quick on a phone. */
export const MAX_DAYS_ON = 8, MAX_DAYS_OFF = 3;
export const lapShare = a => (a?.scheduleMode === "rolling" ? ((a.daysOn || 3) + (a.daysOff ?? 1)) / 7 : 1);
/** Weekly targets for one lap of a days-on, days-off schedule, so a real week stays inside the weekly caps. */
export function lapTargets(targets, a) {
  const k = lapShare(a);
  return k === 1 ? targets : Object.fromEntries(Object.entries(targets).map(([g, t]) => [g, { ...t, lo: r1(t.lo * k), hi: r1(t.hi * k), want: r1(t.want * k), mrv: r1(t.mrv * k) }]));
}
/**
 * Individual response calibration (WORLD_CLASS_GAPS Objective 2): per-muscle volume factors from the
 * user's own logged lifts. A muscle whose lifts gain ≥0.5%/week e1RM with room to spare (mean RIR ≥ 2,
 * or RIR unlogged) gets 1.15× targets; one sliding backwards while grinding (falling e1RM, mean
 * RIR < 1.5) gets 0.85×. Needs ≥4 exposures over ≥21 days with the latest inside 42 days, else 1.0
 * (not enough data — population targets stand). Factors stay inside 0.7–1.3× by construction.
 * Returns {group: {factor, trendPct, rir, lifts}}.
 */
export function calibrateGroups(sessions, { minExposures = 4 } = {}) {
  const history = (sessions || []).map(s => ({ ...s, date: typeof s.date === "number" ? s.date : Date.parse(s.date) / 1000 }));
  const now = Date.now() / 1000, out = {};
  const norm = n => String(n || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  for (const g of SP.MUSCLE_GROUPS) {
    const seen = new Set(), trends = [], rirs = [];
    for (const s of history) for (const e of s.exercises || []) {
      const key = e?.key || e?.exerciseID || e?.name;
      if (!key || seen.has(key)) continue;
      const hit = SP.CATALOG.find(m => (m.muscles?.[g] || 0) >= 0.5 &&
        (norm(m.name) === norm(e.name) || norm(e.name).endsWith(" " + norm(m.name)) || norm(m.name).endsWith(" " + norm(e.name))));
      if (!hit) continue;
      seen.add(key);
      const st = coachState(key, history);
      if (!st || st.exposures.length < minExposures) continue;
      if ((st.exposures.at(-1).date - st.exposures[0].date) / 86400 < 21) continue;
      if ((now - st.exposures.at(-1).date) / 86400 > 42) continue;
      if (!(st.e1RM > 0)) continue;
      trends.push((st.trendPerWeek / st.e1RM) * 100);
      if (st.recentRIR != null) rirs.push(st.recentRIR);
    }
    if (!trends.length) { out[g] = { factor: 1 }; continue; }
    const trend = trends.reduce((a, b) => a + b, 0) / trends.length;
    const rir = rirs.length ? rirs.reduce((a, b) => a + b, 0) / rirs.length : null;
    const factor = trend >= 0.5 && (rir == null || rir >= 2) ? 1.15 : trend < 0 && rir != null && rir < 1.5 ? 0.85 : 1;
    out[g] = { factor, trendPct: +trend.toFixed(2), rir: rir == null ? null : +rir.toFixed(1), lifts: trends.length };
  }
  return out;
}
/** Plain {group: factor} map from calibrateGroups details (defaults to 1). */
export const calibrationFactors = cal => Object.fromEntries(SP.MUSCLE_GROUPS.map(g => [g, Number(cal?.[g]?.factor ?? cal?.[g] ?? 1) || 1]));
/**
 * Zone 2 dose check (WORLD_CLASS_GAPS Objective 6): the next block's Zone 2 length from logged effort.
 * Mean RPE ≤ 4 across ≥3 recent Zone 2 sessions: holding the pace easily, +5 min (cap 45). Mean RPE ≥ 7:
 * working too hard for zone 2, −5 min (floor: the 20-minute minimum). Otherwise 0 (hold).
 * Returns {delta, sessions, meanEffort}.
 */
export function zone2Adjustment(sessions, { windowDays = 42, minSessions = 3 } = {}) {
  const now = Date.now(), cutoff = now - windowDays * 864e5;
  const efforts = [];
  for (const s of sessions || []) {
    const at = Date.parse(s?.date);
    if (!finite(at) || at > now || at < cutoff) continue;
    const blocks = (s.exercises || []).filter(e => e?.kind === "cardio" && /zone 2/i.test(e.name || "") &&
      (e.sets || []).some(x => x.completed !== false));
    const logged = blocks.map(e => { const own = (e.sets || []).filter(x => x.completed !== false && finite(x.rpe)).map(x => x.rpe); return finite(e.effort) ? e.effort : own.length ? own.reduce((a, b) => a + b, 0) / own.length : null; }).filter(v => finite(v));
    if (logged.length) efforts.push(logged.reduce((a, b) => a + b, 0) / logged.length);
  }
  if (efforts.length < minSessions) return { delta: 0, sessions: efforts.length, meanEffort: null };
  const mean = efforts.reduce((a, b) => a + b, 0) / efforts.length;
  if (mean <= 4) return { delta: 5, sessions: efforts.length, meanEffort: +mean.toFixed(1) };
  if (mean >= 7) return { delta: -5, sessions: efforts.length, meanEffort: +mean.toFixed(1) };
  return { delta: 0, sessions: efforts.length, meanEffort: +mean.toFixed(1) };
}
/** Muscle groups the #1 priority is about: every group for muscle, the main-lift movers for strength. */
export function coveredGroups(top) {
  if (top === "muscle") return [...SP.MUSCLE_GROUPS];
  if (top === "strength") return ["Chest", "Back", "Quads", "Hamstrings", "Glutes"];
  return [];
}

// ---------- Session mix ----------
const KIND_CLASS = { strength: "strength", mixed: "strength", zone2: "cardio", intervals: "cardio", gentleIntervals: "cardio", mobility: "mobility", recovery: "mobility" };
/** Share of the week each session class should take, from the weights. */
export function mixTargets(w) {
  const strength = w.muscle + w.strength + 0.6 * w.longevity + 0.5 * w.fatloss + 0.6 * w.sport + 0.3 * w.conditioning + 0.4 * w.mobility;
  const cardio = 0.9 * w.conditioning + 0.5 * w.fatloss + 0.25 * w.longevity + 0.3 * w.sport;
  const mobility = 0.6 * w.mobility + 0.15 * w.longevity + 0.1 * w.sport;
  const sum = strength + cardio + mobility;
  return { strength: strength / sum, cardio: cardio / sum, mobility: mobility / sum };
}
function candidateFit(specs, t) {
  const n = specs.length, c = { strength: 0, cardio: 0, mobility: 0 };
  for (const s of specs) c[KIND_CLASS[s.kind]] += s.kind === "mixed" ? 0.85 : 1, s.kind === "mixed" && (c.cardio += 0.15);
  return Math.abs(c.strength / n - t.strength) + Math.abs(c.cardio / n - t.cardio) + Math.abs(c.mobility / n - t.mobility);
}
const INTENSITY_OF = { muscle: "hypertrophy", strength: "heavy", longevity: "foundation", fatloss: "circuit", conditioning: "endurance", sport: "general", mobility: "general" };
/** Daily-undulating intensities for k strength sessions by largest remainder over the weights. */
export function intensityMix(w, k, ordered) {
  // Undulate between the top two priorities on short weeks, the top three from five lifting days.
  const ids = ordered.filter(id => w[id] > 0).slice(0, k <= 4 ? 2 : 3);
  const tot = ids.reduce((s, id) => s + w[id], 0);
  const quota = ids.map(id => ({ id, q: w[id] / tot * k }));
  const base = quota.map(x => ({ id: x.id, n: Math.floor(x.q), r: x.q - Math.floor(x.q) }));
  let left = k - base.reduce((a, b) => a + b.n, 0);
  [...base].sort((a, b) => b.r - a.r || ids.indexOf(a.id) - ids.indexOf(b.id)).forEach(b => { if (left > 0) { b.n++; left--; } });
  const out = [];
  for (const b of base) for (let i = 0; i < b.n; i++) out.push(INTENSITY_OF[b.id]);
  return out.slice(0, k);
}

// ---------- Placement (exhaustive recovery-cost search; replaces SmartPlanner.place) ----------
/** Recovery cost of sessions laid on the week's slots in this order (the week wraps: Sunday → Monday). */
/** The muscle groups a lifting template trains hard. */
const TEMPLATE_GROUPS = { fullBody: ["Chest", "Back", "Shoulders", "Biceps", "Triceps", "Quads", "Hamstrings", "Glutes"], upper: ["Chest", "Back", "Shoulders", "Biceps", "Triceps"],
  lower: ["Quads", "Hamstrings", "Glutes"], legs: ["Quads", "Hamstrings", "Glutes"], push: ["Chest", "Shoulders", "Triceps"], pull: ["Back", "Biceps"], chest: ["Chest", "Triceps"],
  back: ["Back", "Biceps"], shoulders: ["Shoulders"], arms: ["Biceps", "Triceps"], torso: ["Chest", "Back", "Shoulders"], limbs: ["Quads", "Hamstrings", "Biceps", "Triceps"] };
/** What a session trains hard: its template's muscle groups; nothing for a day without lifting. */
export function specGroups(s) {
  if (s.kind !== "strength" && s.kind !== "mixed") return [];
  return s.groups?.length ? [...new Set(s.groups.flatMap(g => TEMPLATE_GROUPS[g] || []))] : TEMPLATE_GROUPS[s.template || "fullBody"] || TEMPLATE_GROUPS.fullBody;
}
/** Do two sessions load the same thing? Two lifting days: only when they share a muscle group (a push day and a pull day do not). */
function sameWork(a, b) {
  const ga = specGroups(a), gb = specGroups(b);
  return !ga.length || !gb.length ? SP.overlap(SP.specFatigue(a), SP.specFatigue(b)) : ga.some(g => gb.includes(g));
}
/** May extra work for this muscle go on this day? On a split, the big muscles only go on a day that trains them: hamstring
 *  curls do not land on a push day the evening before legs. Arms, calves and trunk are small and recover fast: they fit on
 *  any day, their own first. A full-body day takes everything. */
const SMALL_GROUPS = new Set(["Biceps", "Triceps", "Calves", "Core"]);
export const ownDay = (d, g) => !d?.groups?.length || d.groups.includes(g) || (g === "Calves" && d.groups.includes("Quads"));
export const takesGroup = (d, g) => ownDay(d, g) || SMALL_GROUPS.has(g);
/** The same question for two built days of a program. Days saved before they carried their muscle groups are judged by region. */
export function daysClash(d, n) {
  if (!d?.fatigue || !n?.fatigue || !SP.overlap(d.fatigue, n.fatigue)) return false;
  return !d.groups?.length || !n.groups?.length || d.groups.some(g => n.groups.includes(g));
}
/**
 * How well a placed week suits the lifter, lower is better. For every muscle group: how far its hard sessions a week are from
 * what the lifter's training age calls for, and whether it gets its rest days between them.
 * - Sessions a week: three in the first year (practice matters most), two to three after it, two from six years on. Under two
 *   costs most, and so does every session past the mark for a lifter of ten years or more, who needs longer to recover from
 *   the heavier work they can do.
 * - Rest: at least one full day between two hard sessions for a muscle; two full days from ten years of lifting or age 55.
 * `lapDays`: the days one pass of `arr` covers (7, or days on plus days off).
 */
export function splitCost(arr, sl, lapDays, { years = 1, age = 35 } = {}) {
  const lifting = arr.filter(s => specGroups(s).length).length;
  if (lifting < 2) return 0;
  const ideal = years < 1 ? 3 : years >= 6 || age >= 55 ? 2 : 2.5, need = years >= 10 || age >= 55 ? 3 : 2;
  let cost = 0;
  for (const g of TEMPLATE_GROUPS.fullBody) {
    const wt = SP.MAJOR_GROUPS.includes(g) ? 1 : 0.5;
    const days = arr.map((s, i) => (specGroups(s).includes(g) ? sl[i].day : null)).filter(d => d != null).sort((x, y) => x - y);
    const perWeek = days.length * 7 / lapDays;
    cost += wt * (perWeek < ideal ? (ideal - perWeek) * (perWeek < 1.7 && lifting >= 3 ? 3 : 1.5) : (perWeek - ideal) * (years >= 10 ? 2 : 1));
    for (let i = 0; i < days.length && days.length > 1; i++) {
      const gap = i + 1 < days.length ? days[i + 1] - days[i] : days[0] + lapDays - days[i];
      if (gap < need) cost += wt * (need - gap) * 2;
    }
  }
  return cost;
}
/** Days one pass of the slots covers: 7, or days on plus days off. */
const lapOf = sl => (sl.length ? sl.at(-1).day - sl[0].day + 1 + (sl[0].restBefore || 0) : 7);
function arrangementCost(arr, sl) {
  if (arr.length < 2) return { cost: 0, clashes: 0 };
  let cost = 0, clashes = 0;
  // A muscle's hard days sit as far apart as the week allows: under three days between two of them costs a little, so of two
  // orders with no back-to-back clash the one that spaces legs, push and pull evenly wins.
  const lap = lapOf(sl);
  for (const g of SP.MAJOR_GROUPS) {
    const days = arr.map((s, i) => (specGroups(s).includes(g) ? sl[i].day : null)).filter(d => d != null);
    for (let i = 0; i < days.length && days.length > 1; i++) { const gap = i + 1 < days.length ? days[i + 1] - days[i] : days[0] + lap - days[i]; if (gap < 3) cost += (3 - gap) * 0.5; }
  }
  for (let i = 0; i < arr.length; i++) {
    const a = arr[i], b = arr[(i + 1) % arr.length], rest = sl[(i + 1) % sl.length].restBefore;
    if (sameWork(a, b)) { cost += SP.decay(rest) * 10; if (rest === 0) clashes++; }
    if (SP.isHard(a) && SP.isHard(b)) cost += SP.decay(rest) * 4;
  }
  return { cost, clashes };
}
const specKey = s => `${s.kind}|${s.template || ""}|${s.intensity || ""}|${(s.groups || []).join("+")}|${s.label || ""}`;
/** Searches already done. The same week shape comes back for every session length a build tries, and for every program of the same shape. */
const ARRANGED = new Map();
/** Best order of `specs` on the slots: every distinct arrangement is scored (at most 7! = 5040). */
function bestArrangement(specs, sl) {
  const sorted = [...specs].sort((a, b) => SP.specFatigue(b).reduce((x, y) => x + y, 0) - SP.specFatigue(a).reduce((x, y) => x + y, 0) || specKey(a).localeCompare(specKey(b)));
  const groups = [];
  for (const s of sorted) { const g = groups.find(x => x.key === specKey(s)); if (g) g.items.push(s); else groups.push({ key: specKey(s), items: [s] }); }
  const laid = order => order.map((g, i) => groups[g].items[order.slice(0, i).filter(x => x === g).length]);
  const key = `${sl.map(x => `${x.day}/${x.restBefore}`).join(",")}#${sorted.map(specKey).join(",")}`, known = ARRANGED.get(key);
  if (known) return { cost: known.cost, clashes: known.clashes, arr: laid(known.order) };
  let best = null;
  const cur = [], left = groups.map(g => g.items.length);
  const walk = () => {
    if (cur.length === sorted.length) {
      const c = arrangementCost(laid(cur), sl);
      if (!best || c.clashes < best.clashes || (c.clashes === best.clashes && c.cost < best.cost - 1e-9)) best = { ...c, order: [...cur] };
      return;
    }
    for (let g = 0; g < groups.length; g++) if (left[g] > 0) { left[g]--; cur.push(g); walk(); cur.pop(); left[g]++; }
  };
  walk();
  if (ARRANGED.size >= 500) ARRANGED.clear();
  ARRANGED.set(key, best);
  return { cost: best.cost, clashes: best.clashes, arr: laid(best.order) };
}
/**
 * Places the week, then — only if hard days for the same region still land back to back — tries turning full-body
 * lifting sessions into upper/lower pairs (fewest conversions first). Swift SmartPlanner's placement search plus the
 * audit fix E2 (2026-11-29): no avoidable back-to-back same-region days.
 */
export function placeWeek(specs, sl) {
  let best = bestArrangement(specs, sl), conversions = 0;
  const convertible = specs.map((s, i) => ((s.kind === "strength" || s.kind === "mixed") && (s.template || "fullBody") === "fullBody" && !s.groups?.length ? i : -1)).filter(i => i >= 0);
  for (let c = 1; best.clashes > 0 && c <= convertible.length; c++) {
    const splits = c % 2 ? [[(c + 1) / 2, (c - 1) / 2], [(c - 1) / 2, (c + 1) / 2]] : [[c / 2, c / 2]];
    for (const [u, l] of splits) {
      const next = specs.map(s => ({ ...s }));
      convertible.slice(-c).forEach((i, k) => { next[i].template = k < u ? "upper" : "lower"; });
      const r = bestArrangement(next, sl);
      if (r.clashes < best.clashes || (r.clashes === best.clashes && r.cost < best.cost - 1e-9 && conversions === c)) { best = r; conversions = c; }
    }
  }
  return best.arr;
}

// ---------- Generation ----------
/** Spread training days through the week unless the user picked their own. */
export const SPREAD = { 2: ["Monday", "Thursday"], 3: ["Monday", "Wednesday", "Friday"], 4: ["Monday", "Tuesday", "Thursday", "Friday"], 5: ["Monday", "Tuesday", "Wednesday", "Friday", "Saturday"], 6: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], 7: SP.WEEK_ORDER };
export const trainingDays = a => (a.weekdays?.length === a.daysPerWeek ? a.weekdays : SPREAD[a.daysPerWeek]);
/** What the goal asks of the planner (goal-plan.mjs): its own lifts first, and how much of the week is cardio. Limits are never touched here. */
/** Sessions of this many minutes or fewer are built as paired sets with a warm-up the first pair shares. */
export const PAIRED_UP_TO = 30;
function goalConfig(a) {
  const plan = trainingPlan(a);
  return plan ? { featured: plan.featured, ...(plan.cardioShare != null ? { cardioShare: plan.cardioShare } : {}) } : {};
}
function plannerConfig(a, w, extra = {}) {
  const tier = ageTier(a.age), primary = PRIORITIES.find(p => p.id === a.priorities[0]).goal;
  const swiftKnown = a.injuries.filter(x => ["Shoulder", "Knee", "Low back"].includes(x));
  return { goal: primary, experience: experienceFor(yearsOf(a)), equipment: a.equipment, ...(a.gear?.length ? { gear: a.gear } : {}), ...(a.skillsAnswered ? { skills: a.skills } : {}), injuries: [...swiftKnown, ...a.injuries.filter(x => !swiftKnown.includes(x))],
    sessionLength: a.sessionLength, includeDeload: true, mesocycleWeeks: 6, avoid: a.avoid || [], painAreas: a.painAreas || [],
    ...(a.sessionLength <= PAIRED_UP_TO ? { paired: true } : {}), // short sessions are built as pairs (smart-planner.mjs pairedItems)
    intensity: a.intensity || "balanced", // makeCtx raises the per-move set caps and move count for maxTime / allOut
    maxHR: a.maxHR || null,
    goalId: a.pursuitGoal?.id || null, age: Number.isFinite(a.age) ? a.age : null, // cardio-modality.mjs: the goal picks the activity, age gives an estimated heart-rate band
    jointSafe: tier.jointSafe || w.longevity >= 0.3 || primary === "Longevity",
    ...(tier.repFloor ? { repFloor: tier.repFloor } : {}),
    preferLongevity: tier.preferLongevity || w.longevity >= 0.14, extraFlags: EXTRA_FLAGS,
    // Joint care: longevity ranked in the top 3, age 55+, or any injury → tighter weekly repeat limits (joints.mjs).
    romAreas: ROM_AREAS.map(([id]) => id).filter(id => a.rom?.[id] === "fail"),
    jointCare: (a.priorityPercents ? w.longevity >= 0.14 : a.priorities.indexOf("longevity") <= 2) || a.age >= 55 || a.injuries.length > 0,
    strengthFirst: a.priorities[0] === "strength", focusAreas: [...(a.focusAreas || [])], ...goalConfig(a), ...extra }; // 0.14: longevity ranked #3 counts
}
/**
 * Metcon finishers and mains (kind "metcon"): hard conditioning with bodyweight staples, scored against
 * the user's desires. No barbells, no excuses — the rep targets scale effort, and the volume stays out of
 * the lift totals exactly like today's intervals finishers.
 */
export function metconItem(protocol, { minutes = 10, seed = 0, moves = METCON_MOVES, injuries = [] } = {}) {
  const pool = moves.filter(name => !injuryFlags(name).some(f => injuries.includes(f)));
  if (pool.length === 0) return null;
  const mv = (i, mult = 1) => { const name = pool[(seed + i) % pool.length]; return { name, reps: Math.max(1, Math.round((METCON_REPS[name] ?? 10) * mult)) }; };
  let it;
  if (protocol === "tabata") it = { kind: "metcon", protocol, sets: 8, reps: "", minutes: 4, seconds: 20, restSecs: 10, rounds: 8, movements: [mv(0)] };
  else if (protocol === "amrap") { if (pool.length < 2) return null; const cap = Math.max(8, Math.min(24, Math.round(minutes))); it = { kind: "metcon", protocol, sets: 0, reps: "", minutes: cap, seconds: cap * 60, restSecs: 0, rounds: 0, movements: [mv(0), mv(1), mv(2)] }; }
  else if (protocol === "chipper") {
    const big = minutes >= 20, mult = big ? 2 : 1, n = Math.min(big ? 4 : 3, pool.length);
    if (n < 2) return null;
    const movements = Array.from({ length: n }, (_, i) => mv(i, mult));
    const est = Math.max(8, Math.min(30, Math.round(movements.reduce((s, m) => s + m.reps, 0) / 12)));
    it = { kind: "metcon", protocol, sets: movements.length, reps: "", minutes: est, seconds: 0, restSecs: 60, rounds: 1, movements };
  }
  else { const rounds = Math.max(6, Math.min(20, Math.round(minutes))); it = { kind: "metcon", protocol: "emom", sets: rounds, reps: "", minutes: rounds, seconds: 60, restSecs: 60, rounds, movements: [mv(0), mv(1)] }; }
  it.name = itemLine(it);
  return it;
}
/** Metcon flavor follows the top conditioning-relevant desire. Chippers need room: one pass
 *  through 3-4 movements only earns its slot when the day can spare ~18+ minutes. */
export function metconFlavor(a, minutes = 0) {
  const order = ["conditioning", "fatloss", "sport"].map(id => [id, a.priorities.indexOf(id)]).sort((x, y) => x[1] - y[1]);
  if (order[0][0] === "fatloss") return minutes >= 18 ? "chipper" : "amrap";
  return "emom";
}
/** Conditioning finisher, picked by what the user asked for. The old zone-2-vs-intervals default wins
 *  ties and unmotivated programs; a metcon protocol takes it only when the user's desires clearly favor
 *  hard conditioning and the time fits. Seed varies the moves across the week; the pick is deterministic. */
export function pickFinisher(a, w, minutes) {
  const base = w.conditioning >= w.fatloss ? "zone2" : "intervals";
  if (Math.max(w.conditioning, w.fatloss, w.sport) < 0.08) return base;
  if (minutes < 4) return base;
  const s = style => styleScore(style, w);
  if (s("metcon") <= Math.max(s("zone2"), s("intervals")) + 0.15) return base;
  if (minutes < 8) return "tabata";
  return metconFlavor(a, minutes);
}
export function buildFinisher(a, w, c, minutes, seed) {
  const kind = pickFinisher(a, w, minutes);
  if (kind === "zone2") return SP.zone2(Math.round(minutes), c);
  if (kind === "intervals") {
    const m = SP.modalityFor(c, "finisher", { trained: c.modalityDay?.trained });
    // Hard bursts load a hurt chest or abdomen whatever the machine: steady and easy instead.
    if (loadsHeld("Conditioning Finisher: 30 s hard / 30 s easy", heldAreas(a))) return SP.zone2(Math.round(minutes), c);
    return SP.item({ kind: "intervals", name: `Conditioning Finisher: 30 s hard / 30 s easy (${m.name})`, why: m.why, how: "Hard is about 8 out of 10 effort for 30 seconds, easy is a slow recovery pace for 30 seconds. Keep every round the same.",
      sets: Math.round(minutes), reps: `${Math.round(minutes)}x30s`, minutes: Math.round(minutes), aerobic: Math.round(minutes) * 1.5 });
  }
  return metconItem(kind, { minutes: Math.round(minutes), seed, injuries: heldAreas(a) }) || SP.zone2(Math.round(minutes), c);
}
/**
 * Desire-weighted specialties, applied after volume/joint regulation so set counts and patterns stay
 * exactly as validated: a Metcon main for conditioning-first weeks, myo-rep finishers for
 * hypertrophy-first isolation work, rest-pause for strength-first isolation work, and giant-set
 * groupings where a muscle-first day holds three free isolation moves. All volume-neutral.
 */
export function applyStyleSpecialties(program, a) {
  metconMain(program, a);
  goalMetcons(program, a, trainingPlan(a));
  intensifyAccessories(program, a);
  groupGiants(program, a);
}
/** Conditioning- or fat-loss-first weeks: the last cardio main becomes a metcon session (same
 *  minutes, same fatigue slot). Fat-loss-first with room earns the full chipper. */
function metconMain(program, a) {
  if (a.priorities[0] !== "conditioning" && a.priorities[0] !== "fatloss") return;
  const cardio = program.days.map((d, i) => ({ d, i })).filter(x => !x.d.session && (x.d.kind === "intervals" || x.d.kind === "zone2"));
  if (!cardio.length) return;
  const pick = [...cardio].reverse().find(x => x.d.kind === "intervals") || (cardio.length > 1 ? cardio[cardio.length - 1] : null);
  if (!pick) return;
  const at = pick.d.items.findIndex(it => it.kind === "intervals" || (it.kind === "cardio" && (it.minutes || 0) >= 10));
  if (at < 0) return;
  const minutes = Math.max(8, Math.min(20, Math.round(pick.d.items[at].minutes || 15)));
  const flavor = metconFlavor(a, minutes);
  const it = metconItem(flavor, { minutes, seed: pick.i, injuries: heldAreas(a) });
  if (!it) return;
  pick.d.items.splice(at, 1, it);
  pick.d.label = `Metcon: ${flavor === "emom" ? `EMOM ${it.rounds}` : flavor === "amrap" ? `AMRAP ${it.minutes}` : flavor === "chipper" ? "Chipper" : "Tabata"}`;
}
/**
 * A goal that asks for metcons (CrossFit, HYROX, DEKA, functional fitness) gets that many: interval days first, then easy cardio days
 * other than the long session, always leaving the long cardio day and at least one easy day when the goal wants cardio volume.
 */
function goalMetcons(program, a, plan) {
  if (!plan?.metconSessions) return;
  const made = program.days.filter(d => !d.session && /^Metcon/.test(d.label)).length;
  let need = Math.min(plan.metconSessions, 3) - made;
  const mains = program.days.map((d, i) => ({ d, i })).filter(x => !x.d.session && !/^Metcon/.test(x.d.label));
  const cands = [...mains.filter(x => x.d.kind === "intervals" || x.d.kind === "gentleIntervals"),
    ...mains.filter(x => x.d.kind === "zone2" && !x.d.longCardio).slice(0, Math.max(0, mains.filter(x => x.d.kind === "zone2").length - 1))];
  const gear = SP.makeCtx(program.config || {}).gear, flavors = ["amrap", "emom", "chipper"];
  for (const { d, i } of cands) {
    if (need <= 0) break;
    const at = d.items.findIndex(it => it.kind === "intervals" || (it.kind === "cardio" && (it.minutes || 0) >= 10));
    if (at < 0) continue;
    const minutes = Math.max(10, Math.min(24, Math.round(d.items[at].minutes || 15)));
    const flavor = flavors[(made + need) % flavors.length] === "chipper" && minutes < 18 ? "amrap" : flavors[(made + need) % flavors.length];
    const it = metconItem(flavor, { minutes, seed: i, injuries: heldAreas(a), moves: metconMovesFor(gear) });
    if (!it) continue;
    d.items.splice(at, 1, it);
    d.label = `Metcon: ${flavor === "emom" ? `EMOM ${it.rounds}` : flavor === "amrap" ? `AMRAP ${it.minutes}` : "Chipper"}`;
    need--;
  }
}
/** Hypertrophy-first final isolation moves become myo-reps; strength-first ones become rest-pause.
 *  Activation carries the top-end reps, mini-sets fill the remaining volume — same set counts, new stimulus. */
function intensifyAccessories(program, a) {
  const w = program.weights || weightsOf(a);
  const kind = a.priorityPercents
    ? (w.muscle >= 0.35 && w.muscle >= w.strength ? "myo" : w.strength >= 0.35 && w.strength > w.muscle ? "restpause" : null)
    : (a.priorities[0] === "muscle" ? "myo" : a.priorities[0] === "strength" ? "restpause" : null);
  // Both end in short sets to failure. At 55+ the program promises to stay 2 reps away from it, and a first-year lifter is still
  // learning the movement: both get plain sets.
  if (!kind || ageTier(a.age).minRir >= 2 || experienceFor(yearsOf(a)) === "Beginner") return;
  for (const d of program.days) {
    if (d.session || (d.kind !== "strength" && d.kind !== "mixed")) continue;
    const iso = d.items.map((it, i) => ({ it, i })).filter(x => x.it.kind === "lift" && !x.it.superset && !x.it.protocol && !SP.isCompound(x.it.pattern) && x.it.pattern !== "core");
    if (!iso.length) continue;
    const t = iso[iso.length - 1].it, hi = Math.max(3, parseInt(String(t.reps || "10").split("-").pop(), 10) || 10);
    const minis = Math.max(1, Math.min(kind === "restpause" ? 2 : 3, (t.sets || 3) - 1));
    Object.assign(t, kind === "myo"
      ? { protocol: "myo", activation: hi, miniSets: minis, miniReps: hi >= 10 ? 5 : 3 }
      : { protocol: "restpause", activation: hi, miniSets: minis, miniReps: Math.max(3, Math.round(hi / 2)) });
  }
}
/** Mini-sets never outnumber the rows: one row is the activation set, the rest are the minis. The time
 *  fit trims sets after intensifyAccessories counts them, so recount here (the plan preview, the workout rows
 *  and the set note all read the same numbers). */
export function normalizeIntensifiers(program) {
  for (const d of program?.days || []) for (const it of d.items || []) {
    if ((it.protocol !== "myo" && it.protocol !== "restpause") || it.kind !== "lift") continue;
    const cap = it.protocol === "restpause" ? 2 : 3, minis = Math.max(1, Math.min(cap, (it.sets || 3) - 1));
    it.miniSets = minis;
    if (it.protocol === "restpause") it.miniReps = Math.max(3, Math.round((it.activation ?? 10) / 2));
  }
}
/** Muscle-first days with three free isolation moves group the last three into a giant set (shared superset
 *  id, 60-second rests). Grouped moves are skipped by the accessory split, so the giant stays intact. */
function groupGiants(program, a) {
  const w = program.weights || weightsOf(a);
  if (a.priorityPercents ? !(w.muscle >= 0.35 && w.muscle >= w.strength) : a.priorities[0] !== "muscle") return;
  program.days.forEach((d, di) => {
    if (d.session || (d.kind !== "strength" && d.kind !== "mixed")) return;
    const iso = d.items.map((it, i) => ({ it, i }))
      .filter(x => x.it.kind === "lift" && !x.it.superset && !x.it.protocol && !SP.isCompound(x.it.pattern) && x.it.pattern !== "core");
    if (iso.length < 3) return;
    const gid = `g${di}`;
    iso.slice(-3).forEach(x => { x.it.superset = gid; });
  });
}
/** Sport-template finisher (WORLD_CLASS_GAPS Objective 7): replaces the generic power block when it fits. */
function sportFinisher(a, gear, room, held = heldAreas(a)) {
  if (a.sport === "court" && room >= 10 && !loadsHeld("Repeat Sprints", held)) return SP.item({ kind: "power", name: "Repeat Sprints: 15 s sprint / 45 s easy walk, 8 rounds (flat ground, walk the recoveries)", sets: 8, reps: "8x15s", minutes: 10, muscles: {} });
  if (a.sport === "mat" && room >= 5) {
    const name = [[gear.includes("dumbbell") || gear.includes("kettlebell"), "Grappling Finisher: Farmer's Carry 40 m + dead hang to failure, 3 rounds"],
      [gear.includes("gripTrainer"), "Grappling Finisher: Grip Trainer Squeezes 15/side + light wrist curls, 3 rounds"],
      [true, "Grappling Finisher: forearm plank 45 s + glute bridge hold 45 s, 3 rounds (isometric base)"]].find(([has, n]) => has && !loadsHeld(n, held))?.[1];
    if (name) return SP.item({ kind: "power", name, sets: 3, reps: "3 rounds", minutes: 6, muscles: {} });
  }
  return null;
}
/**
 * Everywhere the player must not be loaded right now: the injuries they ticked and the areas a pain log stops (pain-rules.mjs
 * stopAreas). Every picker below reads this one list. Until 8.0.0 the metcon, power, skill, Olympic and strongman pickers read the
 * ticked injuries only, so a severe knee pain logged an hour ago still got box jumps and lunge circuits.
 */
/** painKey()s of the lifts a resting joint keeps out of the program and of every swap list. */
export const restingKeys = rehab => RH.restingMoves(rehab, [...SP.CATALOG, { name: NEUTRAL_WRIST_PUSH, pattern: "hPush" }]).map(painKey);
export const heldAreas = a => [...new Set([...(a?.injuries || []), ...(a?.painAreas || [])])];
const loadsHeld = (name, held) => held.length > 0 && injuryFlags(name).some(f => held.includes(f));
/** Olympic lifts a goal asks for, as one technical block: heavy singles-to-triples, never past the barbell or the joints. */
const OLYMPIC_FLAGS = ["Low back", "Shoulder", "Wrist", "Knee", "Head", "Abdomen", "Chest"]; // Head: explosive max-effort lifting (migraines); abdomen and chest: no violent bracing or straining
/** Joints that are held out but have no rehab plan yet still get one gentle drill: pain area → the mobility-pool ROM areas near it. */
const REHAB_ROM = { Shoulder: ["shoulder"], Knee: ["ankle", "hip"], "Low back": ["hip", "tspine"], Hip: ["hip"], Neck: ["tspine", "shoulder"], Elbow: ["shoulder"], Wrist: [], Ankle: ["hip"], Head: [], Abdomen: ["tspine"], Chest: [] };
/**
 * What opens every lifting day for a sore joint, ahead of the day's programming: the player's rehab plan at its current stage
 * (rehab.mjs), or one gentle drill per held joint that has no plan. At most 40% of the session, never fewer than two moves of a plan.
 * Walks are left to the stand-alone rehab session.
 */
function rehabItems(a, c) {
  const held = heldAreas(a), planned = Object.entries(a.rehabPlans || {}).filter(([, p]) => !RH.isBlocked(p)), out = [];
  const blocked = Object.entries(a.rehabPlans || {}).filter(([, p]) => RH.isBlocked(p)).map(([area]) => area);
  let left = Math.max(6, a.sessionLength * 0.4);
  for (const m of RH.todaysMoves(Object.fromEntries(planned), c.gear, 5)) {
    if (/ min$/.test(m.dose) || (out.length >= 2 && m.minutes > left)) continue;
    left -= m.minutes; out.push(SP.item({ kind: "mobility", name: m.name, reps: m.dose, minutes: m.minutes, rehab: m.area }));
  }
  const taken = new Set();
  for (const area of held.filter(x => (REHAB_ROM[x] || []).length && !planned.some(([p]) => p === x) && !blocked.includes(x))) {
    if (out.length >= 5) break;
    const d = SP.MOBILITY_POOL.find(d => !taken.has(d.name) && (d.areas || []).some(r => REHAB_ROM[area].includes(r))
      && !injuryFlags(d.name).some(f => held.includes(f)) && (d.gear ? !disjoint(d.gear, c.gear) : true));
    if (d) { taken.add(d.name); out.push(SP.item({ kind: "mobility", name: d.name, reps: d.scheme, minutes: 2.5, rehab: area })); }
  }
  return out;
}
export const olympicBlocked = (gear, injuries) => (gear.includes("barbell") ? OLYMPIC_FLAGS.filter(f => injuries.includes(f)) : null);
function olympicBlock(plan, gear, injuries, k, room) {
  if (!plan?.olympic.length || olympicBlocked(gear, injuries)?.length !== 0 || room < 12) return null;
  const name = plan.olympic[k % plan.olympic.length];
  return SP.item({ kind: "power", name, sets: 5, reps: "2", minutes: 12, muscles: {}, olympic: true });
}
/** Strongman events (strongman.mjs) a goal or the player's styles ask for: one event per event day, the real implement or the
 *  closest substitute the gear allows, never an event whose joints are flagged. `used`: event names already in this week. */
function eventBlock(plan, gear, injuries, k, room, used) {
  if (!plan?.eventSessions || !plan.events?.length || room < 10) return null;
  const e = eventFor(plan.events, k, gear, injuries, used);
  if (!e || e.minutes > room) return null;
  return SP.item({ kind: "power", name: e.name, sets: e.sets, reps: e.reps, minutes: e.minutes, muscles: {}, event: e.event, ...(e.substitute ? { substitute: true } : {}) });
}
/** What each power move is done with. A ticked equipment list is taken literally; a preset ("Full Gym") has them all. */
const POWER_GEAR = { "Kettlebell Swings (explosive)": ["kettlebell"], "Low Box Jumps": ["plyoBox"], "Box Jumps": ["plyoBox"], "Medicine Ball Chest Pass": ["medicineBall", "slamBall"] };
function powerBlock(ctx) {
  const inj = heldAreas(ctx), listed = ctx.config?.gear?.length > 0;
  if (inj.includes("Chest")) return null; // chest pain: no power work at all, easy days only
  const have = n => !listed || !POWER_GEAR[n] || POWER_GEAR[n].some(g => ctx.gear.includes(g));
  const pick = names => [...names, "Standing Long Jump"].find(n => have(n) && !loadsHeld(n, inj));
  const make = name => SP.item({ kind: "power", name, sets: 3, reps: name === "Medicine Ball Chest Pass" ? "5" : name === "Kettlebell Swings (explosive)" ? "8" : "3", minutes: 4, muscles: {} });
  const name = (inj.includes("Knee") || inj.includes("Hip") || inj.includes("Head"))
    ? pick(["Medicine Ball Chest Pass"])
    : pick(ctx.gear.includes("kettlebell") && !inj.includes("Low back") ? ["Kettlebell Swings (explosive)", "Medicine Ball Chest Pass"] : [ctx.beginner ? "Low Box Jumps" : "Box Jumps", "Medicine Ball Chest Pass"]);
  return name ? make(name) : null;
}
const finite = v => typeof v === "number" && Number.isFinite(v);
/** Monday 00:00 (local) of the week holding `ms` (mirrors program-model weekStart; no import: it imports us). */
const weekStart = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };
const durationOf = it => (it.kind === "power" ? it.minutes : SP.duration(it));
export const minutesOf = s => s.items.reduce((a, it) => a + durationOf(it), 0);

/**
 * Builds a custom program from onboarding answers.
 * Returns { answers, weights, primaryGoal, experience, tier, targets, days:[{label, kind, items}], meso, audit }.
 */
export function generateProgram(answers, opts = {}) {
  // Preferences give way to the goal; safety limits (injuries, pain stops, equipment) never do. What changed is recorded on the
  // program (overrides, limits) for the banner on the Program page. The player's own saved answers are never touched.
  const norm = normalizeAnswers(answers), plan = trainingPlan(norm), overrides = [];
  // A joint in the last rehab stage trains again, only lighter (program-model.mjs prescribeSets eases it back in),
  // so it is no longer kept out here. The saved answers keep the injury and its plan.
  const back = RH.returningAreas(norm.rehab);
  let use = answers;
  if (back.length || Object.keys(norm.rehab).length) {
    use = { ...(use === answers ? norm : use), injuries: (use.injuries || norm.injuries).filter(x => !back.includes(x)) };
  }
  if (plan?.goalId) { // a goal can override days and the daily limit; the player's own styles never do
    const name = goalById(norm.pursuitGoal.id).name, o = {};
    if (norm.scheduleMode !== "rolling" && plan.idealDays > norm.daysPerWeek) {
      const now = Math.min(7, plan.idealDays), have = norm.weekdays.length === norm.daysPerWeek ? [...norm.weekdays] : [];
      if (have.length) for (const d of SP.WEEK_ORDER) if (have.length < now && !have.includes(d)) have.push(d);
      o.daysPerWeek = now; o.weekdays = have.length ? SP.WEEK_ORDER.filter(d => have.includes(d)) : [];
      overrides.push({ key: "daysPerWeek", was: norm.daysPerWeek, now, text: `Training days: ${norm.daysPerWeek} → ${now}. ${name} needs about ${plan.idealDays} days a week.` });
    }
    const longMin = Math.min(plan.longestMinutes || 0, 120);
    if (norm.dailyMinutes && longMin > norm.dailyMinutes) overrides.push({ key: "dailyMinutes", was: norm.dailyMinutes, now: longMin, text: `Daily time limit: ${norm.dailyMinutes} → ${longMin} minutes on your long cardio day. ${name} asks for a longest session near ${plan.longestMinutes} minutes.` });
    if (Object.keys(o).length) use = { ...norm, ...o };
  }
  const program = generateCore(use, { ...opts, avoid: [...(opts.avoid || []), ...restingKeys(norm.rehab)], rehab: norm.rehab });
  if (Object.keys(norm.rehab).length) program.rehab = norm.rehab;
  if (back.length) program.requested = { injuries: norm.injuries, rehab: norm.rehab }; // the saved answers keep the injury and its plan
  if (plan) {
    program.overrides = overrides; program.limits = goalLimits(program);
    // What the player chose, for the settings the goal overrode: installProgram saves these as the player's answers, so stepping
    // down a level or changing goal brings their own settings back.
    if (overrides.some(o => o.key === "daysPerWeek")) program.requested = { ...(program.requested || {}), daysPerWeek: norm.daysPerWeek, weekdays: norm.weekdays };
  }
  return program;
}
function generateCore(answers, { calibration, zone2, avoid = [], painAreas = [], rehab = {}, fatigue = null } = {}) {
  // avoid: painKey()s of movements the player must not get (pain "stop" flags). normalizeAnswers drops unknown keys, so it is attached here.
  // painAreas: the areas those stops cover — warm-ups route around them and add extra prep instead of just skipping lifts.
  const activeFatigue = fatigue && !fatigue.empty ? fatigue : null;
  const a = { ...normalizeAnswers(answers), avoid: [...avoid], painAreas: [...painAreas], rehabPlans: rehab }, w = weightsOf(a), floors = lapTargets(volumeTargets(a, w, calibration, activeFatigue), a);
  // Session length is worked out, not asked: start from the experience/days estimate and, if the week can't deliver
  // its weekly set floors in that time, add 5 minutes at a time up to the main session's ceiling (the daily limit minus
  // the extra sessions' share, or an experience maximum). The shortest length that delivers what the ceiling would wins.
  const deficit = p => { const v = weeklySets(p); return SP.MUSCLE_GROUPS.reduce((s, g) => s + Math.max(0, floors[g].lo - v[g]), 0); };
  const build = (len, how) => buildProgram(len == null ? a : { ...a, sessionLength: len }, w, calibration, zone2, { ...how, fatigue: activeFatigue });
  // A week that still leaves a muscle group a set or more under its weekly minimum is built again: first with the minutes the
  // day's other sessions left unused, then arranged around the minimums (see fitVolume). A week that already delivers its
  // minimums is never touched by either, so nobody's program is rearranged to fix what was not short.
  const short = p => { const v = weeklySets(p); v.Core += coreDrillSets(p); return SP.MUSCLE_GROUPS.some(g => p.targets[g].lo - v[g] >= 0.99); };
  // Better: the worst-served group is less far, as a share of its minimum, from that minimum; then less is missing in all.
  const worst = p => { const v = weeklySets(p); return Math.max(0, ...SP.MUSCLE_GROUPS.filter(g => floors[g].lo > 0).map(g => (floors[g].lo - v[g]) / floors[g].lo)); };
  const better = (q, p) => (Math.abs(worst(q) - worst(p)) > 0.01 ? worst(q) < worst(p) : deficit(q) < deficit(p) - 0.01);
  const settle = (p, len, steps = [{ reclaim: true }, { reclaim: true, force: true }]) => {
    for (const how of steps) { if (!short(p)) break; const q = build(len, how); if (better(q, p)) p = q; }
    return p;
  };
  if (!a.sessionLengthAuto) return settle(build(null), null); // old save: its fixed main-session length
  const top = mainCeiling(a), start = Math.min(a.sessionLength, top);
  // Full sessions were asked for: the longest main session, and what the rest of the day leaves free goes to it as well.
  if (["maxTime", "allOut", "maxTraining"].includes(a.intensity)) return settle(build(top, { reclaim: true }), top, [{ reclaim: true, force: true }]);
  let p = build(start);
  if (start >= top || deficit(p) <= 0.5) return settle(p, start);
  const best = build(top), goal = deficit(best) + 0.5;
  for (let len = start; len < top && deficit(p) > goal; len += 5) p = build(len);
  if (deficit(p) > goal) p = best;
  let q = settle(p, p.answers.sessionLength);
  if (short(q) && p !== best) { const r = settle(best, top); if (better(r, q)) q = r; }
  return q;
}
function buildProgram(a, w, calibration, zone2, { reclaim: useDay = false, force = false, fatigue = null } = {}) {
  const tier = ageTier(a.age), sx = sexFactors(a.sex);
  const cfg = plannerConfig(a, w), stored = { ...cfg };
  cfg.flagsFor = injuryFlags; // drills and warm-ups too (audit E3); kept out of the saved program (functions don't serialise)
  if (fatigue && !fatigue.empty) cfg.fatigue = fatigue; // opt-in in-depth training limiters guide exercise picks
  const { slots: all } = SP.slots(a.scheduleMode === "rolling" ? { scheduleMode: "rolling", daysOn: a.daysOn, daysOff: a.daysOff }
    : { scheduleMode: "weekly", daysPerWeek: a.daysPerWeek, weekdays: trainingDays(a) });
  const week = all.filter(s => s.cycle === 0);
  // Candidates from the Swift goal templates of every ranked priority; the one that best fits the priority mix wins, with a small penalty per rank so the top goal still leads.
  const plan = trainingPlan(a), target = mixFor(plan, mixTargets(w));
  let best = null, bestFit = Infinity;
  const tied = [];
  // Muscle or strength first on a 4-day week: all four days lift (an upper/lower split) unless the Swift beginner caps say fewer.
  const allLift = a.daysPerWeek === 4 && ["muscle", "strength"].includes(a.priorities[0]);
  for (const id of a.priorities) {
    const goal = PRIORITIES.find(p => p.id === id).goal;
    const c = SP.makeCtx({ ...cfg, goal });
    for (const cand of SP.candidates(c, week, 7)) {
      const lifting = cand.filter(s => s.kind === "strength").length;
      const fit = candidateFit(cand, target) + (a.priorityPercents ? 0.15 * (1 - (w[id] || 0)) : 0.1 * a.priorities.indexOf(id)) - (allLift && lifting === cand.length ? 1 : 0);
      if (fit < bestFit - 1e-9) { bestFit = fit; best = cand; tied.length = 0; tied.push(cand); }
      else if (Math.abs(fit - bestFit) <= 1e-9) tied.push(cand);
    }
  }
  // Several weeks hold the same share of lifting, cardio and mobility: the one whose split trains each muscle as often as this
  // lifter's training age calls for, with the rest it needs in between, is the week (splitCost).
  if (tied.length > 1) {
    const lapDays = a.scheduleMode === "rolling" ? a.daysOn + a.daysOff : 7, who = { years: yearsOf(a), age: a.age };
    let low = Infinity;
    for (const cand of tied) { const cost = splitCost(placeWeek(cand, week), week, lapDays, who); if (cost < low - 1e-9) { low = cost; best = cand; } }
  }
  // Undulating intensities by priority weight on the strength sessions.
  const strengthIdx = best.map((s, i) => (s.kind === "strength" || s.kind === "mixed" ? i : -1)).filter(i => i >= 0);
  const mix = intensityMix(w, strengthIdx.length, a.priorities);
  strengthIdx.forEach((i, k) => { best[i] = { ...best[i], intensity: mix[k] || best[i].intensity }; });
  // Focus areas (Daniel, 2026-12-19): explosive power turns a strength day heavy, lactate power
  // turns one into a circuit (placement decides which weekday; with one strength day, power wins).
  // Goal mix is untouched otherwise.
  const sys = new Set(a.focusAreas || []);
  if (strengthIdx.length && (sys.has("phosphagen") || sys.has("glycolytic"))) {
    if (sys.has("phosphagen")) best[strengthIdx[0]] = { ...best[strengthIdx[0]], intensity: "heavy" };
    const last = strengthIdx.at(-1);
    if (sys.has("glycolytic") && (last !== strengthIdx[0] || !sys.has("phosphagen"))) best[last] = { ...best[last], intensity: "circuit" };
  }
  // A cardio-led goal that names barbell lifts (a runner's squat, a Hyrox athlete's deadlift) lifts them heavy: its strength
  // days are not endurance circuits, which would also rule those lifts out of the session (the engine keeps heavy lifts off endurance days).
  if (plan?.enduranceLed && plan.featured.length && !tier.jointSafe) for (const i of strengthIdx) if (best[i].kind === "strength") best[i] = { ...best[i], intensity: "heavy" };
  const specs = SP.assignVariants(placeWeek(best, week));
  // Priority blocks bolted onto lifting days; their minutes come off the lifts. Mobility has no standalone
  // sessions, so ranked mobility scales its in-session block instead; older or sore players still get the
  // joint-care repeat limits, ROM-steered drills and rest-day mobility. (Never force minutes the player
  // deprioritized: the weekly set floors are the harder guarantee.)
  const mobMin = w.mobility >= 0.12 ? mobilityMinutes(w) : 0;
  // Conditioning or fat loss holding a real share of the ranking on its own (rank 4 or higher) earns a finisher on lifting days.
  const condMin = Math.max(w.conditioning, w.fatloss) >= 0.08 ? Math.round(clamp(Math.max(w.conditioning, w.fatloss) * 20, 6, 15)) : 0;
  const power = w.sport >= 0.08;
  // The goal's long session: its longest cardio benchmark, in one zone 2 day, never past the player's own daily limit (or 2 hours).
  const longMin = plan?.longestMinutes > a.sessionLength ? Math.min(plan.longestMinutes, 120) : 0; // the goal overrides a daily limit on this one day (recorded in program.overrides)
  const longIdx = longMin > a.sessionLength ? specs.map(s => s.kind).lastIndexOf("zone2") : -1;
  const held = heldAreas(a);
  let prevNames = new Set(), liftDay = 0, olympicDone = 0, eventsDone = 0;
  const eventNames = new Set(), eventCap = Math.min(plan?.eventSessions || 0, 3); // strongman event days this week (at most 3)
  const around = CM.daysAround(specs, week); // which days have heavy leg training next to them, and how many cardio days came before (cardio-modality.mjs)
  const weekUse = J.newWeekUse(jointOpts(cfg)); // shared across the week's builds: weekly joint repeat limits
  const days = specs.map((spec, i) => {
    const lifting = spec.kind === "strength" || spec.kind === "mixed";
    // Add-on blocks never take more than 30% of a lifting session, and a session under half an hour has none: it is a warm-up
    // and its lifts, so the lifts are not cut to single sets to make room for six minutes of something else.
    const room = a.sessionLength >= 30 ? Math.floor(a.sessionLength * 0.3) : 0;
    // A lifting-and-cardio day under 45 minutes already splits its time two ways: no power block there, and skill practice only when the goal asks for it.
    const split = spec.kind === "mixed" && a.sessionLength < 45;
    let mob = lifting ? mobMin : 0, cond = lifting && spec.kind === "strength" ? condMin : 0, pow = lifting && power && !a.sport && room >= 8 && !split;
    // Gymnastics: once the player has told us which skills they have, every lifting day practises the next progression.
    const skill = lifting && (split ? plan?.skills.length : a.skillsAnswered || plan?.skills.length) && room >= 8 ? GY.skillDrill(a.skills, SP.makeCtx(cfg).gear, held, liftDay++, plan?.skills || []) : null;
    if (skill) { mob = Math.max(0, mob - 4); if (a.sessionLength < 45) pow = false; } // under 45 minutes the skill practice is the day's power work
    // The goal's Olympic lifts (clean and jerk, snatch) open the first two lifting days as technical power work, when the barbell and the joints allow.
    const oly = lifting && spec.kind === "strength" && olympicDone < 2 ? olympicBlock(plan, SP.makeCtx(cfg).gear, held, olympicDone, room - mob - cond) : null;
    if (oly) { olympicDone++; mob = Math.max(0, mob - 4); pow = false; } // the Olympic block is the day's power work
    // Strongman events open lifting days (after any Olympic block), one event a day, up to the goal's event sessions.
    const evt = lifting && eventsDone < eventCap ? eventBlock(plan, SP.makeCtx(cfg).gear, held, eventsDone, room - mob - cond - (oly ? oly.minutes : 0), eventNames) : null;
    if (evt) { eventsDone++; eventNames.add(evt.name); mob = Math.max(0, mob - 4); pow = false; } // the event is the day's power work
    while (mob + cond + (pow ? 4 : 0) > room && (mob > 5 || cond > 6)) { if (cond > 6 && cond >= mob) cond--; else mob--; }
    if (mob + cond + (pow ? 4 : 0) > room) { if (w.mobility >= w.conditioning + w.fatloss) cond = 0; else mob = 0; }
    if (mob + cond + (pow ? 4 : 0) > room) mob = cond = 0;
    let sport = lifting && spec.kind === "strength" ? sportFinisher(a, SP.makeCtx(cfg).gear, room - mob - cond - (skill ? 4 : 0)) : null;
    if (sport && mob + cond + (pow ? 4 : 0) + sport.minutes > room) sport = null; // priority blocks win when time is tight
    const rehab = rehabItems(a, SP.makeCtx({ ...cfg }));
    const rehabMin = rehab.reduce((s, it) => s + (it.minutes || 0), 0);
    mob = Math.max(0, mob - rehabMin); // rehab opens the day, so the closing mobility block shrinks to hold the time budget
    const extra = mob + cond + (pow ? 4 : 0) + (skill ? 4 : 0) + (oly ? oly.minutes : 0) + (evt ? evt.minutes : 0) + (sport ? sport.minutes : 0) + rehabMin;
    // A paired session plans its lifts for the minutes that are really left after the day's other blocks (never under 15).
    const c = SP.makeCtx({ ...cfg, sessionLength: i === longIdx ? longMin : Math.max(cfg.paired ? 15 : 20, a.sessionLength - extra), ...(i === longIdx ? { longCardio: true } : {}), ...(cfg.paired && lifting && rehabMin > 0 ? { rehabOpens: true } : {}), weekUse, modalityDay: around[i] });
    J.startDay(weekUse);
    c.cut = []; // lifts the session builder picked and then left out to fit the minutes (the decision trail, settleTrail)
    const s = SP.build(spec, c, prevNames);
    let items = s.items;
    if (rehab.length && items.some(it => it.kind === "lift")) items = rehab.concat(items); // rehab opens every lifting day: it outranks the goal, so it is never trimmed or goal-fitted
    if (lifting) {
      const used = new Set(items.map(it => it.name));
      if (pow) { const pb = powerBlock(c); if (pb) { const at = items.findIndex(it => it.kind === "lift"); items.splice(at < 0 ? items.length : at, 0, pb); } }
      if (sport) { const at = items.findIndex(it => it.kind === "lift"); items.splice(at < 0 ? items.length : at, 0, sport); }
      if (skill) { const at = items.findIndex(it => it.kind === "lift"); items.splice(at < 0 ? items.length : at, 0, SP.item({ kind: "power", name: skill.name, sets: skill.sets, reps: skill.reps, minutes: 4, muscles: {}, skill: skill.skill })); }
      if (evt) { const at = items.findIndex(it => it.kind === "lift"); items.splice(at < 0 ? items.length : at, 0, evt); }
      if (oly) { const at = items.findIndex(it => it.kind === "lift"); items.splice(at < 0 ? items.length : at, 0, oly); }
      if (cond) items.push(buildFinisher(a, w, c, cond, i));
      if (mob) items = items.concat(SP.drills(mob, tier.balance || w.longevity >= 0.2, false, spec.variant * 3 + 1, c, used, false, true)); // closes the day: one set each
    }
    if (sx.isoRepBonus) for (const it of items) if (it.kind === "lift" && !SP.isCompound(it.pattern)) it.reps = bumpReps(it.reps, sx.isoRepBonus);
    // Elbow: arm isolation stays light (12-20 reps), the tendon-friendly end of the hypertrophy range.
    if (held.includes("Elbow")) for (const it of items) if (it.kind === "lift" && (it.pattern === "biceps" || it.pattern === "triceps")) it.reps = "12-20";
    prevNames = new Set(items.filter(it => it.kind === "lift").map(it => it.name));
    return { id: newId(), label: s.label, weekday: week[i]?.label.split(" · ")[0], day: week[i]?.day, kind: spec.kind, intensity: spec.intensity, fatigue: SP.specFatigue(spec), ...(specGroups(spec).length ? { groups: specGroups(spec) } : {}), ...(i === longIdx ? { longCardio: longMin } : {}), ...(c.cut.length ? { cut: c.cut } : {}), items };
  });
  addNeutralWristPush(days, a);
  ensureFrequency(days, a, cfg);
  ensureRearDelt(days, a, cfg);
  const targets = timeScaled(lapTargets(volumeTargets(a, w, calibration, fatigue), a), days, a.sessionLength);
  const zFull = zone2Minutes(a, w, zone2?.delta || 0);
  const program = { version: 2, source: "generated", answers: a, weights: w, primaryGoal: cfg.goal, experience: cfg.experience, tier: tier.id, targets, dayLimits: dayLimits(a), days, config: stored, calibration: calibration || null, zone2: zone2?.delta ? { minutes: zFull, meanEffort: zone2.meanEffort, sessions: zone2.sessions } : null };
  // With a daily limit and several sessions a day the minimums are settled once the day's other sessions are known (reclaim).
  const late = !!a.dailyMinutes && a.sessionsPerDay > 1;
  fitVolume(program, { force: force && !late });
  tidy(program);
  capDays(program);
  regulateRepeats(program);
  applyStyleSpecialties(program, a);
  clearHeld(program.days, held, SP.makeCtx(cfg));
  consolidate(program);
  tidyDays(program.days, SP.makeCtx(cfg));
  // Main sessions fit their minutes (hard with a daily limit); with a limit every mesocycle week is held to it too.
  const fit = d => { const len = Math.max(a.sessionLength, d.longCardio || 0); SP.settlePairs(d.items); fitTime(d, len + slackOf(a), program); if (a.dailyMinutes) d.cap = len; };
  for (const d of program.days) fit(d);
  consolidate(program); // the time fit may have left a lift on one set
  for (const d of program.days) if (SP.settlePairs(d.items)) fit(d); // a lift that lost its partner rests in full again, which takes minutes
  normalizeIntensifiers(program); // the time fit may have trimmed a set after the mini-sets were counted: the note must match the rows
  program.meso = buildMesocycle(a, w);
  // With one or two sets of everything there are no sets to halve: the lighter week is lighter weights, and it says so.
  const setsIn = list => list.reduce((n, d) => n + d.items.reduce((m, it) => m + (it.kind === "lift" ? it.sets : 0), 0), 0), rest = program.meso.phases.find(p => p.name === "Deload");
  if (setsIn(weekForMeso(program, program.meso.loadingWeeks + 1)) > setsIn(program.days) * 0.7) Object.assign(rest, { repRange: "same sets, lighter", focus: "The same sets with lighter weights, 4 reps in reserve: let fatigue clear before the next cycle." });
  program.audit = auditProgram(program);
  if (a.sessionsPerDay > 1) {
    program.days = withSecondSessions(program.days, a, w, cfg, tier, program.zone2?.minutes ?? null);
    if (late && (useDay || force) && reclaim(program, { force })) program.audit = auditProgram(auditView(program));
    // The second sessions add cardio, so the goal's gaps are measured again with them in.
    if (a.pursuitGoal) program.audit.deficiencies = [...program.audit.deficiencies.filter(x => !x.startsWith("Goal:")), ...goalGaps(program)];
  }
  capVeteranFrequency(program); // last: veterans keep two hard days a muscle, the rest turns light
  settleTrail(program);
  return program;
}
/**
 * The decision trail as it is kept with the program. A day's `cut` holds the lifts that were picked for it and then left
 * out to fit its minutes: at most four names, none of them a lift that the day (any of its sessions) still holds. A lift's
 * `over` (smart-planner.mjs passedOver) is dropped when the lift it names is back in the same day.
 */
export function settleTrail(program) {
  for (const group of dayGroups(program.days)) {
    const held = new Set(group.flatMap(d => d.items.map(it => it.name)));
    for (const d of group) {
      const cut = [...new Set(d.cut || [])].filter(n => !held.has(n)).slice(0, 4);
      if (cut.length) d.cut = cut; else delete d.cut;
      for (const it of d.items) if (it.over) { it.over = it.over.filter(([n]) => !n || !held.has(n)); if (!it.over.length) { delete it.over; delete it.standIn; } }
    }
  }
  return program;
}
/**
 * With a daily time limit, minutes that a day planned for and then did not use go back to its lifting. Splitting accessories
 * into a second session moves work, it does not add any, and a cardio session that found no day to sit on leaves its reserved
 * minutes empty: a player with 90 minutes a day was handed 70. The main session grows back into that time: for a player who
 * asked for full sessions, up to everything they asked for; for everyone else, only as far as the weekly minimums need.
 * The day's sessions together never pass the limit, in any week of the block. Without a limit nothing is reclaimed: two
 * sessions a day hold exactly the work of one.
 */
export function reclaim(program, { force = false } = {}) {
  const a = program.answers, days = program.days;
  if (!a.dailyMinutes) return false;
  const ctx = SP.makeCtx({ ...program.config, flagsFor: injuryFlags });
  const groups = []; // a main session and the extra sessions of the same day
  for (const d of days) { if (d.session == null || !groups.length) groups.push([d]); else groups.at(-1).push(d); }
  const mins = d => Math.ceil(minutesOf(d) - 1e-9), held = d => Math.max(d.cap || 0, mins(d)); // an extra session may grow back to its cap in a later week
  const others = d => groups.find(g => g.includes(d)).filter(x => x !== d).reduce((n, x) => n + held(x), 0);
  const main = d => d.session == null && ["strength", "mixed"].includes(d.kind);
  const shape = () => JSON.stringify(days.map(d => d.items.map(it => [it.name, it.sets])));
  const before = shape();
  // What the rest of the day leaves the main session, and never more than two hours of it.
  const left = d => Math.min(a.dailyMinutes - others(d), SESSION_MAX_MINUTES);
  fitVolume(program, { roomOf: d => (main(d) ? left(d) : minutesOf(d)), force, floorsOnly: !["maxTime", "allOut", "maxTraining"].includes(a.intensity) });
  if (shape() === before) return false;
  tidy(program); capDays(program); regulateRepeats(program); capVeteranFrequency(program); clearHeld(days, heldAreas(a), ctx); consolidate(program, d => (main(d) ? left(d) : minutesOf(d))); tidyDays(days.filter(main), ctx);
  // An accessory session whose lifts all went back into the main session is not left behind as an empty block.
  for (let i = days.length - 1; i >= 0; i--) if (days[i].kind === "accessory" && !days[i].items.some(it => it.kind === "lift")) { for (const g of groups) { const k = g.indexOf(days[i]); if (k >= 0) g.splice(k, 1); } days.splice(i, 1); }
  // The main session's cap is what the rest of the day leaves it, so later weeks of the block stay inside the limit too.
  for (const d of days) if (main(d)) { fitTime(d, left(d), program); d.cap = Math.min(left(d), Math.max(d.cap || 0, mins(d))); }
  consolidate(program, d => (main(d) ? left(d) : minutesOf(d)));
  return true;
}
/** The program as the audit reads it: each day's accessory session counted with its main session, cardio extras left out. */
function auditView(program) {
  const out = [];
  for (const d of program.days) {
    if (d.session == null || !out.length) out.push({ ...d, items: [...d.items] });
    else if (d.kind === "accessory") out.at(-1).items.push(...d.items);
  }
  return { ...program, days: out };
}
/**
 * How a session reads once every step above has had its turn: big lifts before small ones, no drill or cardio block listed twice, and
 * a warm-up that builds up to a lift the session really has.
 */
export function tidyDays(days, ctx) {
  // A called-out focus muscle trains first, while it is fresh (priority principle); otherwise big lifts before
  // small ones. Core and carries still close the day.
  const focus = new Set(Array.isArray(ctx?.config?.focusAreas) ? ctx.config.focusAreas : []);
  const hitsFocus = it => { const top = Object.entries(it.muscles || {}).sort((a, b) => b[1] - a[1])[0]; return !!top && (top[1] || 0) >= 0.5 && focus.has(top[0]); }; // serves a focus muscle most, even a curl variant
  const PREP = /^((?:Warm-up: )?(?:Ramp-up Sets for|Practice Set of) )(.+?)( \(.*)?$/, rank = it => (["core", "carry"].includes(it.pattern) ? 3 : hitsFocus(it) ? 0 : SP.isCompound(it.pattern) ? 1 : 2);
  for (const d of days) {
    // Pairs stay together: groups sort by their most important member, so a focus lift's superset still trains first.
    const at = d.items.map((it, i) => (it.kind === "lift" ? i : -1)).filter(i => i >= 0);
    const groups = SP.pairGroups(at.map(i => d.items[i]));
    groups.sort((a, b) => Math.min(...a.map(rank)) - Math.min(...b.map(rank)));
    const sorted = groups.flat();
    at.forEach((i, k) => { d.items[i] = sorted[k]; });
    const seen = new Map();
    d.items = d.items.filter(it => {
      if (it.kind === "lift" || it.kind === "power") return true;
      const had = seen.get(it.name);
      if (!had) { seen.set(it.name, it); return true; }
      if (it.kind === "cardio" && had.kind === "cardio") { had.minutes = (had.minutes || 0) + (it.minutes || 0); if (it.aerobic) had.aerobic = (had.aerobic || 0) + it.aerobic; }
      return false;
    });
    const lifts = d.items.filter(it => it.kind === "lift");
    d.items = d.items.filter(it => {
      const m = it.kind === "warmup" && PREP.exec(it.name);
      if (!m || lifts.some(x => x.name === m[2])) return true;
      const main = lifts.find(x => SP.isCompound(x.pattern) && SP.isLoadable(x, ctx));
      if (!main || d.items.some(x => x !== it && x.name.includes(main.name) && x.kind === "warmup")) return false;
      it.name = `${m[1]}${main.name}${m[3] || ""}`;
      return true;
    });
  }
  return days;
}
/**
 * The last word on injuries and pain: whatever the pickers above chose, nothing that loads a held area leaves the generator. Hard
 * conditioning becomes the same minutes of easy Zone 2; anything else is dropped.
 */
export function clearHeld(days, held, ctx) {
  if (!held.length) return days;
  const bad = it => [it.name, ...(it.movements || []).map(m => m.name)].some(n => loadsHeld(n, held));
  for (const d of days) d.items = d.items.flatMap(it => {
    if (!bad(it)) return [it];
    if (!["metcon", "intervals", "cardio"].includes(it.kind)) return [];
    const easy = SP.zone2(Math.max(5, Math.round(it.minutes || 10)), ctx);
    return bad(easy) ? [] : [easy];
  });
  return days;
}
/** Floors scale down when the week has less lifting time than a 3 x 60 min week (time is a hard limit; the cap never moves). */
export function timeScaled(targets, days, len) {
  const liftDays = days.filter(d => d.kind === "strength").length + 0.5 * days.filter(d => d.kind === "mixed").length;
  const factor = Math.min(1, liftDays * Math.max(10, len - 15) / (3 * 45));
  if (factor >= 1) return targets;
  return Object.fromEntries(Object.entries(targets).map(([g, t]) => [g, { ...t, lo: r1(t.lo * factor), timeLimited: true }]));
}
/** Web-only guard (no Swift equivalent): a wrist injury with bodyweight-only gear leaves the planner no horizontal push
 *  (every push-up is wrist-flagged), so chest and triceps got zero sets and push:pull went 0:N. Add neutral-wrist push-ups
 *  (fists or handles keep the wrist straight) to the lifting days that have no push. */
export const NEUTRAL_WRIST_PUSH = "Neutral-Wrist Push-ups (on fists or push-up handles)";
function addNeutralWristPush(days, a) {
  const held = heldAreas(a), move = { name: NEUTRAL_WRIST_PUSH, pattern: "hPush" };
  if (!held.includes("Wrist") || loadsHeld(NEUTRAL_WRIST_PUSH, held) || (a.avoid || []).includes(painKey(NEUTRAL_WRIST_PUSH))) return; // straight wrists do not help a hurt chest, abdomen or elbow
  const lifting = days.filter(d => d.kind === "strength" || d.kind === "mixed");
  if (!lifting.length || lifting.some(d => d.items.some(it => it.kind === "lift" && PUSH.has(it.pattern)))) return;
  for (const d of lifting.slice(0, J.weeklyLimit(move, jointOpts({ jointCare: true })))) {
    const at = d.items.map(it => it.kind === "lift").lastIndexOf(true);
    d.items.splice(at + 1, 0, SP.item({ kind: "lift", name: NEUTRAL_WRIST_PUSH, sets: 3, reps: ageTier(a.age).jointSafe ? "8-15" : "6-15", pattern: "hPush", muscles: { Chest: 1, Triceps: 0.5, Shoulders: 0.5 }, perSet: 2.75, gear: ["bodyweight"] }));
  }
}
/** Major groups get at least two lifting days a week whenever there are 3+ lifting days (audit E4). The movement is
 *  picked by the planner (priority-, age- and injury-aware); room is made by trimming the day's biggest accessory. */
const FREQ_PATTERNS = { Quads: ["squat", "lunge", "quadIso"], Hamstrings: ["hinge", "hamIso", "glute"], Glutes: ["glute", "hinge", "lunge"],
  Back: ["hPull", "vPull"], Chest: ["hPush", "chestIso"], Shoulders: ["vPush", "lateral"] };
const LOWER_GROUPS = new Set(["Quads", "Hamstrings", "Glutes"]);
function ensureFrequency(days, a, cfg) {
  const ctx = SP.makeCtx(cfg), len = a.sessionLength, SLACK = slackOf(a);
  const lifting = days.filter(d => d.kind === "strength" || d.kind === "mixed");
  if (lifting.length < 3) return;
  // A pass of a days-on, days-off schedule can be shorter than a week: once a pass every four days is already near twice a week.
  const perWeek = a.scheduleMode === "rolling" ? 7 / (a.daysOn + a.daysOff) : 1;
  for (const g of SP.MAJOR_GROUPS) {
    const hits = () => lifting.filter(d => d.items.some(it => it.kind === "lift" && (it.muscles[g] || 0) >= 0.5));
    for (let guard = 0; guard < 3 && hits().length < 2 && hits().length * perWeek < 1.7; guard++) {
      // A day without the group whose template already trains that half of the body.
      const ok = d => !hits().includes(d) && (LOWER_GROUPS.has(g) ? d.fatigue[1] >= 2 : d.fatigue[0] >= 2);
      const day = lifting.filter(ok).sort((x, y) => minutesOf(x) - minutesOf(y))[0];
      if (!day) break;
      const used = new Set(day.items.map(it => it.name));
      let m = null;
      ctx.weekUse = J.useFrom(lifting, jointOpts(cfg), day);
      const find = () => { for (const p of FREQ_PATTERNS[g]) { const c = SP.pick(p, 1, ctx, day.intensity || "general", used); if (c && (c.muscles[g] || 0) >= 0.5) return c; } return null; };
      m = find();
      // Nothing left the joints' weekly limits allow: the one lift that fits may take a second day (joints.mjs withSpare).
      const again = !m && (ctx.weekUse = J.withSpare(ctx.weekUse), m = find(), !!m);
      if (!m) break;
      const it = SP.makeItem(m, 2, day.intensity || "general", ctx);
      if (again) it.again = true;
      for (let k = 0; k < 6 && minutesOf(day) + SP.duration(it) > len + SLACK; k++) {
        const big = day.items.filter(x => x.kind === "lift" && !x.essential && x.sets > 2).sort((x, y) => y.sets - x.sets)[0]
          || day.items.filter(x => x.kind === "lift" && x.sets > 3).sort((x, y) => y.sets - x.sets)[0];
        if (!big) break;
        big.sets--;
      }
      if (minutesOf(day) + SP.duration(it) > len + SLACK) {
        // Still full: an isolation accessory gives way, as long as no major group drops under two days a week.
        const freq = (gg, without) => lifting.filter(d => d.items.some(x => x !== without && x.kind === "lift" && (x.muscles[gg] || 0) >= 0.5)).length;
        const drop = day.items.filter(x => x.kind === "lift" && !x.essential && !SP.isCompound(x.pattern) && x.name !== NEUTRAL_WRIST_PUSH
          && SP.MAJOR_GROUPS.every(gg => (x.muscles[gg] || 0) < 0.5 || freq(gg, x) >= Math.min(2, freq(gg, null)))).at(-1);
        if (!drop) break;
        day.items.splice(day.items.indexOf(drop), 1);
        if (minutesOf(day) + SP.duration(it) > len + SLACK) break;
      }
      const at = day.items.map(x => x.kind === "lift").lastIndexOf(true);
      day.items.splice(at + 1, 0, it);
    }
  }
}
/** Traps and rear delts get one direct slot a week: the rear-delt pattern sits last in upper-day templates,
 *  so short days cut it every time and a hypertrophy week can end up with no direct trap work at all.
 *  One shrug or face-pull joins the upper-body day with the most room, making space the same way ensureFrequency does. */
function ensureRearDelt(days, a, cfg) {
  const lifting = days.filter(d => d.kind === "strength" || d.kind === "mixed");
  if (lifting.length < 3) return;
  if (lifting.some(d => d.items.some(it => it.kind === "lift" && it.pattern === "rearDelt"))) return;
  const UPPER = new Set(["hPush", "hPull", "vPush", "vPull", "lateral", "chestIso", "biceps", "triceps"]);
  const upperDays = lifting.filter(d => d.items.some(it => it.kind === "lift" && UPPER.has(it.pattern)));
  const day = (upperDays.length ? upperDays : lifting).sort((x, y) => minutesOf(x) - minutesOf(y))[0];
  if (!day) return;
  const ctx = SP.makeCtx(cfg), len = a.sessionLength, SLACK = slackOf(a);
  const used = new Set(day.items.map(it => it.name));
  ctx.weekUse = J.useFrom(lifting, jointOpts(cfg), day);
  const m = SP.pick("rearDelt", 1, ctx, day.intensity || "general", used);
  if (!m) return;
  const it = SP.makeItem(m, 2, day.intensity || "general", ctx);
  for (let k = 0; k < 6 && minutesOf(day) + SP.duration(it) > len + SLACK; k++) {
    const big = day.items.filter(x => x.kind === "lift" && !x.essential && x.sets > 2).sort((x, y) => y.sets - x.sets)[0];
    if (!big) break;
    big.sets--;
  }
  if (minutesOf(day) + SP.duration(it) > len + SLACK) return; // genuinely no room: leave the day alone
  const at = day.items.map(x => x.kind === "lift").lastIndexOf(true);
  day.items.splice(at + 1, 0, it);
}
function bumpReps(r, n) {
  const m = /^(\d+)-(\d+)$/.exec(r);
  return m ? `${m[1]}-${Number(m[2]) + n}` : r;
}

// ---------- What one day may hold ----------
/** The main session never runs longer than this, however long the day's limit is. */
export const SESSION_MAX_MINUTES = 120;
/**
 * Ceilings on one day's lifting, whatever time the player gave it. A long daily limit and "as much as possible" raise the
 * week's work by filling more days and sessions, never by stacking the week into one of them: past about ten direct sets for
 * a muscle in one sitting, more sets add fatigue and little else.
 *  - sets: hard sets in the day, every lift together (the day's accessory session counts with its main session).
 *  - group: sets for one muscle group in the day. A lift counts by its share of the muscle, so a press counts half for the
 *    shoulders; that is why this sits a little above ten.
 *  - lifts: different lifts in the day.
 * Beginners, players under 18 and players over 40 get less; "fill my time" and "all out" get more. A balanced week of two
 * full-body days still fits every weekly minimum under these.
 */
export function dayLimits(a) {
  const tier = ageTier(a.age), beginner = experienceFor(yearsOf(a)) === "Beginner";
  const all = a.intensity === "allOut" || a.intensity === "maxTraining", full = all || a.intensity === "maxTime";
  const age = tier.id === "55+" || tier.id === "youth" ? 0.85 : tier.id === "40+" ? 0.92 : 1, k = age * (beginner ? 0.9 : 1);
  return { sets: Math.max(12, Math.round((all ? 38 : full ? 34 : 30) * k)), group: Math.max(8, Math.round((full ? 14 : 12) * k)), lifts: all ? 12 : full ? 11 : 10 };
}
/** A main session with the extra sessions of the same day, in order: [[main, extra, ...], ...]. */
export function dayGroups(days) {
  const out = [];
  for (const d of days) { if (d.session == null || d.session === 1 || !out.length) out.push([d]); else out.at(-1).push(d); }
  return out;
}
const liftsOf = group => group.flatMap(d => d.items.filter(it => it.kind === "lift" && !it.rehab));
/** Would the week still train every major muscle group this lift works on as many days (up to two) without it? */
export function keepsFrequency(program, it) {
  const days = program.days.filter(d => d.items.some(x => x.kind === "lift"));
  const freq = (g, without) => days.filter(d => d.items.some(x => x !== without && x.kind === "lift" && (x.muscles[g] || 0) >= 0.5)).length;
  return SP.MAJOR_GROUPS.every(g => (it.muscles[g] || 0) < 0.5 || freq(g, it) >= Math.min(2, freq(g, null)));
}
/** May this day take `sets` more sets of a lift with these muscles (and, for a new lift, one more lift)? */
function dayHasRoom(program, day, muscles, sets, newLift = false) {
  const lim = program.dayLimits ||= dayLimits(program.answers), group = dayGroups(program.days).find(g => g.includes(day)) || [day], lifts = liftsOf(group);
  if (lifts.reduce((n, it) => n + it.sets, 0) + sets > lim.sets || (newLift && lifts.length + 1 > lim.lifts)) return false;
  return Object.entries(muscles).every(([g, k]) => lifts.reduce((n, it) => n + it.sets * (it.muscles[g] || 0), 0) + sets * k <= lim.group + 1e-9);
}
/**
 * The day is at its set ceiling and a muscle group is under its weekly minimum: lifts in that day give up a set each (never
 * under two) until `sets` more of `muscles` fit. A lift gives when its own muscles keep their minimums, or, when the week
 * cannot hold every minimum, when they stay at least as well served, as a share of their minimum, as the group it gives to:
 * nothing sits at zero while its neighbours are full. Put back if it still does not fit.
 */
function freeDaySets(program, day, muscles, sets, newLift, under) {
  if (dayHasRoom(program, day, muscles, sets, newLift)) return true;
  const t = program.targets, group = dayGroups(program.days).find(g => g.includes(day)) || [day], saved = liftsOf(group).map(it => [it, it.sets]);
  for (let k = 0; k < 8 && !dayHasRoom(program, day, muscles, sets, newLift); k++) {
    const v = weeklySets(program);
    const served = (v[under] + sets * (muscles[under] || 0)) / Math.max(0.1, t[under].lo);
    const spare = liftsOf(group).filter(it => it.sets > 2 && (it.muscles[under] || 0) < 0.5
      && Object.entries(it.muscles).every(([g, m]) => !t[g] || v[g] - m >= t[g].lo - 0.01 || (t[g].lo > 0 && (t[under].priority || !t[g].priority) && (v[g] - m) / t[g].lo >= served)))
      .sort((x, y) => y.sets - x.sets)[0];
    if (!spare) break;
    spare.sets--;
  }
  if (dayHasRoom(program, day, muscles, sets, newLift)) return true;
  for (const [it, n] of saved) it.sets = n;
  return false;
}
/**
 * Brings every day back inside dayLimits. Sets come off where the week misses them least: accessories before main lifts,
 * the lift whose muscles sit furthest above their weekly minimums, the lift with the most sets. No lift is cut under two
 * sets. Once every lift is at two, an accessory the week does not need goes whole; one that holds a muscle's weekly minimum
 * goes only when the day is over its total, never to tidy one muscle's count.
 */
export function capDays(program) {
  const lim = program.dayLimits ||= dayLimits(program.answers), t = program.targets;
  let changed = false;
  for (const group of dayGroups(program.days)) {
    const lifts = () => liftsOf(group), total = () => lifts().reduce((n, it) => n + it.sets, 0);
    const per = g => lifts().reduce((n, it) => n + it.sets * (it.muscles[g] || 0), 0);
    const margin = (it, n) => { const v = weeklySets(program); return Math.min(9, ...Object.entries(it.muscles).filter(([g, k]) => t[g]?.lo > 0 && k >= 0.5).map(([g, k]) => (v[g] - n * k - t[g].lo) / Math.max(1, t[g].lo))); };
    const remove = it => { for (const d of group) { const i = d.items.indexOf(it); if (i >= 0) d.items.splice(i, 1); } };
    const trim = (pool, must) => {
      const cut = pool.filter(it => it.sets > 2).sort((x, y) => (x.essential - y.essential) || margin(y, 1) - margin(x, 1) || y.sets - x.sets)[0];
      if (cut) { cut.sets--; return true; }
      const out = pool.filter(it => !it.essential && it.name !== NEUTRAL_WRIST_PUSH && (must || (margin(it, it.sets) >= 0 && keepsFrequency(program, it)))).sort((x, y) => keepsFrequency(program, y) - keepsFrequency(program, x) || margin(y, y.sets) - margin(x, x.sets) || x.sets - y.sets)[0];
      if (out) { remove(out); return true; }
      return false;
    };
    const settled = new Set();
    for (let guard = 0; guard < 400; guard++) {
      if (total() > lim.sets) { if (trim(lifts(), true)) { changed = true; continue; } break; }
      if (lifts().length > lim.lifts) { if (trim(lifts().filter(it => it.sets <= 2), true)) { changed = true; continue; } break; }
      const over = SP.MUSCLE_GROUPS.find(g => !settled.has(g) && per(g) > lim.group + 1e-9);
      if (!over) break;
      if (trim(lifts().filter(it => (it.muscles[over] || 0) > 0), false)) changed = true; else settled.add(over);
    }
  }
  return changed;
}

/**
 * A lift left with a single set (a cap or a trim took the others) is built back to two when its day and the week have room.
 * When they do not, its set joins another lift of the day for the same muscle, or the lift leaves when the week keeps its
 * minimums without it. A single set stays only where it is all a short session can hold: a main lift, or the one lift that
 * holds a muscle's weekly minimum. "Minimum" programs are single sets by design and are left as they are.
 */
export function consolidate(program, roomOf = null) {
  const a = program.answers;
  if (a.intensity === "minimum") return;
  const t = program.targets, ctx = SP.makeCtx(program.config), SLACK = slackOf(a);
  const room = d => (roomOf ? roomOf(d) : d.cap ?? (d.session == null ? Math.max(a.sessionLength, d.longCardio || 0) + SLACK : minutesOf(d)));
  const top = x => SP.topSets(x, ctx), cap = g => Math.min(t[g].mrv, t[g].hi + 0.75) + 1e-9;
  for (const d of program.days) for (let pass = 0; pass < 2; pass++) {
    for (const it of d.items.filter(x => x.kind === "lift" && x.sets === 1 && !x.rehab)) {
      const v = weeklySets(program), step = SP.setCost(it);
      // The second set may pass a muscle's weekly target by a set (never what it recovers from): a lone set is the worse outcome.
      if (Object.entries(it.muscles).every(([g, k]) => !t[g] || v[g] + k <= Math.min(t[g].mrv, t[g].hi + 2) + 1e-9) && minutesOf(d) + step <= room(d) + 1e-9 && dayHasRoom(program, d, it.muscles, 1)) { it.sets = 2; continue; }
      if (it.essential || it.name === NEUTRAL_WRIST_PUSH) continue;
      const main = Object.entries(it.muscles).sort((x, y) => y[1] - x[1])[0]?.[0];
      const mate = d.items.find(x => x !== it && x.kind === "lift" && !x.rehab && x.sets >= 2 && x.sets < top(x) && (x.muscles[main] || 0) >= (it.muscles[main] || 0)
        && minutesOf(d) - SP.duration(it) + x.perSet <= room(d) + 1e-9 && Object.entries(x.muscles).every(([g, k]) => !t[g] || v[g] - (it.muscles[g] || 0) + k <= cap(g)));
      if (!keepsFrequency(program, it)) continue; // the day's only work for a muscle that needs its second day
      if (mate) { mate.sets++; d.items.splice(d.items.indexOf(it), 1); continue; }
      if (Object.entries(it.muscles).every(([g, k]) => !t[g] || v[g] - k >= t[g].lo - 0.01)) d.items.splice(d.items.indexOf(it), 1);
    }
  }
}

// ---------- Volume fitter (MRV is a hard cap) ----------
/** Minutes a session may run past its auto length when adding work (warm-up included). A daily limit allows none. */
export const SLACK = 6;
const slackOf = a => (a.dailyMinutes ? 0 : SLACK);
/**
 * Time is a hard limit: trims a session that runs past `lim` minutes. Order: accessory sets above 2, supersets for small
 * accessories, compound sets above 3, the mobility finisher, whole accessories, any set above 1, then finishers.
 */
export function fitTime(day, lim, program = null) {
  const over = () => minutesOf(day) > lim + 1e-9, lifts = () => day.items.filter(it => it.kind === "lift");
  const most = xs => xs.sort((x, y) => y.sets - x.sets)[0];
  const cut = x => { if (!x) return false; x.sets--; return true; };
  const drop = i => {
    if (i < 0) return false;
    const [gone] = day.items.splice(i, 1);
    if (gone.kind === "lift") { (day.cut ||= []).push(gone.name); SP.settlePairs(day.items); }
    return true;
  };
  // First, sets nobody needs: a lift whose every muscle stays above its weekly floor without that set, keeping
  // push:pull at 2:3 or better.
  const spare = () => {
    if (!program) return null;
    const v = weeklySets(program), t = program.targets;
    let push = 0, pull = 0;
    for (const d of program.days) for (const it of d.items) if (it.kind === "lift") { if (PUSH.has(it.pattern)) push += it.sets; if (PULL.has(it.pattern)) pull += it.sets; }
    const okBalance = it => (PUSH.has(it.pattern) ? Math.min(push - 1, pull) / Math.max(push - 1, pull) : PULL.has(it.pattern) ? Math.min(push, pull - 1) / Math.max(push, pull - 1) : 1) >= 0.67 || !push || !pull;
    return most(lifts().filter(it => it.sets > 2 && Object.entries(it.muscles).every(([g, m]) => !t[g] || v[g] - m >= t[g].lo + 0.99) && okBalance(it)));
  };
  // Otherwise the set whose loss leaves its muscles furthest above (or least below) their weekly floors.
  const leastHarm = xs => {
    if (!program) return most(xs);
    const v = weeklySets(program), t = program.targets;
    const room = it => Math.min(...Object.entries(it.muscles).filter(([g, m]) => t[g] && m >= 0.5).map(([g, m]) => (v[g] - m - t[g].lo) / Math.max(1, t[g].lo)), 9);
    return xs.sort((x, y) => room(y) - room(x) || y.sets - x.sets)[0];
  };
  const steps = [
    () => cut(spare()),
    () => cut(leastHarm(lifts().filter(it => !it.essential && it.sets > 2))),
    () => { const x = lifts().find(it => !it.superset && SUPERSETTABLE.has(it.pattern)); if (x) x.superset = true; return !!x; },
    () => cut(most(lifts().filter(it => it.sets > 3))),
    () => drop(day.items.findLastIndex(it => ["mobility", "balance", "stability"].includes(it.kind) && !it.rehab)),
    () => lifts().length > 2 && drop(day.items.findLastIndex(it => it.kind === "lift" && !it.essential && it.name !== NEUTRAL_WRIST_PUSH)),
    () => day.items.filter(it => it.rehab).length > 2 && drop(day.items.findLastIndex(it => it.rehab)), // two rehab moves always stay
    // A few minutes of conditioning tacked onto a lifting day go before any lift is cut to a single set.
    () => day.kind === "strength" && lifts().some(it => it.sets > 1) && drop(day.items.findLastIndex(it => ["cardio", "intervals", "metcon"].includes(it.kind) && (it.minutes || 0) <= 10 && !/cool-down/i.test(it.name))),
    () => cut(most(lifts().filter(it => it.sets > 1))),
    // Cardio content shortens instead of disappearing: one interval fewer, a minute less of steady work or cool-down.
    () => { const x = day.items.find(it => it.kind === "intervals" && it.sets > 2 && /^\d+x/.test(it.reps || ""));
      if (!x) return false; x.minutes = Math.round(x.minutes * (x.sets - 1) / x.sets); x.aerobic = Math.round((x.aerobic || 0) * (x.sets - 1) / x.sets); x.sets--; x.reps = x.reps.replace(/^\d+/, x.sets); return true; },
    () => { const x = day.items.find(it => ["cardio", "walk"].includes(it.kind) && it.minutes > (/cool-down/i.test(it.name) ? 2 : 10)); if (x) x.minutes--; return !!x; },
    () => { const x = day.items.find(it => it.kind === "warmup" && it.minutes > 2 && /easy cardio|easy build/i.test(it.name)); if (x) x.minutes--; return !!x; },
    // Last resort: drop a finisher, but never leave a session that is only a warm-up.
    () => day.items.filter(it => it.kind !== "warmup").length > 1 && drop(day.items.findLastIndex(it => it.kind !== "warmup" && it.kind !== "lift" && !it.rehab)),
  ];
  for (const step of steps) while (over() && step()) { /* keep trimming */ }
  return day;
}
const SUPERSETTABLE = new Set(["biceps", "triceps", "calf", "core", "lateral", "rearDelt"]);
export function weeklySets(program) {
  const out = Object.fromEntries(SP.MUSCLE_GROUPS.map(g => [g, 0]));
  for (const d of program.days) for (const it of d.items) if (it.kind === "lift") for (const [g, k] of Object.entries(it.muscles || {})) out[g] = (out[g] || 0) + it.sets * k;
  return out;
}
export function fitVolume(program, { roomOf = null, force = false, floorsOnly = false } = {}) {
  const t = program.targets, ctx = SP.makeCtx({ ...program.config, flagsFor: injuryFlags }), len = program.answers.sessionLength, SLACK = slackOf(program.answers);
  // Minutes a session may run to: the main-session length, or what the caller says (reclaim() hands back unused minutes of a day).
  const room = d => (roomOf ? roomOf(d) : len + SLACK);
  const lifts = () => program.days.flatMap((d, di) => d.items.map((it, ii) => ({ it, di, ii })).filter(x => x.it.kind === "lift"));
  // 1. Cut every group to its cap. The tallest lift gives first (a main lift counts as a set shorter, so it ends a set above its
  //    accessories), which spreads the cut over the lifts that load the group: none is whittled down to a lone set while
  //    another keeps six. With every lift at two, a whole accessory the week can spare leaves instead.
  const settled = new Set();
  for (let guard = 0; guard < 400; guard++) {
    const v = weeklySets(program);
    const over = SP.MUSCLE_GROUPS.find(g => !settled.has(g) && (v[g] > t[g].mrv + 1e-9 || v[g] > t[g].hi + 0.75));
    if (!over) break;
    // A set whose loss leaves every other muscle at its weekly minimum goes first (a main lift offers one only above three sets):
    // trimming the glutes must not empty the hamstrings while a squat has sets to give.
    const costly = x => (Object.entries(x.it.muscles).every(([g, m]) => g === over || !t[g] || v[g] - m >= t[g].lo - 0.01) && (!x.it.essential || x.it.sets > 3) && (x.it.sets > 1 || keepsFrequency(program, x.it)) ? 0 : 1);
    const tall = x => Math.max(2, x.it.sets - (x.it.essential ? 1 : 0));
    const c = lifts().filter(x => (x.it.muscles[over] || 0) > 0).sort((a, b) => (costly(a) - costly(b)) || (tall(b) - tall(a)) || (a.it.essential - b.it.essential) || (b.it.muscles[over] - a.it.muscles[over]) || (b.di - a.di) || (b.ii - a.ii));
    if (!c.length) break;
    const last = x => x.it.essential && x.it.sets <= 1, x = c.find(x => !last(x)) || c[0]; // a main lift keeps its last set while anything else can give one up
    if (last(x) && v[over] <= t[over].mrv + 1e-9) { settled.add(over); continue; }
    const whole = x.it.sets === 2 && c.find(y => y.it.sets <= 2 && !y.it.essential && !y.it.rehab && y.it.name !== NEUTRAL_WRIST_PUSH && keepsFrequency(program, y.it)
      && Object.entries(y.it.muscles).every(([g, m]) => g === over || !t[g] || v[g] - m * y.it.sets >= t[g].lo - 0.01));
    if (whole) { program.days[whole.di].items.splice(whole.ii, 1); continue; }
    x.it.sets--;
    if (x.it.sets <= 0) program.days[x.di].items.splice(x.ii, 1);
  }
  // 1b. Push:pull balance (>= 0.67): add sets to the short side, else take them off the long side (down to two a lift). Re-run after step 2,
  // which may move sets between lifts to make time.
  const balance = () => {
    for (let guard = 0; guard < 40; guard++) {
      let push = 0, pull = 0;
      for (const x of lifts()) { if (PUSH.has(x.it.pattern)) push += x.it.sets; if (PULL.has(x.it.pattern)) pull += x.it.sets; }
      if (!push || !pull || Math.min(push, pull) / Math.max(push, pull) >= 0.67) break;
      const short = push < pull ? PUSH : PULL, long = push < pull ? PULL : PUSH;
      const grow = lifts().filter(x => short.has(x.it.pattern) && x.it.sets < SP.topSets(x.it, ctx) && minutesOf(program.days[x.di]) + x.it.perSet <= room(program.days[x.di])
        && dayHasRoom(program, program.days[x.di], x.it.muscles, 1)
        && Object.entries(x.it.muscles).every(([g, k]) => weeklySets(program)[g] + k <= t[g].mrv)).sort((a, b) => a.it.sets - b.it.sets)[0];
      if (grow) { grow.it.sets++; continue; }
      const cut = lifts().filter(x => long.has(x.it.pattern) && x.it.sets > 2).sort((a, b) => b.it.sets - a.it.sets)[0]; // never down to a lone set: an uneven week is the smaller fault
      if (!cut) break;
      cut.it.sets--;
    }
  };
  balance();
  // 2. Fill groups under their floor while the session has time and no group goes over its cap.
  const fits = (it, delta) => { const v = weeklySets(program); return Object.entries(it.muscles).every(([g, k]) => v[g] + k * delta <= Math.min(t[g].mrv, t[g].hi + 0.75) + 1e-9); };
  // Out of time: room is found in three steps, and what they did is put back if together they still fall short.
  //  1. A lift gives up a set. For a group that is only under what was asked for, the giver keeps everything it was asked to do
  //     plus a set. For a group under its weekly minimum (`low`), the giver only has to keep its own minimums: a program asked to
  //     do as much as possible has no spare set otherwise, and its small muscles would go without. When the week
  //     cannot hold every minimum, the shortfall is shared: a lift may dip under its own minimum as long as it stays at least as
  //     well served, as a share of that minimum, as the group it gives to. Nothing sits at zero while its neighbours are full,
  //     and what the player ranked first never gives to what they did not.
  //  2. For a minimum of what the player ranked first: the day's add-ons from what they ranked third or lower step aside, the
  //     conditioning finisher first, then the closing stretches. Older and injured players keep their stretches.
  //  3. For any weekly minimum, with every lift down to two sets: an accessory whose muscles keep their minimums without it
  //     makes way (a third glute exercise for the week's only calf work). Main lifts never do, and a major muscle group keeps
  //     its two days a week.
  const rankOf = id => program.answers.priorities.indexOf(id);
  const wProg = program.weights || weightsOf(program.answers);
  const yields = (d, it) => d.kind === "strength" && !it.rehab && (it.kind === "intervals" && /^Conditioning Finisher/.test(it.name)
    ? (program.answers.priorityPercents ? Math.max(wProg.conditioning, wProg.fatloss) < 0.12 : Math.min(rankOf("conditioning"), rankOf("fatloss")) >= 2)
    : ["mobility", "balance", "stability"].includes(it.kind) && (program.answers.priorityPercents ? Math.max(wProg.mobility, wProg.longevity) < 0.12 : Math.min(rankOf("mobility"), rankOf("longevity")) >= 2) && !program.config.jointCare);
  const liftDays = () => program.days.filter(d => d.kind === "strength" || d.kind === "mixed");
  const freq = (g, without) => liftDays().filter(d => d.items.some(x => x !== without && x.kind === "lift" && (x.muscles[g] || 0) >= 0.5)).length;
  // level 0: only what a lift has beyond the amount asked for. 1: down to its own minimums. 2: sharing, add-ons and accessories.
  // The loop below tries every place at a gentle level before any place at a harsher one, so a week that already had room
  // somewhere is never rearranged.
  const findRoom = (d, need, { level = 0, under = null, gain = 0 } = {}) => {
    const short = () => minutesOf(d) + need > room(d) + 1e-9;
    if (!short()) return true;
    const items = [...d.items], sets = items.map(x => x.sets);
    const force = level >= 2 && under && t[under].lo > 0, first = force && t[under].priority; // first: a weekly minimum of the top priority
    for (let k = 0; k < (level ? 8 : 4) && short(); k++) {
      const v = weeklySets(program);
      // Sharing: between top-priority groups, between the rest, and from the rest to a top-priority group, never the other way.
      const shares = g => force && g !== under && t[g].lo > 0 && (t[under].priority || !t[g].priority);
      const keeps = (g, m) => !t[g] || (!level ? v[g] - m >= aim(g) + 0.99
        : v[g] - m >= t[g].lo - 0.01 || (shares(g) && (v[g] - m) / t[g].lo >= (v[under] + gain) / t[under].lo));
      // A main lift keeps three sets, unless what the player ranked first would otherwise go without: then two.
      const spare = d.items.filter(x => x.kind === "lift" && x.sets > (x.essential && !first ? 3 : 2) && (x.muscles[under] || 0) < 0.5 && Object.entries(x.muscles).every(([g, m]) => keeps(g, m)))
        .sort((x, y) => y.sets - x.sets)[0];
      if (!spare) break;
      spare.sets--;
    }
    while (first && short()) {
      let i = d.items.findLastIndex(it => it.kind === "intervals" && yields(d, it));
      if (i < 0) i = d.items.findLastIndex(it => yields(d, it));
      if (i < 0) break;
      d.items.splice(i, 1);
    }
    for (let k = 0; k < 3 && force && short(); k++) {
      const v = weeklySets(program);
      const margin = x => Math.min(...Object.entries(x.muscles).filter(([m]) => t[m]?.lo > 0).map(([m, c]) => (v[m] - x.sets * c) / t[m].lo), 9);
      const out = d.items.filter(x => x.kind === "lift" && !x.essential && x.name !== NEUTRAL_WRIST_PUSH && (x.muscles[under] || 0) < 0.5
        && Object.entries(x.muscles).every(([m, c]) => !t[m] || v[m] - x.sets * c >= t[m].lo - 0.01)
        && SP.MAJOR_GROUPS.every(m => (x.muscles[m] || 0) < 0.5 || freq(m, x) >= Math.min(2, freq(m, null))))
        .sort((x, y) => margin(y) - margin(x))[0];
      if (!out) break;
      d.items.splice(d.items.indexOf(out), 1);
    }
    if (!short()) return true;
    d.items.splice(0, d.items.length, ...items); items.forEach((x, i) => { if (sets[i] != null) x.sets = sets[i]; }); // put it all back
    return false;
  };
  const failed = new Set(), aim = g => Math.max(t[g].lo, t[g].want ?? 0);
  for (let guard = 0; guard < 400; guard++) {
    const v = weeklySets(program);
    const under = SP.MUSCLE_GROUPS.filter(g => !failed.has(g) && v[g] < (floorsOnly ? t[g].lo : aim(g)) - 0.01)
      .sort((a, b) => (v[b] < t[b].lo - 0.01) - (v[a] < t[a].lo - 0.01) || (v[a] - aim(a)) - (v[b] - aim(b)))[0]; // floors first, then the rest
    if (!under) break;
    let done = false;
    const low = force && t[under].lo - v[under] >= 0.99; // a set or more under its weekly minimum, and the caller asked for those to be met
    // The day's set ceiling: a group under its weekly minimum may take the place of sets other lifts can spare.
    const dayRoom = (d, muscles, n, fresh) => (v[under] < t[under].lo - 0.01 ? freeDaySets(program, d, muscles, n, fresh, under) : dayHasRoom(program, d, muscles, n, fresh));
    const cands = lifts().filter(x => (x.it.muscles[under] || 0) >= 0.5).sort((a, b) => b.it.muscles[under] - a.it.muscles[under] || a.it.sets - b.it.sets);
    for (const x of cands) {
      const cap = SP.topSets(x.it, ctx);
      if (x.it.sets < cap && minutesOf(program.days[x.di]) + x.it.perSet <= room(program.days[x.di]) && fits(x.it, 1) && dayRoom(program.days[x.di], x.it.muscles, 1, false)) { x.it.sets++; done = true; break; }
    }
    for (const level of low ? [0, 1, 2] : [0]) {
      if (done) break;
      for (const x of cands.filter(c => (c.it.muscles[under] || 0) >= 1)) {
        const cap = SP.topSets(x.it, ctx), d = program.days[x.di];
        if (x.it.sets < cap && fits(x.it, 1) && dayRoom(d, x.it.muscles, 1, false) && findRoom(d, level ? x.it.perSet : x.it.perSet - 2, { level, under, gain: x.it.muscles[under] })) { x.it.sets++; done = true; break; }
      }
      if (done) break;
      // Add an accessory for that group: lifting days with the most time left first; a day without that muscle yet is
      // preferred (spreads the work), and time comes from over-served lifts when the session is full.
      const days = program.days.map((d, i) => i).filter(i => ["strength", "mixed"].includes(program.days[i].kind) && takesGroup(program.days[i], under))
        .sort((x, y) => ownDay(program.days[y], under) - ownDay(program.days[x], under)
          || (program.days[x].items.some(it => it.kind === "lift" && (it.muscles[under] || 0) >= 1) - program.days[y].items.some(it => it.kind === "lift" && (it.muscles[under] || 0) >= 1))
          || minutesOf(program.days[x]) - minutesOf(program.days[y]));
      for (const di of days) {
        const d = program.days[di], used = new Set(d.items.map(it => it.name));
        let m = null;
        ctx.weekUse = J.useFrom(program.days, jointOpts(program.config), d);
        const find = () => { for (const p of SP.isoPattern(under)) { const c = SP.pick(p, 0, ctx, d.intensity || "general", used); if (c) return c; } return null; };
        m = find();
        // Under its weekly minimum with nothing the joints' weekly limits allow: the one lift that fits may take another day.
        const again = !m && v[under] < t[under].lo - 0.01 && (ctx.weekUse = J.withSpare(ctx.weekUse), m = find(), !!m);
        if (!m || SP.surplus(m, d.items, ctx, d.intensity || "general")) continue;
        const it = SP.makeItem(m, 2, d.intensity || "general", ctx);
        if (again) it.again = true;
        if (!fits({ muscles: it.muscles }, 2)) break;
        if (!dayRoom(d, it.muscles, 2, true)) continue; // this day is full: another may still have room
        // Small-muscle accessories can be supersetted with the day's other accessory work when time is short.
        if (minutesOf(d) + SP.duration(it) > room(d) && SUPERSETTABLE.has(it.pattern)) it.superset = true;
        if (!findRoom(d, SP.duration(it), { level, under, gain: 2 * (it.muscles[under] || 0) })) continue;
        const before = d.items.findIndex(x => x.kind !== "lift" && x.kind !== "warmup" && x.kind !== "power" && d.items.indexOf(x) > d.items.findIndex(y => y.kind === "lift"));
        d.items.splice(before < 0 ? d.items.length : before, 0, it);
        done = true; break;
      }
    }
    if (!done) failed.add(under);
  }
  balance();
  return program;
}

/** Two lifts of the same pattern and muscles on one day become one when either is down to a single set (1 set of Hip Thrusts
 *  + 1 set of Barbell Hip Thrusts). Two real exercises for one muscle (two rows on a pull day) are the plan, and stay two. */
function tidy(program) {
  const ctx = SP.makeCtx(program.config);
  for (const d of program.days) {
    for (let i = d.items.length - 1; i >= 0; i--) {
      const it = d.items[i];
      if (it.kind !== "lift" || it.essential || it.name === NEUTRAL_WRIST_PUSH) continue;
      const keep = d.items.find((x, j) => j !== i && x.kind === "lift" && x.pattern === it.pattern && JSON.stringify(Object.keys(x.muscles).sort()) === JSON.stringify(Object.keys(it.muscles).sort())
        && Object.entries(x.muscles).every(([g, m]) => it.muscles[g] === m) && (x.sets <= 1 || it.sets <= 1) && x.sets + it.sets <= SP.topSets(x, ctx));
      if (!keep) continue;
      keep.sets += it.sets; d.items.splice(i, 1);
    }
  }
}

// ---------- Mesocycle ----------
const LOADING_BASE = { muscle: 5, strength: 4, longevity: 5, mobility: 4, fatloss: 4, conditioning: 4, sport: 4 };
const TEMPLATE_GOAL = { muscle: "Muscle", strength: "Strength", longevity: "Longevity", mobility: "Longevity", fatloss: "Fat loss", conditioning: "Athletic", sport: "Athletic" };
const PHASE_RECIPES = {
  Muscle: [["Accumulation", 2, "10-15", "Higher volume, moderate weight, controlled tempo.", "💎"], ["Hypertrophy", 2, "8-12", "Add load each week while keeping reps clean.", "📈"], ["Intensification", 1, "6-8", "Heavier sets to lift the ceiling for the next cycle.", "⚔️"]],
  Strength: [["Base", 1, "6-8", "Build work capacity on the main lifts.", "🧱"], ["Strength", 2, "3-5", "Heavy compound lifts, long rests.", "⚔️"], ["Peak", 1, "1-3", "Low volume, top singles and doubles.", "🏔️"]],
  "Fat loss": [["Circuit", 1, "12-15", "Short rests, full-body circuits.", "🔥"], ["Strength Retention", 1, "6-8", "Keep the heavy lifts while in a calorie deficit.", "🧱"], ["Conditioning", 1, "15+", "Higher reps and extra conditioning work.", "🏃"]],
  Athletic: [["General Prep", 1, "8-12", "Movement quality and base strength.", "🧱"], ["Strength", 1, "3-5", "Heavy compound lifts.", "⚔️"], ["Power", 1, "3-5", "Fast, explosive reps and jumps.", "⚡"]],
  Longevity: [["Foundation", 1, "10-15", "Joint-friendly volume and mobility.", "🌱"], ["Strength", 1, "6-10", "Moderate-heavy lifts for bone and muscle health.", "💪"], ["Capacity", 1, "12-20", "Endurance, balance and zone 2 work.", "🫀"]],
};
/** MesoPhase.template(goal:weeks:) share split (same arithmetic as ProgramsMeso.swift). */
export function phaseSplit(goal, weeks) {
  const recipe = PHASE_RECIPES[goal], total = Math.max(recipe.length, weeks), shareSum = recipe.reduce((s, r) => s + r[1], 0);
  const split = recipe.map(r => Math.max(1, Math.floor(total * r[1] / shareSum)));
  const sum = () => split.reduce((x, y) => x + y, 0);
  let i = 0;
  while (sum() < total) { split[i % split.length]++; i++; }
  while (sum() > total) { let j = -1; split.forEach((v, k) => { if (v > 1) j = k; }); if (j < 0) break; split[j]--; }
  return recipe.map((r, k) => ({ name: r[0], weeks: split[k], repRange: r[2], focus: r[3], emoji: r[4] }));
}
/** One mesocycle: loading weeks with a volume ramp and falling RIR, then a deload. */
export function buildMesocycle(answers, w = weightsOf(answers)) {
  const a = normalizeAnswers(answers), tier = ageTier(a.age), exp = experienceFor(yearsOf(a));
  let loading = Math.round(PRIORITY_IDS.reduce((s, id) => s + w[id] * LOADING_BASE[id], 0));
  if (exp === "Beginner") loading += 1;
  loading = clamp(loading, 3, tier.maxLoadingWeeks);
  const growth = w.muscle + 0.5 * w.strength + 0.3 * w.sport;
  const rampEnd = 1 + (tier.id === "55+" ? 0.5 : 1) * 0.3 * growth;
  // All-out (Daniel, 2026-12-19): the whole wave runs a rep harder — maximum workload, still shaped to the goal.
  // Minimum (Daniel, 2026-12-20): the whole wave runs a rep easier — smallest dose, still shaped to the goal.
  const maxed = a.intensity === "allOut" || a.intensity === "maxTraining";
  const eased = a.intensity === "minimum";
  const startRir = maxed ? 2 : eased ? 4 : 3;
  // The age floor is applied last: All-out used to take one more rep off after it, so a 70-year-old was sent to 1 in reserve.
  const endRir = Math.min(5, Math.max(1, tier.minRir, Math.max(tier.minRir, Math.round(3 - 2.2 * (w.muscle + w.strength + 0.5 * w.sport) - (exp === "Beginner" ? 0 : 0.3))) - (maxed ? 1 : 0) + (eased ? 1 : 0)));
  const weeks = [];
  for (let i = 0; i < loading; i++) {
    const t = loading === 1 ? 1 : i / (loading - 1);
    weeks.push({ week: i + 1, volumeFactor: r1(0.85 + (rampEnd - 0.85) * t), rir: Math.round(startRir + (endRir - startRir) * t), deload: false });
  }
  weeks.push({ week: loading + 1, volumeFactor: 0.5, rir: 4, deload: true });
  const tg = TEMPLATE_GOAL[a.priorities[0]];
  // Under 18 and from 55 the lifts keep their reps up (makeItem), so a phase never promises low reps the week does not hold.
  const floor = tier.repFloor || (tier.jointSafe ? 8 : 0);
  const gentle = p => (floor && parseInt(p.repRange, 10) < floor ? { ...p, repRange: `${floor}-${floor + 2}`, focus: "Your heaviest clean sets, always a few reps short of failure." } : p);
  const phases = phaseSplit(tg, loading).map(p => ({ id: newId(), ...gentle(p) }));
  phases.push({ id: newId(), name: "Deload", weeks: 1, repRange: "same reps, half the sets", focus: "Half the sets, 4 reps in reserve: let fatigue clear before the next cycle.", emoji: "🌙" });
  // Peaking (WORLD_CLASS_GAPS Objective 5): a test week after the deload when the peak date falls in it.
  // Half the sets at 1 RIR — taper volume, keep intensity. Dates outside this cycle are ignored.
  let peakWeeks = 0;
  const peakAt = Date.parse((a.peakDate || "") + "T12:00:00");
  if (finite(peakAt)) {
    const peakMonday = weekStart(Date.now()) + (loading + 1) * 7 * 864e5;
    if (peakAt >= peakMonday && peakAt < peakMonday + 7 * 864e5) {
      peakWeeks = 1;
      weeks.push({ week: loading + 2, volumeFactor: 0.5, rir: Math.max(1, tier.minRir), peak: true });
      phases.push({ id: newId(), name: "Peak", weeks: 1, repRange: floor ? `${floor}-${floor + 2}` : "top singles, back-off volume halved", focus: `Test week for ${a.peakDate}: half the sets at ${Math.max(1, tier.minRir)} ${Math.max(1, tier.minRir) === 1 ? "rep" : "reps"} in reserve. Clear the date in Build Your Program afterwards to drop back to loading + deload.`, emoji: "🏆" });
    }
  }
  return { loadingWeeks: loading, deloadWeeks: 1, peakWeeks, totalWeeks: loading + 1 + peakWeeks, deloadEvery: loading + 1, startRir, endRir, rampEnd: r1(rampEnd), weeks, phases, templateGoal: tg };
}
/**
 * A loading week with its added sets held back. `hold` is the share of the ramp above the base week that still runs:
 * 0 keeps every week at or under the base week's sets, 0.5 lets half the extra through, null changes nothing. Deload and
 * peak weeks are never touched, and a week is never raised. Used when food is in a deficit (diet-goals.mjs energyFor).
 */
export function heldWeek(meso, wk, hold) {
  if (hold == null || !wk || wk.deload || wk.peak) return wk;
  const top = Math.max(1, ...meso.weeks.filter(w => !w.deload && !w.peak).map(w => w.volumeFactor));
  const cap = r1(1 + (top - 1) * clamp(Number(hold) || 0, 0, 1));
  return wk.volumeFactor > cap ? { ...wk, volumeFactor: cap, held: true } : wk;
}
/**
 * The whole week as prescribed in mesocycle week `week` (1-based). Each lift's sets are scaled by the week's volume factor
 * and the rounding is shared out across the week (largest remainder), so a 10% ramp really adds ~10% of the sets even when
 * every lift has only 2-3 of them. No muscle ever goes past its weekly cap; every lift keeps at least one set.
 */
export function weekForMeso(program, week, { hold = null } = {}) {
  const wk = heldWeek(program.meso, program.meso.weeks[(week - 1) % program.meso.weeks.length], hold), t = program.targets;
  const days = program.days.map(d => ({ ...d, items: d.items.map(it => (it.kind === "lift" ? { ...it, rir: wk.rir } : { ...it })), week: wk }));
  const lifts = days.flatMap((d, di) => d.items.map((it, ii) => ({ it, di, ii })).filter(x => x.it.kind === "lift"));
  const ceiling = SP.makeCtx(program.config || {}).liftCeiling; // a ramp week adds sets across the week, never past what one lift takes in a session
  const exact = lifts.map(x => x.it.sets * wk.volumeFactor);
  lifts.forEach((x, k) => { x.it.sets = Math.min(Math.max(ceiling, program.days[x.di].items[x.ii].sets), Math.max(1, Math.floor(exact[k]))); });
  const goal = Math.max(lifts.length, Math.round(exact.reduce((a, b) => a + b, 0)));
  const v = weeklySets({ days });
  for (const g of SP.MUSCLE_GROUPS) while (v[g] > t[g].mrv + 1e-9) { // a ramp week takes back what would pass a muscle's cap
    const x = lifts.filter(x => x.it.sets > 1 && x.it.muscles[g] > 0).sort((p, q) => p.it.essential - q.it.essential || q.it.muscles[g] - p.it.muscles[g] || q.it.sets - p.it.sets)[0];
    if (!x) break;
    x.it.sets--;
    for (const [k, m] of Object.entries(x.it.muscles)) v[k] -= m;
  }
  const order = lifts.map((x, k) => k).sort((a, b) => (exact[b] - Math.floor(exact[b])) - (exact[a] - Math.floor(exact[a]))
    || SP.isCompound(lifts[b].it.pattern) - SP.isCompound(lifts[a].it.pattern) || a - b);
  let total = lifts.reduce((a, x) => a + x.it.sets, 0);
  for (let pass = 0; pass < 3 && total < goal; pass++) for (const k of order) {
    if (total >= goal) break;
    const it = lifts[k].it;
    if (it.sets >= Math.max(program.days[lifts[k].di].items[lifts[k].ii].sets, Math.min(ceiling, Math.ceil(exact[k]) + pass))) continue;
    if (Object.entries(it.muscles).some(([g, m]) => v[g] + m > t[g].mrv + 1e-9)) continue;
    it.sets++; total++;
    for (const [g, m] of Object.entries(it.muscles)) v[g] += m;
  }
  // A daily time limit holds in every week: ramped sets come back off (most over the base first) until the day fits.
  // Only set counts change, so each item still lines up with the base day.
  const base = lifts.map(x => program.days[x.di].items[x.ii].sets);
  days.forEach((d, di) => {
    if (!d.cap) return;
    while (minutesOf(d) > d.cap + 1e-9) {
      const k = lifts.map((_, k) => k).filter(k => lifts[k].di === di && lifts[k].it.sets > 1)
        .sort((p, q) => (lifts[q].it.sets - base[q]) - (lifts[p].it.sets - base[p]) || lifts[q].it.sets - lifts[p].it.sets)[0];
      if (k === undefined) break;
      lifts[k].it.sets--;
    }
  });
  return days;
}
/** A day as prescribed in mesocycle week `week` (1-based): sets scaled by the volume factor, RIR target attached. */
export function dayForWeek(program, dayIndex, week, opts) {
  return weekForMeso(program, week, opts)[dayIndex];
}
/** Next-session targets via SmartCoach.prescribe with the mesocycle week as the coach context. */
export function nextTargets(program, exercise, history, { week = 1, unit = "lb", now } = {}) {
  const ctx = coachContext({ experience: program.experience, goal: program.primaryGoal, unit, weekInCycle: week - 1, cycleWeeks: program.meso.loadingWeeks, deloadEnabled: true });
  return prescribe(exercise, history, ctx, now ? { now } : {});
}

// ---------- Audit (adapted from the v7 science audit on main@682a997) ----------
const PUSH = new Set(["hPush", "vPush"]), PULL = new Set(["hPull", "vPull"]);
/** Sets of core stability drills (dead bugs, bird dogs, side planks) in the week's stretching blocks: the same moves count as core work when they are lifts. */
export const coreDrillSets = program => program.days.reduce((n, d) => n + d.items.reduce((m, it) => m + (it.kind === "stability" && it.sets && it.muscles?.Core ? it.sets * it.muscles.Core : 0), 0), 0);
/** Can this player train the group at all: is there a lift for it that their equipment allows and no injured or painful area rules out? */
export function trainable(program, group) {
  const ctx = SP.makeCtx({ ...program.config, flagsFor: injuryFlags }), held = heldAreas(program.answers), avoid = program.answers.avoid || [];
  return SP.CATALOG.some(m => (m.muscles[group] || 0) >= 0.5 && SP.usableGear(m, ctx.gear).length && !injuryFlags(m.name).some(f => held.includes(f)) && !avoid.includes(painKey(m.name))
    && (!ctx.beginner || m.beginner) && (!m.skill || (ctx.skills ? ctx.skills.includes(m.skill) : !m.skillOnly)));
}
export function auditProgram(program) {
  const t = program.targets, lifted = weeklySets(program), w = program.weights || weightsOf(program.answers), deficiencies = [];
  // A weekly minimum is met by lifts and by core drills alike; what a muscle can recover from is counted on lifts alone.
  const v = { ...lifted, Core: lifted.Core + coreDrillSets(program) };
  const scores = {};
  // A minimum under one whole set asks for nothing, and a group no lift can train with this player's injuries and equipment
  // is said once, plainly, and not counted against a week that could not have held it.
  const groups = SP.MUSCLE_GROUPS.filter(g => t[g].lo >= 1);
  const sets = n => `${n} ${n === 1 ? "set" : "sets"}`;
  // Groups the #1 priority is about (t[g].priority) weigh double, so missing their floor costs more.
  const gw = g => (t[g].priority ? 2 : 1), gsum = groups.reduce((s, g) => s + gw(g), 0);
  scores.volume = gsum ? groups.reduce((s, g) => {
    let x = 1;
    if (lifted[g] > t[g].mrv + 1e-9) { deficiencies.push(`${g}: ${r1(lifted[g])} sets a week is more than you can recover from (${t[g].mrv}).`); x = 0; }
    else if (v[g] <= 0 && !trainable(program, g)) deficiencies.push(`${g}: nothing this week. No lift for it fits your injuries and equipment right now.`);
    else if (v[g] < t[g].lo - 0.01) {
      const aim = Math.max(Math.round(t[g].lo), Math.floor(v[g]) + 1);
      if (t[g].lo - v[g] >= 0.5) deficiencies.push(v[g] > 0 ? `${g}: ${sets(r1(v[g]))} a week. Aim for at least ${aim}.` : `${g}: nothing this week. Aim for at least ${sets(aim)}.`);
      x = clamp(v[g] / t[g].lo, 0, 1) ** (t[g].priority ? 2 : 1);
    }
    return s + gw(g) * x;
  }, 0) / gsum : 1;
  const liftDays = program.days.filter(d => d.items.some(it => it.kind === "lift"));
  const need = Math.min(2, liftDays.length);
  scores.frequency = avg(SP.MAJOR_GROUPS.filter(g => t[g].lo >= 1).map(g => {
    const f = liftDays.filter(d => d.items.some(it => it.kind === "lift" && (it.muscles[g] || 0) >= 0.5)).length;
    if (f && f < need) deficiencies.push(`${g}: trained once a week. Twice gets more from each set.`);
    return need ? Math.min(1, f / need) : 1;
  }));
  let push = 0, pull = 0;
  for (const d of program.days) for (const it of d.items) if (it.kind === "lift") { if (PUSH.has(it.pattern)) push += it.sets; if (PULL.has(it.pattern)) pull += it.sets; }
  const ratio = (x, y) => (x && y ? Math.min(x, y) / Math.max(x, y) : x || y ? 0 : 1);
  const pp = ratio(push, pull), qp = ratio(v.Quads, v.Hamstrings + v.Glutes * 0.5);
  if (pp < 0.67) deficiencies.push(`${push > pull ? "Pushing gets more work than pulling" : "Pulling gets more work than pushing"}: ${sets(Math.max(push, pull))} against ${Math.min(push, pull)}.`);
  if (qp < 0.5) deficiencies.push(v.Quads < v.Hamstrings + v.Glutes * 0.5 ? "Hamstrings and glutes get much more work than quads." : "Quads get much more work than hamstrings and glutes.");
  scores.balance = (Math.min(1, pp / 0.67) + Math.min(1, qp / 0.5)) / 2;
  const inj = program.answers.injuries || [], lifts = program.days.flatMap(d => d.items.filter(it => it.kind === "lift"));
  const unsafe = lifts.filter(it => injuryFlags(it.name).some(f => inj.includes(f)));
  unsafe.forEach(it => deficiencies.push(`${it.name} loads an injured area.`));
  deficiencies.push(...goalGaps(program));
  const breaches = J.repeatBreaches(program.days, jointOpts(program.config || {}));
  breaches.forEach(b => deficiencies.push(b.name ? `${b.name}: ${b.days} days a week. Your joints do better with ${b.limit}.` : `The same kind of lift comes up ${b.days} days a week. Your joints do better with ${b.limit}.`));
  scores.safety = (lifts.length ? 1 - unsafe.length / lifts.length : 1) * Math.max(0, 1 - 0.15 * breaches.length);
  let clash = 0;
  program.days.forEach((d, i) => {
    const n = program.days[(i + 1) % program.days.length];
    if (program.days.length < 2 || !daysClash(d, n)) return;
    const gap = d.day != null && n.day != null ? (n.day - d.day + 7) % 7 : 1;
    if (gap === 1) clash++;
  });
  if (clash) deficiencies.push(`${clash} back-to-back day${clash === 1 ? "" : "s"} work the same muscles hard.`);
  scores.recovery = Math.max(0, 1 - clash / Math.max(1, program.days.length)) * (program.meso?.deloadWeeks ? 1 : 0.7);
  const mobility = program.days.reduce((s, d) => s + d.items.filter(it => ["mobility", "balance", "stability"].includes(it.kind)).reduce((x, it) => x + it.minutes, 0), 0);
  const aerobic = program.days.reduce((s, d) => s + d.items.reduce((x, it) => x + (it.aerobic || 0), 0), 0);
  const hasPower = program.days.some(d => d.items.some(it => it.kind === "power"));
  const has = id => ({
    muscle: Math.min(1, (v.Chest + v.Back + v.Quads) / Math.max(1, t.Chest.lo + t.Back.lo + t.Quads.lo)),
    // 55+ and under-18 programs keep their reps up by rule, so heavy-intensity days count as strength work there.
    strength: lifts.some(it => /^[3-6](-[4-8])?$/.test(it.reps)) || (["55+", "youth"].includes(program.tier) && program.days.some(d => d.intensity === "heavy" && d.items.some(it => it.kind === "lift"))) ? 1
      // Main lifts that start at six reps or fewer ("6-10"), and any main lifts at all in a first year of training, build strength too.
      : lifts.some(it => SP.isCompound(it.pattern) && (parseInt(it.reps, 10) <= 6 || program.experience === "Beginner")) ? 0.8 : 0.6,
    longevity: Math.min(1, (mobility >= 10 ? 0.4 : mobility / 25) + (aerobic >= 45 ? 0.3 : aerobic / 150) + 0.3),
    mobility: Math.min(1, mobility / 20),
    fatloss: Math.min(1, aerobic / 40 * 0.5 + (lifts.length ? 0.5 : 0)),
    conditioning: Math.min(1, aerobic / 60),
    sport: hasPower ? 1 : 0.5,
  })[id];
  // The headline fit stays top-weighted so the 0-100 score keeps its calibrated meaning; coverage flags below
  // cover every goal with a real share of the ranking, so ranks below the top three stay visible.
  const top = program.answers.priorityPercents ? program.answers.priorities : program.answers.priorities.slice(0, 3);
  const tw = top.reduce((s, id) => s + w[id], 0);
  scores.priorityFit = top.reduce((s, id) => s + w[id] * has(id), 0) / (tw || 1);
  program.answers.priorities.forEach((id, i) => { if (w[id] >= 0.08 && has(id) < 0.75) deficiencies.push(`"${PRIORITIES.find(p => p.id === id).label}" is ${program.answers.priorityPercents ? `set to ${program.answers.priorityPercents[id]}%` : `your #${i + 1} priority`}, but this week has little of it.`); });
  const W8 = { volume: 0.3, frequency: 0.15, balance: 0.15, safety: 0.15, recovery: 0.1, priorityFit: 0.15 };
  const score = Math.round(100 * Object.entries(W8).reduce((s, [k, x]) => s + x * scores[k], 0));
  return { score, scores: Object.fromEntries(Object.entries(scores).map(([k, x]) => [k, Math.round(x * 100)])), deficiencies };
}
/**
 * What the player's safety limits keep out of the program: lifts, Olympic lifts and skills the goal asks for that an injury, a
 * movement marked painful or missing equipment rules out. Returns [{ cause: "injury"|"pain"|"equipment", area, items: [names] }].
 * These are never overridden; the Program page banner says so and suggests a lighter goal.
 */
export function goalLimits(program) {
  const a = program.answers || {}, plan = trainingPlan(a);
  if (!plan) return [];
  const inj = a.injuries || [], avoid = a.avoid || [], gear = SP.makeCtx(program.config || {}).gear;
  const have = new Set(program.days.flatMap(d => d.items.filter(it => it.kind === "lift").map(it => it.name)));
  const found = new Map(), add = (cause, area, item) => { const k = `${cause}|${area}`; if (!found.has(k)) found.set(k, { cause, area, items: [] }); const e = found.get(k); if (!e.items.includes(item)) e.items.push(item); };
  const plain = l => l.replace(/ 1RM$/, "").replace(/, unbroken$/, "");
  for (const l of plan.lifts) {
    const cands = SP.CATALOG.filter(m => l.match.includes(m.name));
    if (!cands.length || l.match.some(n => have.has(n))) continue;
    const why = cands.map(m => (avoid.includes(painKey(m.name)) ? ["pain", "pain"] : !SP.usableGear(m, gear).length ? ["equipment", "equipment"] : injuryFlags(m.name).find(f => inj.includes(f)) ? ["injury", injuryFlags(m.name).find(f => inj.includes(f))] : null));
    if (why.every(Boolean)) add(why[0][0], why[0][1], plain(l.label));
  }
  if (plan.olympic.length) {
    const bad = olympicBlocked(gear, inj);
    if (bad === null) add("equipment", "equipment", plan.olympic.join(" and "));
    else if (bad.length) add("injury", bad[0], plan.olympic.join(" and "));
  }
  for (const id of plan.events || []) if (!eventOption(id, gear, inj)) { // strongman events: no implement and no substitute the gear allows, or a flagged joint
    const hurt = EVENTS[id].flags.find(f => inj.includes(f));
    if (hurt) add("injury", hurt, EVENTS[id].label); else add("equipment", "equipment", EVENTS[id].label);
  }
  if (plan.skills.length) for (const b of GY.goalSkillTargets(plan.skills, a.skills || [], gear, inj).blocked) {
    const label = (GY.SKILLS.find(s => s[0] === b.skill) || [, b.skill])[1];
    if (b.injuries) add("injury", b.injuries[0], label); else add("equipment", "equipment", label);
  }
  return [...found.values()];
}
/**
 * Where the program falls short of what the goal asks, said plainly. The player's limits (days, session length, equipment,
 * injuries) are never bent to close a gap: the gap is reported instead. Lines start with "Goal:" so they can be replaced
 * once the second sessions are added.
 */
export function goalGaps(program) {
  const plan = trainingPlan(program.answers);
  if (!plan) return [];
  const out = [], name = goalById(plan.goalId)?.name || "Your goal";
  if (plan.cardioMinutes > 0) {
    const got = cardioMinutesOf(program.days);
    if (got < plan.cardioMinutes * 0.75) out.push(`Goal: ${name} asks for about ${plan.cardioMinutes} minutes of cardio a week; this week holds ${got}. More days or longer sessions close the gap.`);
  }
  const longest = Math.max(0, ...program.days.map(d => d.items.filter(it => it.kind === "cardio" || it.kind === "intervals").reduce((m, it) => m + (it.minutes || 0), 0)));
  if (plan.longestMinutes > 0 && longest < plan.longestMinutes * 0.75) out.push(`Goal: ${name} asks for a longest session near ${plan.longestMinutes} minutes; the longest here is ${longest}.`);
  const have = new Set(program.days.flatMap(d => d.items.filter(it => it.kind === "lift").map(it => it.name)));
  const limited = new Set(goalLimits(program).flatMap(l => l.items)); // safety limits have their own banner
  const missing = plan.lifts.filter(l => l.match.some(n => SP.CATALOG.some(m => m.name === n)) && !l.match.some(n => have.has(n))).map(l => l.label.replace(/ 1RM$/, "").replace(/, unbroken$/, "")).filter(n => !limited.has(n));
  if (missing.length) out.push(`Goal: ${missing.join(", ")} ${missing.length === 1 ? "is" : "are"} measured for your goal but not in this week's lifts (your level or your days left no room).`);
  return out;
}
const avg = xs => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 1);
/** Injury flags for any lift name: Swift catalog tags + EXTRA_FLAGS + keyword rules for catalog-program names.
 *  Skill drills ("Skill: Tuck L-Sit Hold") carry their LADDER blocked areas, so a ticked injury or a pain stop sees
 *  the drill as the movement it is instead of an unknown, unflagged name. */
export function injuryFlags(name) {
  if (RH.isRehab(name)) return []; // chosen for the sore joint and dosed for it: never held out as if it were a lift
  // A lift's ramp-up or practice set loads what the lift loads: no more ("Dumbbell Bench Press" read as a barbell bench here), no less.
  const prep = /^(?:Warm-up: )?(?:Ramp-up Sets for|Practice Set of) (.+?)(?: \(.*)?$/.exec(String(name || ""));
  if (prep) return injuryFlags(prep[1]);
  const m = SP.CATALOG.find(x => x.name === name);
  const out = new Set([...(m?.flags || []), ...(EXTRA_FLAGS[name] || [])]);
  if (!m) for (const [rx, areas] of KEYWORD_FLAGS) if (rx.test(name)) areas.forEach(a => out.add(a));
  if (!m) { const drill = GY.drillRow(name); if (drill) drill.row[4].forEach(a => out.add(a)); eventFlags(name).forEach(a => out.add(a)); }
  if (!m) variantFlags(name).forEach(a => out.add(a)); // dumbbell, kettlebell and odd-object power variants (variants.mjs)
  if (loadsElbow(name, m)) out.add("Elbow");
  if (loadsHead(name, m)) out.add("Head");
  if (loadsRibs(name, out)) out.add("Ribs");
  return [...out];
}
/**
 * A sore rib or chest-wall muscle (the pain log's "Ribs", never the urgent "Chest"): what braces the trunk hard, hangs from
 * it, presses or stretches across the chest, lies on it, twists the rib cage or sets off hard breathing is kept out while it
 * is held. That is everything a sore abdomen keeps out, less the leg work that leaves the ribs alone, plus presses, dips,
 * flyes, pull-overs, pulldowns, chest-supported rows and rotation drills. Easy cardio, supported leg work, upright rows with
 * a band or cable and light arm work stay.
 * Not medical advice.
 */
const RIB_STAYS = new Set(["Leg Press", "Belt Squats", "Wall Sits", "Sliding Leg Curls", "Hamstring Walkouts", "Nordic Curls", "Standing Calf Raises", "Bodyweight Squats", "Box Squats", "Step-ups", "Split Squats", "Reverse Lunges", "Walking Lunges", "Bulgarian Split Squats", "Single-Leg Hip Hinges"]);
const RIB_WORDS = /bench press|floor press|chest press|dumbbell press|incline.*press|pec deck|pull-?downs?|snow angels?|\bdips?\b|\bfl(y|yes|ies)\b|pull-?overs?|chest-supported|push-?ups?|rotations?\b|twists?\b|wood ?chops?|open-book|thread the needle|cat-cow|side bends?|world's greatest|prone/i;
const loadsRibs = (name, flags) => (flags.has("Abdomen") && !RIB_STAYS.has(String(name))) || RIB_WORDS.test(String(name));
/**
 * Head pain / migraines (7.36.0): what can set one off or make it worse is breath-held heavy lifting, upside-down positions and jarring
 * impact. Those are what a Head injury (or stop-level head pain) keeps out; steady lifting, cardio, mobility and light work stay.
 * Not medical advice.
 */
const HEAD_LIFTS = new Set(["Back Squats", "Barbell Box Squats", "Front Squats", "Deadlifts", "Trap Bar Deadlifts", "Barbell Bench Press", "Overhead Press", "Barbell Rows",
  "Weighted Dips", "Weighted Pull-ups", "Handstand Push-ups", "Pike Push-ups", "Incline Pike Push-ups", "Medicine Ball Slams"]);
const HEAD_WORDS = /handstand|headstand|pike push|burpee|jump|\bslams?\b|snatch|clean|jerk|sprint|^(?!.*(dumbbell|machine|cable|band|landmine|kettlebell|goblet|neutral|smith)).*(back squat|front squat|box squat|deadlift|bench press|overhead press|barbell row)/i;
const NOT_HEAD = /scapular|leg swing|romanian|good morning stretch|stiff-leg stretch|cleaning/i;
const headCache = new Map();
function loadsHead(name, m) {
  const key = String(name);
  if (!headCache.has(key)) {
    const prep = !m && /^(?:Warm-up: )?(?:Ramp-up Sets for|Practice Set of) (.+?)(?: \(.*)?$/.exec(key);
    headCache.set(key, m ? HEAD_LIFTS.has(key) : prep ? HEAD_LIFTS.has(prep[1]) : HEAD_WORDS.test(key) && !NOT_HEAD.test(key));
  }
  return headCache.get(key);
}
/**
 * A hurt elbow keeps out every press, row, pull-up, curl and triceps move, not just the seven the Swift tags named (Daniel,
 * 2026-12-16: "am I still gonna get asked to do multiple pushing exercises while I have a hurt elbow on day 1?"). Catalog lifts are
 * judged by the elbow stress joints.mjs gives them (0 to 3; presses, rows and pull-ups score 1 or more, machine and cable versions
 * about 0.85, a band row 0.6, flyes 0.5, raises and face pulls 0); anything else (warm-ups, metcon moves, catalog-program names) by words.
 */
export const ELBOW_STRESS_LIMIT = 0.75;
const ELBOW_WORDS = /push.?ups?|\bpress\b|\bdips?\b|pull.?ups?|chin.?ups?|\brows?\b|\bcurls?\b|extensions?|skull|pushdowns?|pulldowns?|handstand|burpee|muscle.?ups?/i;
const NOT_ELBOW = /scapular|\bleg\b|leg press|calf|hamstring|nordic|back extension|hip extension|reverse hyper|wall slide|reverse snow/i;
const elbowCache = new Map();
function loadsElbow(name, m) {
  const key = String(name);
  if (!elbowCache.has(key)) {
    // "Warm-up: Ramp-up Sets for X" / "Practice Set of X" prepare lift X, so they carry X's elbow load (a band row's warm-up is not a row).
    const prep = !m && /^(?:Warm-up: )?(?:Ramp-up Sets for|Practice Set of) (.+?)(?: \(.*)?$/.exec(key), lift = prep && SP.CATALOG.find(x => x.name === prep[1]);
    elbowCache.set(key, m || lift ? (J.jointProfile(m || lift).Elbow || 0) >= ELBOW_STRESS_LIMIT : ELBOW_WORDS.test(key) && !NOT_ELBOW.test(key));
  }
  return elbowCache.get(key);
}
const KEYWORD_FLAGS = [
  [/calf raise|\bjump|\bhops?\b|sprint|lunge|step.?ups?\b|split squat|pistol|skater|burpee|mountain climber|\bsled\b|\byoke\b|\b(easy |tempo |interval )?runs?\b|jog/i, ["Ankle"]],
  [/overhead press|military|push press|behind.the.neck|snatch|jerk/i, ["Shoulder", "Neck"]], [/bench press(?!.*dumbbell)|dips?\b/i, ["Shoulder"]],
  [/deadlift|good morning|barbell row|bent.over|clean/i, ["Low back"]], [/back squat|^squats?$|front squat/i, ["Knee", "Low back"]],
  [/lunge|jump|pistol|leg extension|split squat/i, ["Knee"]], [/skull|close.grip|tricep extension/i, ["Elbow"]],
  [/^(?!neutral-wrist)(?!.*forearm plank).*(push.?up|handstand|burpee|plank|mountain climbers?)/i, ["Wrist"]],
  // Conditioning and event work (8.0.0): these names are not lifts in the catalog, so what they load is said here.
  [/sprint/i, ["Knee", "Hip", "Low back", "Abdomen", "Chest"]], [/\bjump(s|ing)?\b/i, ["Hip"]], [/dead hang/i, ["Shoulder", "Elbow", "Wrist"]], [/farmer/i, ["Low back", "Chest"]], [/wrist curl|grip trainer/i, ["Wrist"]],
  [/sit.?ups?\b|flutter kicks?|\bsuperman\b/i, ["Low back"]], [/chest pass|(ball|chest) throw/i, ["Shoulder", "Elbow", "Wrist", "Chest", "Abdomen"]], [/\bhard\b.*\beasy\b|tabata|amrap|emom|chipper/i, ["Abdomen", "Chest"]],
  [/shrug/i, ["Neck"]], [/hip thrust|sumo/i, ["Hip"]],
  [/^(?!.*\bleg swings?\b).*\b(squat|deadlift|lunges?|split squats?|bulgarian|step.?ups?|overhead press|handstand|hanging|pull.?ups?|chin.?ups?|muscle.?ups?|toes.?to.?bar|planks?|side planks?|dead bugs?|bird dogs?|roll ?outs?|ab wheels?|pallof|crunches?|sit.?ups?|leg raises?|superman|flutter kicks?|good mornings?|hip hinges?|swings?|snatch|cleans?(?!ing)|jerks?|thrusters?|carries|farmers?|suitcases?|slams?|burpees?|climbers?|mountain climbers?|wall sits?|back extensions?|push.?ups?|dips?|barbell rows?|bent.?over rows?|single.?arm (dumbbell )?rows?|dumbbell rows?|suspension rows?|inverted rows?|ring rows?|intervals?)\b/i, ["Abdomen"]],
  [/^(?!.*\b(leg swings?|pull-aparts?)\b).*\b(press(?!.*curl)|pull.?(ups?|downs?|through)|push(?![- ]?downs?)(.?ups?)?|rows?|squat|deadlift|lunge|swing|snatch|jerk|carry|slam|burpee|climb\w*|jump|sprint|thruster|battle|kettlebell|roll ?outs?|pallof|planks?|crunches?|sit.?ups?|flutter kicks?|kicks?|dips?|chin.?ups?|muscle.?ups?|superman|tobata|amrap|emom|chipper|intervals?|hiit|metcon|conditioning|running|jogging|rowing|skiing|swimming|wall balls?|box jumps?|step.?ups?)\b/i, ["Chest"]],
];

// ---------- Schedule for the app ----------
/** One item as program text ("Bench Press 3x8-12", "Zone 2 Cardio 20 min"). */
export const itemLine = it => {
  if (it.protocol === "emom") return `EMOM ${it.rounds}: ${(it.movements || []).map(m => m.reps ? `${m.name} ${m.reps}` : m.name).join(", ")}`;
  if (it.protocol === "amrap") return `AMRAP ${it.minutes}: ${(it.movements || []).map(m => m.reps ? `${m.name} ${m.reps}` : m.name).join(", ")}`;
  if (it.protocol === "tabata") return `Tabata: ${(it.movements || []).map(m => m.name).join(", ")}`;
  if (it.protocol === "chipper") return `Chipper: ${(it.movements || []).map(m => m.reps ? `${m.name} ${m.reps}` : m.name).join(", ")}`;
  if (it.protocol === "myo") return `${it.name} Myo ${it.activation}+${it.miniSets}x${it.miniReps}`;
  if (it.protocol === "restpause") return `${it.name} Rest-Pause ${it.activation}`;
  return (it.kind === "power" || it.kind === "other" ? `${it.name} ${it.sets}x${it.reps}` : SP.itemText(it));
};
/** Week-1 schedule entries for the dashboard and Workouts list; the logger re-prescribes each day for the current week. */
export function toSchedule(program) {
  return program.days.map((d, i) => {
    const exercises = d.items.map(itemLine);
    return { id: newId(), dayIndex: i, dayOfWeek: d.weekday || `Day ${i + 1}`, workoutType: d.label, exercises, estimatedDuration: Math.round(minutesOf(d)) || program.answers.sessionLength,
      completed: false, plan: exercises.map(e => planFor(e, "3x8-12")), rir: program.meso.weeks[0].rir };
  });
}
export function mesoPhasesFor(program) { return program.meso.phases.map(p => ({ ...p })); }
export { parseTarget };

/**
 * Extra daily sessions (sessionsPerDay 2–4). Best-practice rules:
 *  - the second session is training, not a walk: on lift days the day's own isolation work splits off into a
 *    midday accessory session (same items moved, never copied, so weekly volume, MRV and joint accounting are
 *    untouched); at most ONE cardio session a day, and a day whose main session is already cardio never gets a
 *    second cardio session;
 *  - how many Zone 2 sessions follows the priority ranking (extraQuotas): zone 2 follows conditioning,
 *    fat loss and longevity (court sports get at least two for the aerobic base);
 *  - only effort counts as a session: lift days split work into a midday accessory session, everything else
 *    is Zone 2. Mobility, breathing and steps never stand alone: they ride inside sessions (warm-ups,
 *    finishers, ROM-targeted drills) or live on rest days. A day never repeats a kind, and a slot with
 *    nothing useful left stays empty.
 *  - with a daily time limit, extras share what the main session leaves (fitExtras); accessory days carry their own
 *    cap so later mesocycle weeks still fit the day.
 * Appended after the audit so the lifting checks see only the main sessions.
 */
const CARDIO_KINDS = new Set(["zone2", "intervals", "conditioning", "cardio"]);
/** Useful minimum and full length (minutes) of each extra session. */
export const EXTRA_MIN = { zone2: 20, accessory: 10 };
const extraFull = (k, a, w) => ({ zone2: a.age >= 55 || yearsOf(a) < 1 ? 20 : 30, accessory: 20 })[k];
/** Zone 2 full length with the RPE-driven adjustment applied (WORLD_CLASS_GAPS Objective 6). */
export const zone2Minutes = (a, w, delta = 0) => clamp(Math.round(extraFull("zone2", a, w) + delta), EXTRA_MIN.zone2, 45);
/** Zone 2 sessions a week by priority rank (index = rank, 0 = top). Mobility has no standalone sessions:
 *  mobility work lives inside sessions (warm-ups, finishers, ROM-targeted drills) and on rest days. */
const ZONE2_BY_RANK = { conditioning: [5, 4, 3, 2, 1, 0, 0], fatloss: [4, 3, 3, 2, 1, 0, 0], longevity: [3, 3, 2, 1, 1, 0, 0] };
export function extraQuotas(a, w = weightsOf(a)) {
  const r = id => a.priorities.indexOf(id);
  let zone2;
  if (a.priorityPercents) {
    const zScore = Math.max(w.conditioning || 0, 0.9 * (w.fatloss || 0), 0.7 * (w.longevity || 0));
    zone2 = zScore >= 0.55 ? 5 : zScore >= 0.35 ? 4 : zScore >= 0.22 ? 3 : zScore >= 0.12 ? 2 : zScore >= 0.06 ? 1 : 0;
  } else {
    zone2 = Math.max(...Object.entries(ZONE2_BY_RANK).map(([id, t]) => t[r(id)]));
  }
  // Court sports need an aerobic base for repeat sprints: at least two Zone 2 sessions a week.
  zone2 = Math.max(zone2, a.sport === "court" ? 2 : 0);
  return { zone2 };
}
/** Kinds of extra session for each main day: [[kind, ...], ...]. Only effort counts as a session:
 *  Zone 2 by priority, then the day's own work split into a midday accessory session. */
export function extrasPlan(days, a, w) {
  const slots = a.sessionsPerDay - 1, plan = days.map(() => []);
  if (slots <= 0) return plan;
  const q = extraQuotas(a, w);
  const hasCardio = d => CARDIO_KINDS.has(d.kind) || d.items.some(it => it.kind === "intervals" || (it.kind === "cardio" && it.minutes >= 15));
  // Spread q sessions evenly over the eligible days, preferring days that have no extra yet.
  const spread = (ok, n) => {
    let e = days.map((_, i) => i).filter(i => ok(i) && plan[i].length < slots);
    const free = e.filter(i => !plan[i].length);
    if (free.length >= n) e = free;
    n = Math.min(n, e.length);
    return Array.from({ length: n }, (_, k) => e[Math.floor((k + 0.5) * e.length / n)]);
  };
  for (const i of spread(i => !hasCardio(days[i]), q.zone2)) plan[i].push("zone2");
  for (const i of days.keys()) if (plan[i].length < slots && hasAccessoryMoves(days[i])) plan[i].push("accessory");
  return plan;
}
/** A lift day holding enough work to split a second session off: isolation first, else compounds from the end. */
const hasAccessoryMoves = d => {
  const lifts = d.items.filter(it => it.kind === "lift" && !it.superset);
  if (lifts.filter(it => !SP.isCompound(it.pattern)).length >= 2) return true;
  return lifts.reduce((s, it) => s + SP.duration(it), 0) >= 8;
};
/** Minutes for each planned extra inside `room`: full length if it fits, else shortened to its minimum,
 *  else dropped. room = Infinity when there is no daily limit. */
export function fitExtras(kinds, room, a, w, zone2Full) {
  const out = [];
  let used = 0;
  for (const k of kinds) {
    if (used + EXTRA_MIN[k] > room) continue;
    out.push({ kind: k, minutes: EXTRA_MIN[k] }); used += EXTRA_MIN[k];
  }
  // Minimums first so every extra that fits gets in; then top each up to full length, in order, with what's left.
  let left = room - used;
  for (const e of out) { const full = e.kind === "zone2" && zone2Full != null ? zone2Full : extraFull(e.kind, a, w); const add = Math.min(full - e.minutes, left); e.minutes += add; left -= add; }
  return out;
}
const TIME_OF_DAY = { accessory: "Midday", zone2: "Afternoon" };
const DAY_ORDER = ["accessory", "zone2"];
export function withSecondSessions(days, a, w, cfg, tier, zone2Full) {
  const plan = extrasPlan(days, a, w), out = [];
  let turn = days.filter(d => ["zone2", "intervals", "gentleIntervals", "mixed"].includes(d.kind)).length; // goals that rotate activities keep counting after the main days
  days.forEach((d, i) => {
    out.push(d);
    const room = a.dailyMinutes ? a.dailyMinutes - Math.max(a.sessionLength, Math.ceil(minutesOf(d))) : Infinity;
    // The accessory split claims room first: it is the day's own training, not filler.
    const accBudget = plan[i].includes("accessory") ? Math.min(extraFull("accessory", a, w), room) : 0;
    const moved = accBudget >= EXTRA_MIN.accessory ? splitAccessory(d, accBudget) : [];
    const kinds = plan[i].filter(k => k !== "accessory");
    const fitted = fitExtras(kinds, room - moved.reduce((s, it) => s + SP.duration(it), 0), a, w, zone2Full)
      .sort((x, y) => DAY_ORDER.indexOf(x.kind) - DAY_ORDER.indexOf(y.kind));
    let n = 2;
    if (moved.length) {
      const acc = { id: newId(), weekday: d.weekday, day: d.day, label: `${TIME_OF_DAY.accessory} · Accessories`, kind: "accessory", intensity: "easy", fatigue: 0, session: n++, items: moved };
      if (a.dailyMinutes) acc.cap = Math.ceil(minutesOf(acc));
      out.push(acc);
    }
    fitted.forEach((e, j) => out.push(extraSession(e.kind, e.minutes, d, a, w, cfg, tier, i * 4 + j, n + j, turn++)));
  });
  return out;
}
/** Move up to three lifts off the end of a main day into its accessory session: isolation first, then compounds
 *  if that's all there is. The same items relocated, never copied, so weekly sets, MRV and joint-repeat
 *  accounting are untouched. Needs two exercises and at least 8 minutes of work, else no second session. */
function splitAccessory(d, budget) {
  const fits = (x, take) => take.reduce((s, y) => s + SP.duration(y.it), 0) + SP.duration(x.it) <= budget + 1e-9;
  const all = d.items.map((it, i) => ({ it, i })).filter(x => x.it.kind === "lift"), first = all.find(x => SP.isCompound(x.it.pattern));
  // The main session keeps its main lifts, the lift its warm-up builds up to, and at least two lifts.
  const stays = x => x === first || x.it.essential || d.items.some(it => it.kind !== "lift" && it.name.includes(x.it.name));
  const lifts = all.filter(x => !x.it.superset && !stays(x)), most = Math.min(3, all.length - 2);
  const take = [];
  for (let k = lifts.length - 1; k >= 0 && take.length < most; k--) {
    if (SP.isCompound(lifts[k].it.pattern)) continue;
    if (fits(lifts[k], take)) take.unshift(lifts[k]);
  }
  if (take.length < 2) {
    for (let k = lifts.length - 1; k >= 0 && take.length < most; k--) {
      if (take.includes(lifts[k])) continue;
      if (fits(lifts[k], take)) take.unshift(lifts[k]);
    }
  }
  if (take.length < 2 || take.reduce((s, x) => s + SP.duration(x.it), 0) < 8) return []; // one exercise is not a session: it stays in the main one
  for (const x of take) d.items.splice(d.items.indexOf(x.it), 1);
  return take.map(x => x.it);
}
function extraSession(kind, minutes, d, a, w, cfg, tier, seed, n, turn = 0) {
  const lifts = d.items.filter(it => it.kind === "lift"), trained = SP.trainedOf(lifts);
  const c = SP.makeCtx({ ...cfg, sessionLength: 30, modalityDay: { legsSame: lifts.length > 0 && trained !== "upper", legsBefore: false, legsAfter: false, trained, k: turn } }); // the extra cardio goes after the day's lifting
  const tag = TIME_OF_DAY[kind];
  const base = { id: newId(), weekday: d.weekday, day: d.day, intensity: "easy", fatigue: 0, session: n };
  // 30 min is the evidence-based floor for a zone 2 session; older or beginner lifters start at 20. Afternoon: 6+ hours
  // after lifting keeps the interference effect on strength gains small.
  const warm = 5;
  return { ...base, label: `${tag} · Zone 2 Cardio`, kind: "zone2", items: [SP.item({ kind: "warmup", name: `Warm-up: Easy Build to Zone 2 (${SP.modalityFor(c, "zone2").name}: start very easy, raise the pace gradually)`, minutes: warm, aerobic: warm }), SP.zone2(minutes - warm, c)] };
}
/** Mobility blocks grow with how highly the player ranked mobility/longevity (5–12 min of the main session). */
const mobilityMinutes = w => Math.round(clamp(w.mobility * 25, 5, 12));

/** Joint-limit options carried in the saved config (old saves: no joint care unless the answers say so). */
export const jointOpts = cfg => ({ jointCare: !!cfg.jointCare, strengthFirst: !!cfg.strengthFirst });
/**
 * Veterans (10+ years) train a muscle hard twice a week at most: the two biggest days stay hard and any
 * further day for that muscle turns into light pump work (halved sets). Fewer hammerings, more intensity
 * where it counts — tenderness two days later stops being scheduled in.
 */
export function capVeteranFrequency(program) {
  if (yearsOf(program.answers) < 10) return program;
  for (const g of SP.MAJOR_GROUPS) {
    const days = program.days
      .filter(d => d.items.some(it => it.kind === "lift" && (it.muscles?.[g] || 0) >= 0.5))
      .map(d => ({ d, sets: d.items.filter(it => it.kind === "lift" && (it.muscles?.[g] || 0) >= 0.5).reduce((n, it) => n + (it.sets || 0), 0) }))
      .sort((a, b) => b.sets - a.sets);
    for (const { d } of days.slice(2)) {
      for (const it of d.items) {
        if (it.kind === "lift" && (it.muscles?.[g] || 0) >= 0.5 && (it.sets || 0) > 2) it.sets = 2; // light pump work, not a hammering
      }
    }
  }
  return program;
}
/**
 * Final pass: any exercise over its weekly joint limit (or an isolation pattern over the joint-care limit) is swapped,
 * on its later days, for the lowest-stress alternative of the same pattern the player can do; with no alternative an
 * isolation accessory is dropped. Compound lifts with no alternative stay (rare: tiny equipment lists).
 */
export function regulateRepeats(program) {
  const opts = jointOpts(program.config || {}), ctx = SP.makeCtx({ ...program.config, flagsFor: injuryFlags }), inj = program.answers.injuries || [];
  const liftDays = program.days.filter(d => d.items.some(it => it.kind === "lift"));
  for (let guard = 0; guard < 60; guard++) {
    const b = J.repeatBreaches(liftDays, opts)[0];
    if (!b) return program;
    const hit = d => d.items.findIndex(it => it.kind === "lift" && (b.name ? it.name === b.name : it.pattern === b.pattern));
    const day = liftDays.filter(d => hit(d) >= 0).at(-1), ii = hit(day), it = day.items[ii];
    const use = J.useFrom(liftDays, opts, { items: day.items.filter((_, k) => k !== ii) });
    const inDay = new Set(day.items.map(x => x.name));
    const alt = SP.CATALOG.filter(m => m.pattern === it.pattern && !inDay.has(m.name) && SP.usableGear(m, ctx.gear).length
      && !injuryFlags(m.name).some(f => inj.includes(f)) && (!ctx.jointSafe || m.longevity >= 0) && (!ctx.beginner || m.beginner)
      && (!m.skill || (ctx.skills ? ctx.skills.includes(m.skill) : !m.skillOnly)) && J.allowed(m, use))
      .sort((x, y) => J.peakStress(x) - J.peakStress(y) || SP.gearRank(x, ctx) - SP.gearRank(y, ctx))[0];
    if (alt) day.items[ii] = { ...it, name: alt.name, muscles: { ...alt.muscles }, gear: [...alt.gear], heavyLoad: it.heavyLoad && alt.heavy };
    else if (!SP.isCompound(it.pattern)) day.items.splice(ii, 1);
    else return program;
  }
  return program;
}
