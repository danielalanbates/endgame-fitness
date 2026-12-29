// rehab.mjs — an exercise plan for a sore or injured joint: four stages, what is in each, and when to move on.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Pure logic, no screens (views-rehab.mjs draws it). Sources, limits and what still needs a clinician's eye: Docs/REHAB.md.
// General education, not medical care and not a diagnosis. Rules that keep it safe:
//  - A red flag means no plan: the app says "see a clinician first" and the program trains everything else.
//  - Head, chest and abdomen never get a plan. The program works around them.
//  - Pain up to 3 out of 10 is allowed, 4 holds the stage, 5 or more steps back.
//  - Nobody moves on without at least three sessions, a minimum number of days and two quiet reports in a row.
const DAY = 864e5;

export const REHAB_AREAS = Object.freeze(["Shoulder", "Elbow", "Wrist", "Neck", "Low back", "Hip", "Knee", "Ankle"]);
export const hasPlan = area => REHAB_AREAS.includes(area);

export const STAGES = Object.freeze([
  { name: "Calm", goal: "Gentle movement while it settles." },
  { name: "Rebuild", goal: "Get your range and control back." },
  { name: "Strengthen", goal: "Load it a little more each week." },
  { name: "Return", goal: "Your usual lifts come back, starting light." },
]);

/** Any of these: no rehab plan until a clinician has looked at it. */
export const RED_FLAGS = Object.freeze([
  ["load", "I can't put weight on it or use it at all"],
  ["trauma", "It popped, looks out of shape, or swelled up fast after a fall or a hit"],
  ["nerve", "Numbness, tingling or weakness that stays"],
  ["unwell", "Fever, night pain that rest doesn't ease, or unexplained weight loss"],
  ["surgery", "Surgery or a fracture there in the last 6 months"],
  ["told", "A doctor or physical therapist told me not to load it"],
]);
/** Extra ones for the back: these need care today. */
export const BACK_FLAGS = Object.freeze([["cauda", "Numbness around the groin, or new bladder or bowel trouble"]]);
export const flagsFor = area => (area === "Low back" ? [...BACK_FLAGS, ...RED_FLAGS] : RED_FLAGS);
/** Not a question of its own: it follows from "severe" and "under 2 weeks". */
export const ACUTE_FLAG = Object.freeze(["acute", "Severe pain that started in the last 2 weeks"]);
const FLAG_IDS = new Set([...RED_FLAGS, ...BACK_FLAGS, ACUTE_FLAG].map(f => f[0]));
/** The danger signs in an intake: the ones ticked, and severe new pain. */
export const warningsOf = d => [...(d?.sore === "severe" && d?.since === "new" ? [ACUTE_FLAG[0]] : []), ...new Set((d?.flags || []).filter(f => f !== ACUTE_FLAG[0] && FLAG_IDS.has(f)))];
export const flagLabel = (area, id) => [ACUTE_FLAG, ...flagsFor(area)].find(([f]) => f === id)?.[1] || id;

export const SORENESS = Object.freeze([["none", "Not sore now"], ["mild", "Mild: I notice it"], ["moderate", "Moderate: it gets in the way"], ["severe", "Severe: it stops me"]]);
export const SINCE = Object.freeze([["new", "Under 2 weeks"], ["weeks", "2 to 12 weeks"], ["long", "Over 3 months"]]);

/** Every rehab move: how to do it, and what it needs. `alt` is used when the player does not have that gear. */
export const MOVES = Object.freeze({
  "Pendulum Swings": { how: ["Lean forward with your good hand on a table and let the sore arm hang.", "Rock your body so the arm swings in small circles.", "Keep the shoulder loose. Let gravity do the work."] },
  "Wall Slides": { how: ["Stand facing a wall with your forearms on it.", "Slide your arms up as far as feels easy, then back down.", "Keep your shoulders away from your ears."] },
  "Shoulder Blade Squeezes": { how: ["Sit or stand tall with your arms at your sides.", "Pull your shoulder blades back and slightly down.", "Hold for 3 seconds, then let go slowly."] },
  "Rotation Hold at the Wall": { how: ["Stand side-on to a wall, elbow bent 90° and tucked to your side.", "Press the back of your hand into the wall at about half effort.", "Hold steady and breathe. Nothing should move."] },
  "Band External Rotation": { gear: "bandHandle", alt: "Side-Lying External Rotation", how: ["Hold a light band with your elbow bent 90° and tucked to your side.", "Turn your forearm out, away from your belly.", "Take 3 seconds to come back."] },
  "Side-Lying External Rotation": { how: ["Lie on your good side, top elbow bent 90° and resting on your ribs.", "Lift your hand toward the ceiling without moving the elbow. A small water bottle is enough weight.", "Lower for 3 seconds."] },
  "Band Row": { gear: "bandHandle", alt: "Shoulder Blade Squeezes", how: ["Fix a band at chest height and hold both ends.", "Pull your elbows back past your ribs.", "Return slowly, shoulders down."] },
  "Band Pull-Apart": { gear: "bandHandle", alt: "Wall Slides", how: ["Hold a light band in front of you, arms nearly straight.", "Pull your hands apart until the band touches your chest.", "Return slowly."] },
  "Wall Push-up": { how: ["Stand an arm's length from a wall, hands at chest height.", "Lower your chest toward the wall, then push back.", "Step further away when it feels easy."] },
  "Counter Push-up": { how: ["Put your hands on a sturdy counter or bench.", "Lower with your body in one line, elbows about 45° from your sides.", "Go only as low as feels comfortable."] },
  "Light Raise in Front": { load: true, how: ["Hold a light weight, or nothing, thumb up.", "Raise your arm forward and slightly out to shoulder height.", "Lower for 3 seconds."] },
  "Slow Push-up": { how: ["Hands under your shoulders, body in one line.", "Take 3 seconds down, then push up.", "Drop to your knees or a bench if it gets sore."] },

  "Wrist Hold": { how: ["Rest your forearm on a table, palm down, hand over the edge.", "Hold your wrist level against light pressure from your other hand.", "Keep it steady. Nothing should move."] },
  "Soft Grip Squeeze": { how: ["Hold a rolled towel or soft ball.", "Squeeze gently for 5 seconds.", "Open your hand fully between squeezes."] },
  "Forearm Stretch": { how: ["Straighten your arm in front of you, palm down.", "Use your other hand to bend the wrist down until you feel a light stretch.", "Never push into pain."] },
  "Slow Wrist Lowering": { load: true, how: ["Rest your forearm on a table, palm down, holding a light weight.", "Use your other hand to help lift it.", "Lower on your own for 4 seconds."] },
  "Slow Wrist Curl": { load: true, how: ["Rest your forearm on a table, palm up, holding a light weight.", "Curl the wrist up.", "Lower for 4 seconds."] },
  "Forearm Turns": { load: true, how: ["Elbow bent 90° at your side, holding a light hammer or bottle by one end.", "Turn your palm up, then down, slowly.", "Keep the elbow still."] },
  "Farmer Hold": { how: ["Stand tall with a weight in each hand.", "Hold with a firm, even grip.", "Pick a weight you could hold for twice as long."] },
  "Wrist Circles": { how: ["Make slow circles with your hand, both ways.", "Stay in the range that feels easy."] },
  "Hand Weight Shifts": { how: ["Kneel with your hands on the floor under your shoulders.", "Rock forward a little so your hands take more weight, then back.", "Use a counter instead if the floor is sore."] },

  "Chin Tuck": { how: ["Sit tall and look straight ahead.", "Glide your head straight back, as if making a double chin.", "Hold for 5 seconds, then relax."] },
  "Slow Neck Turns": { how: ["Turn your head slowly to one side, as far as feels easy.", "Pause, then go to the other side.", "Stop short of pain. If you feel dizzy, stop."] },
  "Neck Press Hold": { how: ["Put your palm on your forehead.", "Press your head gently into your hand without moving.", "Repeat with your hand on each side and the back."] },
  "Lying Chin Tuck Lift": { how: ["Lie on your back and tuck your chin.", "Lift your head an inch off the floor and hold.", "Keep the chin tucked. Lower slowly."] },
  "Light Shrug": { load: true, how: ["Stand tall with a light weight in each hand, or none.", "Lift your shoulders toward your ears.", "Lower slowly."] },

  "Easy Walk": { how: ["Walk at a pace where you can talk.", "Shorten it if you get sore, and split it in two if that helps."] },
  "Cat-Cow Rocks": { how: ["Start on your hands and knees.", "Round your back, then let it dip, moving slowly with your breath.", "Stay in the range that feels easy."] },
  "Pelvic Tilt": { how: ["Lie on your back with your knees bent.", "Flatten your lower back into the floor by tightening your belly.", "Hold for 3 seconds, then relax."] },
  "Slow Bird Dog": { how: ["Start on your hands and knees.", "Reach one arm forward and the opposite leg back.", "Hold for 5 seconds without letting your hips tip."] },
  "Slow Dead Bug": { how: ["Lie on your back, arms up, knees over your hips.", "Lower one arm and the opposite heel toward the floor.", "Keep your lower back flat the whole time."] },
  "Side Plank on Knees": { how: ["Lie on your side, propped on your forearm, knees bent.", "Lift your hips so your body is straight from knees to shoulders.", "Hold and breathe."] },
  "Side Plank Hold": { how: ["Prop yourself on your forearm, legs straight.", "Lift your hips so your body makes one line.", "Drop to your knees if your form slips."] },
  "Hip Hinge with a Stick": { how: ["Hold a stick along your back, touching your head, upper back and tailbone.", "Push your hips back with soft knees, keeping all three points touching.", "Stand up by squeezing your glutes."] },
  "Light Suitcase Deadlift": { load: true, gear: "dumbbell", alt: "Hip Hinge with a Stick", how: ["Stand next to a light weight.", "Push your hips back, grip it and stand up tall.", "Lower it the same way. Switch sides."] },
  "Light Suitcase Carry": { gear: "dumbbell", alt: "Slow Bird Dog", how: ["Hold a light weight in one hand.", "Walk slowly without leaning.", "Switch hands."] },

  "Easy Glute Bridge": { how: ["Lie on your back, knees bent, feet flat.", "Squeeze your glutes and lift your hips.", "Hold for 2 seconds, then lower slowly."] },
  "One-Leg Glute Bridge": { how: ["Set up for a glute bridge and straighten one leg.", "Lift your hips with the other leg, keeping them level.", "Lower slowly."] },
  "Side Hip Press Hold": { how: ["Stand side-on to a wall with the near knee bent up against it.", "Press that knee into the wall at about half effort.", "Stand tall and hold."] },
  "Clamshell": { how: ["Lie on your side, knees bent, feet together.", "Lift the top knee without rolling your hips back.", "Lower slowly."] },
  "Side-Lying Leg Raise": { how: ["Lie on your side with your bottom knee bent.", "Lift your top leg, toes pointing forward.", "Lower for 3 seconds."] },
  "Sit to Stand": { how: ["Sit on a chair with your feet under your knees.", "Stand up without using your hands.", "Sit down slowly. Use a higher seat if it's sore."] },
  "Band Side Steps": { gear: "bandLoop", alt: "Side-Lying Leg Raise", how: ["Put a light band around your ankles or above your knees.", "Bend your knees a little and step sideways.", "Keep your toes forward and your hips level."] },
  "One-Leg Reach": { how: ["Stand on one leg with a soft knee.", "Tip forward from the hip as the other leg reaches back.", "Touch a chair if you lose your balance."] },

  "Thigh Squeeze": { how: ["Sit with your leg straight and a rolled towel under your knee.", "Press the knee down into the towel by tightening your thigh.", "Hold for 5 seconds."] },
  "Straight Leg Raise": { how: ["Lie on your back with one knee bent.", "Tighten the other thigh and lift that leg to the height of your bent knee.", "Lower slowly."] },
  "Heel Slides": { how: ["Lie on your back with your legs straight.", "Slide your heel toward you until it feels tight, not sore.", "Slide it back."] },
  "High Wall Sit": { how: ["Lean on a wall with your feet a step forward.", "Slide down about a quarter of the way, not to 90°.", "Hold. Go higher if your knees get sore."] },
  "Low Step-up": { how: ["Use a low, sturdy step.", "Put your whole foot on it and stand up with that leg.", "Lower slowly, knee over your middle toes."] },
  "Slow Step-down": { how: ["Stand on a low step on one leg.", "Bend that knee slowly until your other heel touches the floor.", "Push back up, hips level."] },
  "Short Split Squat": { how: ["Stand with one foot forward, holding on to something if you need to.", "Lower straight down only as far as it feels comfortable.", "Push up through your front foot."] },
  "Slow Bodyweight Squat": { how: ["Stand with your feet shoulder width apart.", "Take 3 seconds to sit down to a depth that feels comfortable.", "Stand up."] },
  "Reverse Lunge": { how: ["Step one foot back and lower until it feels challenging, not sore.", "Push back to standing through your front foot."] },
  "Small Hops": { how: ["Hop on both feet, just off the floor.", "Land softly with bent knees.", "Skip these if hopping hurts."] },

  "Ankle Pumps": { how: ["Sit with your leg out.", "Point your toes away, then pull them back toward you.", "Move at a steady pace."] },
  "Slow Ankle Circles": { how: ["Lift your foot off the floor.", "Draw slow circles with your toes, both ways."] },
  "Seated Heel Raise": { how: ["Sit with your feet flat.", "Lift your heels, pause, then lower slowly."] },
  "Towel Calf Stretch": { how: ["Sit with your leg straight and a towel around the ball of your foot.", "Pull gently until your calf feels a light stretch."] },
  "Band Ankle Turn-out": { gear: "bandLoop", alt: "Slow Ankle Circles", how: ["Loop a light band around your foot and fix the other end to the inside.", "Turn your foot outward against the band.", "Return slowly."] },
  "Two-Leg Heel Raise": { how: ["Stand with your hands on a wall for balance.", "Rise onto your toes.", "Lower for 3 seconds."] },
  "One-Leg Heel Raise": { how: ["Stand on one leg, hands on a wall.", "Rise onto your toes.", "Lower for 3 seconds. Help with the other foot if you need to."] },
  "One-Leg Balance": { how: ["Stand on one leg near a wall or counter.", "Keep your knee soft and your hips level.", "Touch down when you need to, then go again."] },
  "Knee to Wall": { how: ["Stand facing a wall, one foot a few inches back.", "Bend your knee toward the wall, keeping your heel down.", "Move your foot back as it gets easier."] },
  "Balance Reaches": { how: ["Stand on one leg with a soft knee.", "Reach your other foot forward, to the side, then back.", "Go only as far as you stay steady."] },
});

/** area → four stages → [move, dose]. Doses use the app's own shorthand: sets x reps, sets x seconds, or minutes. */
export const PLANS = Object.freeze({
  Shoulder: [
    [["Pendulum Swings", "2x30s"], ["Wall Slides", "2x10"], ["Rotation Hold at the Wall", "3x20s"], ["Shoulder Blade Squeezes", "2x10"]],
    [["Band External Rotation", "3x12"], ["Band Row", "3x12"], ["Wall Slides", "2x12"], ["Wall Push-up", "3x10"]],
    [["Band External Rotation", "3x15"], ["Light Raise in Front", "3x12"], ["Band Pull-Apart", "3x15"], ["Counter Push-up", "3x10"]],
    [["Band External Rotation", "2x15"], ["Band Pull-Apart", "2x15"], ["Slow Push-up", "2x8"]],
  ],
  Elbow: [
    [["Wrist Hold", "4x30s"], ["Soft Grip Squeeze", "2x10"], ["Forearm Stretch", "2x30s"]],
    [["Slow Wrist Lowering", "3x12"], ["Slow Wrist Curl", "3x12"], ["Forearm Turns", "2x10"]],
    [["Slow Wrist Lowering", "3x10"], ["Slow Wrist Curl", "3x10"], ["Forearm Turns", "3x10"], ["Farmer Hold", "3x20s"]],
    [["Slow Wrist Lowering", "2x12"], ["Farmer Hold", "3x30s"]],
  ],
  Wrist: [
    [["Wrist Circles", "2x10"], ["Soft Grip Squeeze", "2x10"], ["Forearm Stretch", "2x20s"]],
    [["Slow Wrist Curl", "3x12"], ["Slow Wrist Lowering", "3x12"], ["Forearm Turns", "2x10"]],
    [["Hand Weight Shifts", "3x10"], ["Slow Wrist Curl", "3x10"], ["Slow Wrist Lowering", "3x10"], ["Wall Push-up", "3x10"]],
    [["Hand Weight Shifts", "2x10"], ["Counter Push-up", "3x8"], ["Farmer Hold", "3x20s"]],
  ],
  Neck: [
    [["Chin Tuck", "2x10"], ["Slow Neck Turns", "2x8"], ["Shoulder Blade Squeezes", "2x10"]],
    [["Chin Tuck", "3x10"], ["Neck Press Hold", "3x10s"], ["Wall Slides", "2x10"]],
    [["Lying Chin Tuck Lift", "3x10s"], ["Band Row", "3x12"], ["Band Pull-Apart", "3x12"]],
    [["Lying Chin Tuck Lift", "2x15s"], ["Light Shrug", "3x12"], ["Band Row", "3x12"]],
  ],
  "Low back": [
    [["Easy Walk", "10 min"], ["Cat-Cow Rocks", "2x10"], ["Pelvic Tilt", "2x10"], ["Easy Glute Bridge", "2x10"]],
    [["Slow Bird Dog", "3x8"], ["Slow Dead Bug", "3x8"], ["Side Plank on Knees", "3x20s"], ["Easy Glute Bridge", "3x12"]],
    [["Hip Hinge with a Stick", "3x10"], ["Slow Bird Dog", "3x10"], ["Side Plank Hold", "3x20s"], ["One-Leg Glute Bridge", "3x8"]],
    [["Light Suitcase Deadlift", "3x10"], ["Side Plank Hold", "3x30s"], ["Light Suitcase Carry", "3x30s"]],
  ],
  Hip: [
    [["Side Hip Press Hold", "4x30s"], ["Easy Glute Bridge", "3x10"], ["Easy Walk", "10 min"]],
    [["Easy Glute Bridge", "3x12"], ["Clamshell", "3x12"], ["Sit to Stand", "3x8"]],
    [["Side-Lying Leg Raise", "3x12"], ["One-Leg Glute Bridge", "3x8"], ["Low Step-up", "3x8"], ["Band Side Steps", "3x12"]],
    [["Short Split Squat", "3x8"], ["One-Leg Reach", "3x8"], ["Band Side Steps", "3x12"]],
  ],
  Knee: [
    [["Thigh Squeeze", "3x10"], ["Straight Leg Raise", "3x10"], ["Heel Slides", "2x10"], ["Easy Glute Bridge", "3x10"]],
    [["High Wall Sit", "4x30s"], ["Side-Lying Leg Raise", "3x12"], ["Low Step-up", "3x8"], ["Two-Leg Heel Raise", "3x12"]],
    [["Slow Step-down", "3x8"], ["Short Split Squat", "3x8"], ["Side-Lying Leg Raise", "3x15"], ["One-Leg Heel Raise", "3x10"]],
    [["Slow Bodyweight Squat", "3x10"], ["Reverse Lunge", "3x8"], ["Balance Reaches", "2x6"], ["Small Hops", "3x8"]],
  ],
  Ankle: [
    [["Ankle Pumps", "2x20"], ["Slow Ankle Circles", "2x15"], ["Towel Calf Stretch", "2x30s"], ["Seated Heel Raise", "2x15"]],
    [["Band Ankle Turn-out", "3x15"], ["Two-Leg Heel Raise", "3x12"], ["One-Leg Balance", "3x30s"], ["Knee to Wall", "2x10"]],
    [["One-Leg Heel Raise", "3x10"], ["Balance Reaches", "3x6"], ["Slow Step-down", "3x8"], ["Knee to Wall", "2x12"]],
    [["One-Leg Heel Raise", "3x12"], ["Small Hops", "3x10"], ["Balance Reaches", "3x6"]],
  ],
});

export const PREFIX = "Rehab: ";
export const isRehab = name => String(name || "").startsWith(PREFIX);
export const moveOf = name => String(name || "").slice(PREFIX.length).replace(/\s+\d+(x\d+s?| min)$/i, "");
/** Moves done with a small weight. The rest only ask for reps or time. */
export const usesWeight = name => !!MOVES[moveOf(name)]?.load;
/** Minutes a dose takes, rest included. */
export const doseMinutes = dose => {
  const min = /^(\d+) min$/.exec(dose); if (min) return Number(min[1]);
  const m = /^(\d+)x(\d+)(s?)$/.exec(dose), work = m[3] ? Number(m[2]) : Number(m[2]) * 4;
  return Math.round(Number(m[1]) * (work + 25) / 6) / 10;
};

// ---------- Starting ----------
/** Where to start: under two weeks or moderately sore begins at the start; mild at Rebuild; quiet at Strengthen. */
export const startStage = ({ sore = "moderate", since = "new" } = {}) => (sore === "severe" || sore === "moderate" || since === "new" ? 1 : sore === "mild" ? 2 : 3);
/** A new plan from the three questions, or a blocked one when a red flag is ticked or the pain is severe and new. */
export function startPlan({ sore, since, flags = [] } = {}, now = Date.now()) {
  const ticked = warningsOf({ sore, since, flags });
  const plan = { sore, since, startedAt: now, stage: startStage({ sore, since }), stageAt: now, back: 0, scores: [] };
  return ticked.length ? { ...plan, flags: ticked } : plan;
}
const num = (v, lo, hi, d) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Math.max(lo, Math.min(hi, Number(v))) : d);
/** Saved plans, cleaned: known areas and fields only. A plan for an area that is not marked as an injury is dropped. */
export function normalizeRehab(raw, injuries = []) {
  const out = {};
  for (const [area, p] of Object.entries(raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {})) {
    if (!hasPlan(area) || !injuries.includes(area) || !p || typeof p !== "object") continue;
    const flags = [...new Set(Array.isArray(p.flags) ? p.flags : [])].filter(f => FLAG_IDS.has(f));
    out[area] = {
      sore: SORENESS.some(([v]) => v === p.sore) ? p.sore : "moderate", since: SINCE.some(([v]) => v === p.since) ? p.since : "weeks",
      startedAt: num(p.startedAt, 0, 9e12, 0), stage: Math.round(num(p.stage, 1, 4, 1)), stageAt: num(p.stageAt, 0, 9e12, 0), back: Math.round(num(p.back, 0, 99, 0)),
      scores: (Array.isArray(p.scores) ? p.scores : []).filter(s => Number.isFinite(s?.at) && Number.isFinite(s?.n)).slice(-20).map(s => ({ at: s.at, n: Math.round(num(s.n, 0, 10, 0)) })),
      ...(flags.length ? { flags } : {}),
      ...rampOf(p),
    };
  }
  return out;
}
export const isBlocked = plan => !!plan?.flags?.length;
/** Areas whose usual lifts are back (stage 4): they are no longer kept out, only lighter. */
export const returningAreas = rehab => Object.entries(rehab || {}).filter(([, p]) => !isBlocked(p) && p.stage === 4).map(([a]) => a);

/**
 * What a joint rests from completely, by movement pattern: while it calms down (stage 1), and for as long as a danger sign is ticked.
 * Later stages bring back the joint-friendly versions of these lifts; stage 4 brings back all of them, lighter.
 */
const RESTS = {
  Shoulder: ["hPush", "vPush", "vPull", "lateral", "rearDelt", "chestIso"], Elbow: ["hPush", "vPush", "hPull", "vPull", "biceps", "triceps"],
  Wrist: ["hPush", "vPush", "hPull", "vPull", "biceps", "triceps", "carry"], Neck: ["vPush", "carry"], "Low back": ["hinge", "carry"],
  Hip: ["squat", "lunge", "hinge", "glute"], Knee: ["squat", "lunge", "quadIso", "hamIso"], Ankle: ["squat", "lunge", "calf", "carry"],
};
const RESTS_ALSO = {
  Shoulder: ["Overhead Dumbbell Extensions", "Skull Crushers", "Diamond Push-ups", "Ab Wheel Rollouts", "Hanging Knee Raises", "Toes-to-Bar", "L-Sit Hold"],
  Elbow: ["Farmer's Carry", "Suitcase Carry", "Hanging Knee Raises", "Toes-to-Bar", "L-Sit Hold"],
  Wrist: ["Deadlifts", "Hanging Knee Raises", "Toes-to-Bar", "Kettlebell Swings"],
  Neck: ["Deadlifts", "Front Squats", "Barbell Rows", "Lateral Raises"],
  "Low back": ["Goblet Squats", "Pistol Squats", "Walking Lunges", "Toes-to-Bar", "Hanging Knee Raises", "L-Sit Hold", "Ab Wheel Rollouts", "Stability Ball Rollouts", "Barbell Hip Thrusts", "Overhead Press"],
  Hip: ["Toes-to-Bar", "Hanging Knee Raises", "L-Sit Hold"], Knee: ["Kettlebell Swings"], Ankle: ["Kettlebell Swings", "Single-Leg Hip Hinges"],
};
/** Names of the catalog lifts that stay out while a joint rests. `catalog`: [{ name, pattern }]. */
export const restingMoves = (rehab, catalog) => {
  const out = new Set();
  for (const [area, plan] of Object.entries(rehab || {})) if (RESTS[area] && (isBlocked(plan) || plan.stage === 1))
    for (const m of catalog) if (RESTS[area].includes(m.pattern) || RESTS_ALSO[area].includes(m.name)) out.add(m.name);
  return [...out];
};

// ---------- What to do ----------
/** The moves for a plan's stage, with what the player owns: [{ name, move, dose, how, minutes }]. `gear` is a list of owned gear ids. */
export function movesFor(area, plan, gear = []) {
  if (!hasPlan(area) || !plan || isBlocked(plan)) return [];
  const seen = new Set(), out = [];
  for (const [first, dose] of PLANS[area][Math.max(1, Math.min(4, plan.stage)) - 1]) {
    const m = MOVES[first], move = m.gear && !gear.includes(m.gear) ? m.alt : first;
    if (seen.has(move)) continue;
    seen.add(move);
    out.push({ name: PREFIX + move, move, dose, how: MOVES[move].how, minutes: doseMinutes(dose) });
  }
  return out;
}
/** Today's rehab across every plan, shortest useful list: at most six moves, shared between the areas. */
export function todaysMoves(rehab, gear = [], max = 6) {
  const lists = Object.entries(rehab || {}).map(([area, plan]) => movesFor(area, plan, gear).map(m => ({ ...m, area }))).filter(l => l.length);
  const out = [], seen = new Set();
  for (let i = 0; out.length < max && lists.some(l => i < l.length); i++)
    for (const l of lists) if (l[i] && out.length < max && !seen.has(l[i].move)) { seen.add(l[i].move); out.push(l[i]); }
  return out;
}

/** The name a rehab-only session is saved under. */
export const SESSION = "Rehab";
/** Today's rehab as a workout of its own, for rest days or for when rehab is all you do. Null when nothing is planned. */
export function sessionFor(rehab, gear = []) {
  const moves = todaysMoves(rehab, gear);
  return moves.length ? { workoutType: SESSION, exercises: moves.map(m => `${m.name} ${m.dose}`), estimatedDuration: Math.round(moves.reduce((n, m) => n + m.minutes, 0)) } : null;
}
/** The planned areas a finished session worked on. */
export const areasIn = (session, rehab) => Object.keys(rehab || {}).filter(a => !isBlocked(rehab[a]) && rehabDays([session], a, 0) > 0);
/** Is rehab for this joint worth doing today? Daily while it settles; every other day once the moves load it. */
export function dueToday(plan, sessions, area, now = Date.now()) {
  if (!plan || isBlocked(plan)) return false;
  const d = new Date(now); d.setHours(0, 0, 0, 0); if (plan.stage > 1) d.setDate(d.getDate() - 1);
  return rehabDays(sessions, area, d.getTime()) === 0;
}

// ---------- Moving on ----------
export const MIN_SESSIONS = 3;
export const minDays = stage => (stage === 1 ? 5 : 7);
/** Weeks in one stage before the app says to get it looked at. */
export const STUCK_DAYS = 42;
/** Days on which rehab for `area` was done since `from` (ms). A move shared by two areas counts for both. */
export function rehabDays(sessions, area, from) {
  const mine = new Set(PLANS[area]?.flat().flatMap(([m]) => [m, MOVES[m].alt]).filter(Boolean)), days = new Set();
  for (const s of sessions || []) {
    const at = new Date(s?.date).getTime();
    if (at >= from && (s.exercises || []).some(e => isRehab(e.name) && mine.has(moveOf(e.name)) && (e.sets || []).some(x => x.completed !== false))) days.add(new Date(at).toDateString());
  }
  return days.size;
}
/**
 * Where a plan goes next. `reports`: every pain report for the area as { at (ms), n (0–10) }: the score after rehab, check-ins and the pain log.
 * Returns { plan, change: "up" | "back" | "done" | null, need, seeClinician }. `need` says what is still missing before the next stage.
 */
export function review(plan, { reports = [], sessions = [], area } = {}, now = Date.now()) {
  if (!plan || isBlocked(plan)) return { plan, change: null, need: null, seeClinician: true };
  const list = [...(plan.scores || []), ...reports].filter(r => r.at >= plan.stageAt && r.at <= now + 3e5).sort((a, b) => a.at - b.at);
  const last = list.at(-1), done = rehabDays(sessions, area, plan.stageAt), days = Math.floor((now - plan.stageAt) / DAY);
  if (last && last.n >= 5) {
    const back = (plan.back || 0) + 1;
    return { plan: { ...plan, stage: Math.max(1, plan.stage - 1), stageAt: now, back, scores: [...(plan.scores || [])] }, change: "back", need: null, seeClinician: back >= 2 || last.n >= 7 };
  }
  const quiet = list.length >= 2 && list.slice(-2).every(r => r.n <= 3), limit = plan.stage === 4 ? returnDays(plan) : minDays(plan.stage);
  const seeClinician = (plan.back || 0) >= 2 || days >= STUCK_DAYS;
  if (done >= MIN_SESSIONS && days >= limit && quiet) {
    if (plan.stage === 4) return { plan, change: "done", need: null, seeClinician: false };
    return { plan: { ...plan, stage: plan.stage + 1, stageAt: now }, change: "up", need: null, seeClinician: false };
  }
  return { plan, change: null, seeClinician, need: { sessions: Math.max(0, MIN_SESSIONS - done), days: Math.max(0, limit - days), quiet, sore: !!last && last.n === 4 } };
}
/** One line on what moves the plan forward. */
export function needText(need, stage) {
  if (!need) return "";
  const n = (v, w) => `${v} more ${w}${v === 1 ? "" : "s"}`, bits = [];
  if (need.sessions) bits.push(n(need.sessions, "session"));
  if (need.days) bits.push(n(need.days, "day"));
  if (!need.quiet) bits.push(need.sore ? "two sessions in a row at 3 out of 10 or less" : "a soreness score after your last two sessions");
  const to = stage === 4 ? "To finish" : `To reach ${STAGES[stage]?.name}`;
  return bits.length ? `${to}: ${bits.join(", ")}.` : "";
}

// ---------- Coming back to the usual lifts ----------
export const RETURN_START = 0.6;
export const RETURN_STEP = 0.1;
/**
 * Easing an injury back in from the injury guide skips to stage 4 with a ramp set by the goal level (pain-hold.mjs holdLevel):
 * the further along the player, the higher the first week and the faster the climb. The full return takes about as long as
 * that level's pain hold (beginner 28 days, intermediate 21, advanced 14, competitor 7).
 */
export const EASE_RAMPS = Object.freeze({
  beginner: Object.freeze({ start: 0.6, step: 0.1 }),
  intermediate: Object.freeze({ start: 0.7, step: 0.1 }),
  advanced: Object.freeze({ start: 0.7, step: 0.15 }),
  competitor: Object.freeze({ start: 0.8, step: 0.2 }),
});
/** A plan's own ramp, cleaned; empty when it uses the usual 60% and 10% a week. */
export function rampOf(p) {
  const start = Number(p?.start), step = Number(p?.step);
  return Number.isFinite(start) && Number.isFinite(step) && start >= 0.5 && start <= 0.95 && step >= 0.05 && step <= 0.5
    ? { start: Math.round(start * 100) / 100, step: Math.round(step * 100) / 100 } : {};
}
const rampFor = plan => ({ start: RETURN_START, step: RETURN_STEP, ...rampOf(plan) });
/** Whole weeks from the first lighter week to full weight. */
export const returnWeeks = plan => { const r = rampFor(plan); return Math.max(1, Math.ceil((1 - r.start) / r.step - 1e-9)); };
/** Days stage 4 lasts at least: 28 for the usual ramp. */
export const returnDays = plan => returnWeeks(plan) * 7;
/** Share of the old weight in stage 4: 60% the first week and 10% more each week, unless the plan carries its own ramp. */
export const returnShare = (plan, now = Date.now()) => {
  const r = rampFor(plan), weeks = Math.max(0, Math.floor((now - plan.stageAt) / (7 * DAY)));
  return Math.min(1, Math.round((r.start + r.step * weeks) * 100) / 100);
};
/** For a lift that loads `flags`: the lightest share any returning area asks for, and when that return began. Null when none applies. */
export function easing(rehab, flags = [], now = Date.now()) {
  let out = null;
  for (const area of returningAreas(rehab)) if (flags.includes(area)) {
    const share = returnShare(rehab[area], now);
    if (share < 1 && (!out || share < out.share)) out = { area, share, from: rehab[area].stageAt };
  }
  return out;
}
