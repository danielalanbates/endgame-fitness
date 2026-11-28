// programs.mjs — Endgame Fitness web port of ProgramsMeso.swift, ProgramTargetParser
// (ProgressionEngine.swift) and the program generators in WorkoutTrackerMac_Enhanced.swift.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.

/** ProgramCatalog.all, extracted mechanically from ProgramsMeso.swift. */
export const CATALOG_SOURCE = 
[
 {
  "name": "Push-Pull-Legs",
  "description": "Classic 3-day split focusing on push, pull, and leg movements",
  "daysPerWeek": 3,
  "difficulty": "Intermediate",
  "goal": "Muscle Building",
  "icon": "💪",
  "scheme": "3x8-12",
  "days": [
   {
    "dayOfWeek": "Monday",
    "workoutType": "Push Day",
    "exercises": [
     "Bench Press",
     "Overhead Press",
     "Incline Dumbbell Press",
     "Tricep Dips"
    ],
    "estimatedDuration": 60
   },
   {
    "dayOfWeek": "Wednesday",
    "workoutType": "Pull Day",
    "exercises": [
     "Deadlift",
     "Pull-ups",
     "Barbell Rows",
     "Face Pulls"
    ],
    "estimatedDuration": 60
   },
   {
    "dayOfWeek": "Friday",
    "workoutType": "Leg Day",
    "exercises": [
     "Squats",
     "Romanian Deadlifts",
     "Leg Press",
     "Calf Raises"
    ],
    "estimatedDuration": 60
   }
  ]
 },
 {
  "name": "PPL x6",
  "description": "6-day push/pull/legs for maximum weekly volume",
  "daysPerWeek": 6,
  "difficulty": "Advanced",
  "goal": "Muscle Building",
  "icon": "🔱",
  "scheme": "3x8-12",
  "days": [
   {
    "dayOfWeek": "Monday",
    "workoutType": "Push A",
    "exercises": [
     "Bench Press",
     "Overhead Press",
     "Cable Flyes",
     "Tricep Pushdowns"
    ],
    "estimatedDuration": 60
   },
   {
    "dayOfWeek": "Tuesday",
    "workoutType": "Pull A",
    "exercises": [
     "Deadlift",
     "Pull-ups",
     "Seated Rows",
     "Barbell Curls"
    ],
    "estimatedDuration": 60
   },
   {
    "dayOfWeek": "Wednesday",
    "workoutType": "Legs A",
    "exercises": [
     "Squats",
     "Leg Press",
     "Leg Curls",
     "Calf Raises"
    ],
    "estimatedDuration": 60
   },
   {
    "dayOfWeek": "Thursday",
    "workoutType": "Push B",
    "exercises": [
     "Incline Bench Press",
     "Dumbbell Shoulder Press",
     "Lateral Raises",
     "Overhead Tricep Extension"
    ],
    "estimatedDuration": 60
   },
   {
    "dayOfWeek": "Friday",
    "workoutType": "Pull B",
    "exercises": [
     "Barbell Rows",
     "Lat Pulldowns",
     "Face Pulls",
     "Hammer Curls"
    ],
    "estimatedDuration": 60
   },
   {
    "dayOfWeek": "Saturday",
    "workoutType": "Legs B",
    "exercises": [
     "Front Squats",
     "Romanian Deadlifts",
     "Walking Lunges",
     "Seated Calf Raises"
    ],
    "estimatedDuration": 60
   }
  ]
 },
 {
  "name": "Upper-Lower Split",
  "description": "4-day program alternating between upper and lower body",
  "daysPerWeek": 4,
  "difficulty": "Intermediate",
  "goal": "Strength & Size",
  "icon": "⚡",
  "scheme": "3x6-10",
  "days": [
   {
    "dayOfWeek": "Monday",
    "workoutType": "Upper Body",
    "exercises": [
     "Bench Press",
     "Barbell Rows",
     "Overhead Press",
     "Pull-ups"
    ],
    "estimatedDuration": 60
   },
   {
    "dayOfWeek": "Tuesday",
    "workoutType": "Lower Body",
    "exercises": [
     "Squats",
     "Romanian Deadlifts",
     "Leg Press",
     "Leg Curls"
    ],
    "estimatedDuration": 60
   },
   {
    "dayOfWeek": "Thursday",
    "workoutType": "Upper Body",
    "exercises": [
     "Incline Dumbbell Press",
     "Seated Rows",
     "Lateral Raises",
     "Barbell Curls"
    ],
    "estimatedDuration": 60
   },
   {
    "dayOfWeek": "Friday",
    "workoutType": "Lower Body",
    "exercises": [
     "Deadlift",
     "Front Squats",
     "Walking Lunges",
     "Calf Raises"
    ],
    "estimatedDuration": 60
   }
  ]
 },
 {
  "name": "Full Body 3x",
  "description": "Train your entire body 3 times per week",
  "daysPerWeek": 3,
  "difficulty": "Beginner",
  "goal": "General Fitness",
  "icon": "🏋️",
  "scheme": "3x8-12",
  "days": [
   {
    "dayOfWeek": "Monday",
    "workoutType": "Full Body A",
    "exercises": [
     "Squats",
     "Bench Press",
     "Barbell Rows",
     "Plank"
    ],
    "estimatedDuration": 60
   },
   {
    "dayOfWeek": "Wednesday",
    "workoutType": "Full Body B",
    "exercises": [
     "Deadlift",
     "Overhead Press",
     "Pull-ups",
     "Lunges"
    ],
    "estimatedDuration": 60
   },
   {
    "dayOfWeek": "Friday",
    "workoutType": "Full Body C",
    "exercises": [
     "Leg Press",
     "Incline Dumbbell Press",
     "Seated Rows",
     "Farmer's Carry"
    ],
    "estimatedDuration": 60
   }
  ]
 },
 {
  "name": "Starting Strength",
  "description": "The classic barbell novice program: squat every session",
  "daysPerWeek": 3,
  "difficulty": "Beginner",
  "goal": "Strength",
  "icon": "🐣",
  "scheme": "3x5",
  "days": [
   {
    "dayOfWeek": "Monday",
    "workoutType": "Workout A",
    "exercises": [
     "Squats",
     "Bench Press",
     "Deadlift"
    ],
    "estimatedDuration": 45
   },
   {
    "dayOfWeek": "Wednesday",
    "workoutType": "Workout B",
    "exercises": [
     "Squats",
     "Overhead Press",
     "Power Cleans"
    ],
    "estimatedDuration": 45
   },
   {
    "dayOfWeek": "Friday",
    "workoutType": "Workout A",
    "exercises": [
     "Squats",
     "Bench Press",
     "Deadlift"
    ],
    "estimatedDuration": 45
   }
  ]
 },
 {
  "name": "5x5 Strength",
  "description": "Five sets of five on the big compound lifts",
  "daysPerWeek": 3,
  "difficulty": "Intermediate",
  "goal": "Strength",
  "icon": "🖐️",
  "scheme": "5x5",
  "days": [
   {
    "dayOfWeek": "Monday",
    "workoutType": "Heavy Day",
    "exercises": [
     "Squats",
     "Bench Press",
     "Barbell Rows"
    ],
    "estimatedDuration": 60
   },
   {
    "dayOfWeek": "Wednesday",
    "workoutType": "Volume Day",
    "exercises": [
     "Squats",
     "Overhead Press",
     "Deadlift"
    ],
    "estimatedDuration": 60
   },
   {
    "dayOfWeek": "Friday",
    "workoutType": "Intensity Day",
    "exercises": [
     "Squats",
     "Bench Press",
     "Barbell Rows"
    ],
    "estimatedDuration": 60
   }
  ]
 },
 {
  "name": "Powerlifting Peaking",
  "description": "Squat, bench, deadlift focus with heavy triples and doubles",
  "daysPerWeek": 4,
  "difficulty": "Advanced",
  "goal": "Strength",
  "icon": "🐘",
  "scheme": "4x3",
  "days": [
   {
    "dayOfWeek": "Monday",
    "workoutType": "Squat Day",
    "exercises": [
     "Squats",
     "Pause Squats",
     "Leg Press",
     "Ab Wheel"
    ],
    "estimatedDuration": 75
   },
   {
    "dayOfWeek": "Tuesday",
    "workoutType": "Bench Day",
    "exercises": [
     "Bench Press",
     "Close-Grip Bench Press",
     "Dumbbell Rows",
     "Tricep Pushdowns"
    ],
    "estimatedDuration": 75
   },
   {
    "dayOfWeek": "Thursday",
    "workoutType": "Deadlift Day",
    "exercises": [
     "Deadlift",
     "Deficit Deadlifts",
     "Barbell Rows",
     "Back Extensions"
    ],
    "estimatedDuration": 75
   },
   {
    "dayOfWeek": "Saturday",
    "workoutType": "Accessory Day",
    "exercises": [
     "Incline Bench Press",
     "Pull-ups",
     "Lateral Raises",
     "Barbell Curls"
    ],
    "estimatedDuration": 60
   }
  ]
 },
 {
  "name": "Bodybuilding Bro Split",
  "description": "One muscle group per day, maximum pump",
  "daysPerWeek": 5,
  "difficulty": "Intermediate",
  "goal": "Muscle Building",
  "icon": "🏆",
  "scheme": "4x8-12",
  "days": [
   {
    "dayOfWeek": "Monday",
    "workoutType": "Chest Day",
    "exercises": [
     "Bench Press",
     "Incline Dumbbell Press",
     "Cable Flyes",
     "Push-ups"
    ],
    "estimatedDuration": 60
   },
   {
    "dayOfWeek": "Tuesday",
    "workoutType": "Back Day",
    "exercises": [
     "Deadlift",
     "Lat Pulldowns",
     "Seated Rows",
     "Face Pulls"
    ],
    "estimatedDuration": 60
   },
   {
    "dayOfWeek": "Wednesday",
    "workoutType": "Shoulder Day",
    "exercises": [
     "Overhead Press",
     "Lateral Raises",
     "Rear Delt Flyes",
     "Shrugs"
    ],
    "estimatedDuration": 60
   },
   {
    "dayOfWeek": "Thursday",
    "workoutType": "Leg Day",
    "exercises": [
     "Squats",
     "Leg Press",
     "Leg Curls",
     "Calf Raises"
    ],
    "estimatedDuration": 60
   },
   {
    "dayOfWeek": "Friday",
    "workoutType": "Arm Day",
    "exercises": [
     "Barbell Curls",
     "Tricep Dips",
     "Hammer Curls",
     "Overhead Tricep Extension"
    ],
    "estimatedDuration": 60
   }
  ]
 },
 {
  "name": "Circuit Training",
  "description": "High-intensity circuits for fat loss and conditioning",
  "daysPerWeek": 3,
  "difficulty": "Beginner",
  "goal": "Fat Loss",
  "icon": "🔥",
  "scheme": "3x12-15",
  "days": [
   {
    "dayOfWeek": "Monday",
    "workoutType": "Full Body Circuit",
    "exercises": [
     "Squats",
     "Push-ups",
     "Lunges",
     "Rows"
    ],
    "estimatedDuration": 45
   },
   {
    "dayOfWeek": "Wednesday",
    "workoutType": "HIIT Cardio",
    "exercises": [
     "Burpees",
     "Mountain Climbers",
     "Jump Squats",
     "Plank"
    ],
    "estimatedDuration": 30
   },
   {
    "dayOfWeek": "Friday",
    "workoutType": "Full Body Circuit",
    "exercises": [
     "Deadlifts",
     "Bench Press",
     "Pull-ups",
     "Leg Press"
    ],
    "estimatedDuration": 45
   }
  ]
 },
 {
  "name": "Fat Loss Shred",
  "description": "Lifting plus metabolic finishers, 4 days",
  "daysPerWeek": 4,
  "difficulty": "Intermediate",
  "goal": "Fat Loss",
  "icon": "🥵",
  "scheme": "3x10-15",
  "days": [
   {
    "dayOfWeek": "Monday",
    "workoutType": "Upper + Finisher",
    "exercises": [
     "Bench Press",
     "Barbell Rows",
     "Overhead Press",
     "Battle Ropes"
    ],
    "estimatedDuration": 50
   },
   {
    "dayOfWeek": "Tuesday",
    "workoutType": "Lower + Finisher",
    "exercises": [
     "Squats",
     "Romanian Deadlifts",
     "Walking Lunges",
     "Sled Push"
    ],
    "estimatedDuration": 50
   },
   {
    "dayOfWeek": "Thursday",
    "workoutType": "Upper + Finisher",
    "exercises": [
     "Incline Dumbbell Press",
     "Pull-ups",
     "Lateral Raises",
     "Burpees"
    ],
    "estimatedDuration": 50
   },
   {
    "dayOfWeek": "Friday",
    "workoutType": "Lower + Finisher",
    "exercises": [
     "Deadlift",
     "Leg Press",
     "Jump Squats",
     "Mountain Climbers"
    ],
    "estimatedDuration": 50
   }
  ]
 },
 {
  "name": "Athlete Performance",
  "description": "Power, speed, and strength for sport",
  "daysPerWeek": 4,
  "difficulty": "Advanced",
  "goal": "Athleticism",
  "icon": "🥇",
  "scheme": "4x4-6",
  "days": [
   {
    "dayOfWeek": "Monday",
    "workoutType": "Power Lower",
    "exercises": [
     "Power Cleans",
     "Box Jumps",
     "Squats",
     "Nordic Curls"
    ],
    "estimatedDuration": 60
   },
   {
    "dayOfWeek": "Tuesday",
    "workoutType": "Power Upper",
    "exercises": [
     "Push Press",
     "Medicine Ball Throws",
     "Weighted Pull-ups",
     "Plank"
    ],
    "estimatedDuration": 60
   },
   {
    "dayOfWeek": "Thursday",
    "workoutType": "Strength Lower",
    "exercises": [
     "Deadlift",
     "Front Squats",
     "Walking Lunges",
     "Calf Raises"
    ],
    "estimatedDuration": 60
   },
   {
    "dayOfWeek": "Friday",
    "workoutType": "Strength Upper",
    "exercises": [
     "Bench Press",
     "Barbell Rows",
     "Overhead Press",
     "Face Pulls"
    ],
    "estimatedDuration": 60
   }
  ]
 },
 {
  "name": "Olympic Lifting",
  "description": "Snatch and clean & jerk technique plus strength",
  "daysPerWeek": 4,
  "difficulty": "Advanced",
  "goal": "Power",
  "icon": "🏋️‍♀️",
  "scheme": "5x3",
  "days": [
   {
    "dayOfWeek": "Monday",
    "workoutType": "Snatch Day",
    "exercises": [
     "Snatch",
     "Overhead Squats",
     "Snatch Pulls",
     "Core Work"
    ],
    "estimatedDuration": 75
   },
   {
    "dayOfWeek": "Tuesday",
    "workoutType": "Clean & Jerk Day",
    "exercises": [
     "Clean and Jerk",
     "Front Squats",
     "Push Press",
     "Pull-ups"
    ],
    "estimatedDuration": 75
   },
   {
    "dayOfWeek": "Thursday",
    "workoutType": "Strength Day",
    "exercises": [
     "Squats",
     "Deadlift",
     "Strict Press",
     "Barbell Rows"
    ],
    "estimatedDuration": 75
   },
   {
    "dayOfWeek": "Saturday",
    "workoutType": "Technique Day",
    "exercises": [
     "Hang Snatch",
     "Hang Cleans",
     "Jerk Dips",
     "Ab Wheel"
    ],
    "estimatedDuration": 60
   }
  ]
 },
 {
  "name": "Calisthenics Foundations",
  "description": "Bodyweight-only strength you can do anywhere",
  "daysPerWeek": 3,
  "difficulty": "Beginner",
  "goal": "General Fitness",
  "icon": "🤸",
  "scheme": "3x6-12",
  "days": [
   {
    "dayOfWeek": "Monday",
    "workoutType": "Push",
    "exercises": [
     "Push-ups",
     "Pike Push-ups",
     "Dips",
     "Plank"
    ],
    "estimatedDuration": 40
   },
   {
    "dayOfWeek": "Wednesday",
    "workoutType": "Pull",
    "exercises": [
     "Pull-ups",
     "Inverted Rows",
     "Chin-ups",
     "Hollow Hold"
    ],
    "estimatedDuration": 40
   },
   {
    "dayOfWeek": "Friday",
    "workoutType": "Legs & Core",
    "exercises": [
     "Pistol Squat Progressions",
     "Walking Lunges",
     "Glute Bridges",
     "Hanging Leg Raises"
    ],
    "estimatedDuration": 40
   }
  ]
 },
 {
  "name": "Longevity & Mobility",
  "description": "Joint-friendly strength, balance, and mobility for the long game",
  "daysPerWeek": 3,
  "difficulty": "Beginner",
  "goal": "Longevity",
  "icon": "🛡️",
  "scheme": "3x8-12",
  "days": [
   {
    "dayOfWeek": "Monday",
    "workoutType": "Strength + Balance",
    "exercises": [
     "Goblet Squats",
     "Dumbbell Press",
     "Single-Leg Romanian Deadlifts",
     "Farmer's Carry"
    ],
    "estimatedDuration": 45
   },
   {
    "dayOfWeek": "Wednesday",
    "workoutType": "Zone 2 + Core",
    "exercises": [
     "Incline Walk",
     "Dead Bug",
     "Bird Dog",
     "Side Plank"
    ],
    "estimatedDuration": 45
   },
   {
    "dayOfWeek": "Friday",
    "workoutType": "Full Body + Mobility",
    "exercises": [
     "Trap Bar Deadlift",
     "Seated Rows",
     "Step-ups",
     "Mobility Flow"
    ],
    "estimatedDuration": 45
   }
  ]
 },
 {
  "name": "Time-Crunched 2x",
  "description": "Two efficient full-body sessions a week",
  "daysPerWeek": 2,
  "difficulty": "Beginner",
  "goal": "General Fitness",
  "icon": "⏱️",
  "scheme": "3x6-10",
  "days": [
   {
    "dayOfWeek": "Tuesday",
    "workoutType": "Full Body A",
    "exercises": [
     "Squats",
     "Bench Press",
     "Barbell Rows",
     "Plank"
    ],
    "estimatedDuration": 40
   },
   {
    "dayOfWeek": "Saturday",
    "workoutType": "Full Body B",
    "exercises": [
     "Deadlift",
     "Overhead Press",
     "Pull-ups",
     "Walking Lunges"
    ],
    "estimatedDuration": 40
   }
  ]
 },
 {
  "name": "Home Dumbbell Only",
  "description": "Complete program with just a pair of dumbbells",
  "daysPerWeek": 3,
  "difficulty": "Beginner",
  "goal": "Muscle Building",
  "icon": "🏠",
  "scheme": "3x10-15",
  "days": [
   {
    "dayOfWeek": "Monday",
    "workoutType": "Upper",
    "exercises": [
     "Dumbbell Bench Press",
     "Dumbbell Rows",
     "Dumbbell Shoulder Press",
     "Hammer Curls"
    ],
    "estimatedDuration": 45
   },
   {
    "dayOfWeek": "Wednesday",
    "workoutType": "Lower",
    "exercises": [
     "Goblet Squats",
     "Dumbbell Romanian Deadlifts",
     "Walking Lunges",
     "Calf Raises"
    ],
    "estimatedDuration": 45
   },
   {
    "dayOfWeek": "Friday",
    "workoutType": "Full Body",
    "exercises": [
     "Dumbbell Thrusters",
     "Renegade Rows",
     "Split Squats",
     "Overhead Tricep Extension"
    ],
    "estimatedDuration": 45
   }
  ]
 }
];

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** ProgramTargetParser.parse */
const PATTERNS = [
  [/\s+(\d{1,2})\s*[x×]\s*(\d{1,3})\s*[-–]\s*(\d{1,3})$/i, n => ({ sets: n[0], repMin: n[1], repMax: n[2] })],
  [/\s+(\d{1,2})\s*[x×]\s*(\d{1,4})\s*s(?:ec)?$/i, n => ({ sets: n[0], seconds: n[1] })],
  [/\s+(\d{1,2})\s*[x×]\s*(\d{1,4})\s*m$/i, n => ({ sets: n[0] })],
  [/\s+(\d{1,2})\s*[x×]\s*(\d{1,3})\+?$/i, n => ({ sets: n[0], repMin: n[1], repMax: n[1] })],
  [/\s+(\d{1,3})\s*min(?:utes?)?$/i, n => ({ sets: 1, seconds: n[0] * 60 })],
  [/\s+(\d{1,3})\s*[-–]\s*(\d{1,3})$/i, n => ({ repMin: n[0], repMax: n[1] })],
];
export function parseTarget(raw) {
  const text = String(raw).trim();
  for (const [rx, build] of PATTERNS) {
    const m = rx.exec(text);
    if (!m) continue;
    const plan = { name: text.slice(0, m.index).trim(), ...build(m.slice(1).map(Number)) };
    if (plan.repMin != null && plan.repMax != null && plan.repMin > plan.repMax) [plan.repMin, plan.repMax] = [plan.repMax, plan.repMin];
    if (!plan.name) return { name: text };
    return plan;
  }
  return { name: text };
}
export const hasTarget = p => p.sets != null || p.repMin != null || p.seconds != null;

/** PlannedExercise.schemeText: "4 × 8–12", "3 × 30s", "10 min". */
export function schemeText(p) {
  if (p.seconds != null) {
    if ((p.sets ?? 1) <= 1 && p.seconds >= 60 && p.seconds % 60 === 0) return `${p.seconds / 60} min`;
    return `${p.sets ?? 1} × ${p.seconds}s`;
  }
  if (p.repMin != null) {
    const reps = p.repMax != null && p.repMax !== p.repMin ? `${p.repMin}–${p.repMax}` : `${p.repMin}`;
    return p.sets != null ? `${p.sets} × ${reps}` : `${reps} reps`;
  }
  return p.sets != null ? `${p.sets} sets` : "";
}

/** Word-level normaliser from ExerciseLibrary.normalize (plural stripping simplified). */
export function normalizeName(text) {
  let s = String(text).toLowerCase().replace(/&/g, " and ").replace(/[’']/g, "");
  s = s.replace(/[^\p{L}\p{N}]+/gu, " ");
  return s.split(" ").filter(Boolean).map(w => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w)).join(" ");
}

const TIMED_PHRASES = ["plank", "hold", "wall sit", "side bridge", "dead hang", "cardio", "mobility", "stretch", "flow", "yoga",
  "incline walk", "jog", "jogging", "run", "running", "treadmill", "bike", "cycling", "elliptical", "min", "minute",
  "battle rope", "battling rope", "sled push", "sled drag", "carry", "warm up", "cool down", "brisk walk", "easy walk",
  "foam rolling", "breathing"];
/** ExerciseLibrary.inferTracking (name-only path plus library entry when known). */
export function inferTracking(name, entry) {
  if (entry && (entry.category === "cardio" || entry.category === "stretching")) return "timed";
  const words = " " + normalizeName(parseTarget(name).name) + " ";
  const has = p => words.includes(" " + normalizeName(p) + " ");
  if (TIMED_PHRASES.some(has)) return "timed";
  if (entry) {
    if (entry.force === "static" && (!entry.equipment || entry.equipment === "body only")) return "timed";
    if (entry.equipment === "body only") return "bodyweight";
    return "weighted";
  }
  if (["push up", "pull up", "chin up", "dip", "burpee", "lunge", "jumping jack", "mountain climber", "inverted row", "bodyweight", "air squat", "glute bridge", "step up", "jump squat", "box jump", "jump rope", "pike push up", "handstand push up", "sit up", "crunch"].some(has)) return "bodyweight";
  return "weighted";
}

/** CatalogProgram.plan(for:scheme:) */
export function planFor(name, scheme) {
  const parsed = parseTarget(name);
  if (hasTarget(parsed)) return parsed;
  const lower = name.toLowerCase();
  if (inferTracking(name) === "timed") {
    const long = ["walk", "cardio", "flow", "zone", "run", "bike", "mobility"].some(k => lower.includes(k));
    return { name, sets: long ? 1 : 3, seconds: long ? 600 : 30 };
  }
  if (["carry", "farmer", "sled"].some(k => lower.includes(k))) return { name, sets: 3 };
  return { ...parseTarget(`${name} ${scheme}`), name };
}

let uid = 0;
export const newId = () => (globalThis.crypto?.randomUUID?.() ?? `id-${Date.now()}-${++uid}`);

export const CATALOG = CATALOG_SOURCE.map(p => ({
  ...p,
  days: p.days.map(d => ({ ...d, plan: d.exercises.map(e => planFor(e, p.scheme)) })),
}));

export function scheduleFromCatalog(program) {
  return program.days.map(d => ({ id: newId(), dayOfWeek: d.dayOfWeek, workoutType: d.workoutType, exercises: [...d.exercises],
    estimatedDuration: d.estimatedDuration, completed: false, plan: d.plan.map(p => ({ ...p })) }));
}

/** WorkoutManager.generateExercises(for:duration:focus:) */
export function generateExercises(group, duration, focus) {
  const minutes = Math.min(120, Math.max(15, duration));
  const count = Math.max(2, Math.floor((minutes + 15) / 15));
  const f = focus.toLowerCase();
  let [sets, reps] = f === "strength" ? [5, "5"] : (f === "muscle building" || f === "hypertrophy") ? [4, "10"]
    : f === "fat loss" ? [3, "15"] : f === "endurance" ? [3, "20"] : [3, "12"];
  if (minutes > 60) sets += Math.floor((minutes - 60) / 30);
  if (minutes < 30) sets = Math.max(2, sets - 1);
  const scheme = ` ${sets}x${reps}`;
  const pick = (strength, endurance, other, fatLoss) => f === "strength" ? strength : f === "endurance" ? endurance : (fatLoss && f === "fat loss") ? fatLoss : other;
  const pools = {
    push: () => pick(["Barbell Bench Press", "Overhead Press", "Weighted Dips", "Close Grip Bench Press"], ["Push-ups", "Pike Push-ups", "Dips", "Diamond Push-ups", "Handstand Push-ups"], ["Dumbbell Bench Press", "Incline Dumbbell Press", "Lateral Raises", "Tricep Extensions", "Chest Flyes"]),
    pull: () => pick(["Deadlifts", "Weighted Pull-ups", "Barbell Rows", "Face Pulls"], ["Bodyweight Rows", "Chin-ups", "Inverted Rows", "Bicep Curls", "Face Pulls"], ["Lat Pulldowns", "Seated Cable Rows", "Face Pulls", "Hammer Curls", "Bicep Curls"]),
    legs: () => pick(["Back Squats", "Romanian Deadlifts", "Bulgarian Split Squats", "Calf Raises"], ["Bodyweight Squats", "Lunges", "Step-ups", "Wall Sits", "Jump Squats"], ["Leg Press", "Leg Extensions", "Leg Curls", "Calf Raises", "Hip Thrusts"]),
    upper: () => pick(["Bench Press", "Weighted Pull-ups", "Overhead Press", "Barbell Rows"], ["Push-ups", "Pull-ups", "Dips", "Bodyweight Rows", "Pike Push-ups"], ["Dumbbell Press", "Lat Pulldowns", "Dumbbell Rows", "Lateral Raises", "Bicep Curls"]),
    lower: () => pick(["Squats", "Deadlifts", "Bulgarian Split Squats", "Calf Raises"], ["Bodyweight Squats", "Lunges", "Glute Bridges", "Calf Raises", "Step-ups"], ["Leg Press", "Leg Extensions", "Romanian Deadlifts", "Hip Thrusts", "Seated Calf Raises"]),
    chest: () => pick(["Barbell Bench Press", "Incline Bench Press", "Weighted Dips"], ["Push-ups", "Dips", "Plyo Push-ups", "Incline Push-ups"], ["Dumbbell Press", "Incline Dumbbell Press", "Cable Flyes", "Pec Deck"]),
    back: () => pick(["Deadlifts", "Weighted Pull-ups", "Barbell Rows", "T-bar Rows"], ["Pull-ups", "Chin-ups", "Inverted Rows", "Bodyweight Rows"], ["Lat Pulldowns", "Seated Cable Rows", "Face Pulls", "Straight Arm Pulldowns"]),
    shoulders: () => pick(["Overhead Press", "Push Press", "Barbell Shrugs"], ["Pike Push-ups", "Handstand Push-ups", "Lateral Raises", "Front Raises"], ["Dumbbell Shoulder Press", "Lateral Raises", "Front Raises", "Rear Delt Flyes"]),
    arms: () => pick(["Close Grip Bench Press", "Barbell Curls", "Weighted Dips", "Chin-ups"], ["Dips", "Chin-ups", "Diamond Push-ups", "Close Grip Push-ups"], ["Bicep Curls", "Tricep Extensions", "Hammer Curls", "Skull Crushers"]),
    "full body": () => pick(["Squats", "Bench Press", "Deadlifts", "Overhead Press", "Pull-ups"], ["Burpees", "Jump Squats", "Mountain Climbers", "Kettlebell Swings", "Jumping Jacks"], ["Squats", "Dumbbell Press", "Romanian Deadlifts", "Pull-ups", "Lunges"], ["Burpees", "Kettlebell Swings", "Jump Rope", "Mountain Climbers", "Box Jumps"]),
  };
  const pool = (pools[group.toLowerCase()] || (() => ["Squats", "Push-ups", "Pull-ups", "Plank"]))();
  const result = pool.slice(0, count).map(e => e + scheme);
  for (const fin of ["Core Circuit 3x45s", "Farmer's Carry 3x40m", "Mobility Flow 10 min", "Zone 2 Cardio 15 min"]) if (result.length < count) result.push(fin);
  return result;
}

function workout(dayOfWeek, workoutType, exercises, estimatedDuration) {
  return { id: newId(), dayOfWeek, workoutType, exercises, estimatedDuration, completed: false, plan: exercises.map(parseTarget) };
}

/** WorkoutManager.generateCustomWorkout — the Quick Program Builder. Returns the schedule. */
export function generateCustomWorkout(daysPerWeek, sessionDuration, focus, today = new Date()) {
  const g = (grp, type) => workout("", type, generateExercises(grp, sessionDuration, focus), sessionDuration);
  let base;
  if (daysPerWeek === 2) base = [g("Full Body", "Full Body A"), g("Full Body", "Full Body B")];
  else if (daysPerWeek === 3 && (focus === "Strength" || focus === "Muscle Building")) base = [g("Push", "Push Day"), g("Pull", "Pull Day"), g("Legs", "Leg Day")];
  else if (daysPerWeek === 3) base = [g("Full Body", "Full Body Strength"), g("Full Body", "Full Body Power"), g("Full Body", "Full Body Conditioning")];
  else if (daysPerWeek === 4) base = [g("Upper", "Upper Body A"), g("Lower", "Lower Body A"), g("Upper", "Upper Body B"), g("Lower", "Lower Body B")];
  else if (daysPerWeek === 5) base = [g("Chest", "Chest Day"), g("Back", "Back Day"), g("Legs", "Leg Day"), g("Shoulders", "Shoulders Day"), g("Arms", "Arms Day")];
  else if (daysPerWeek === 6) base = [1, 2].flatMap(n => [g("Push", `Push Day ${n}`), g("Pull", `Pull Day ${n}`), g("Legs", `Leg Day ${n}`)]);
  else return scheduleFromCatalog(CATALOG[0]);
  const todayIdx = (today.getDay() + 6) % 7;
  const restBetween = Math.max(1, Math.floor((7 - daysPerWeek) / Math.max(daysPerWeek - 1, 1)));
  let offset = 0;
  base.forEach((w, i) => { w.dayOfWeek = WEEKDAYS[(todayIdx + offset) % 7]; if (i < base.length - 1) offset += 1 + restBetween; });
  return base;
}

// ---- Program wizard (ProgramWizard.swift) ----
export const GOALS = ["Build Muscle", "Get Stronger", "Lose Weight", "Improve Endurance", "Increase Flexibility", "General Fitness", "Longevity"];
export const EXPERIENCE = ["Beginner", "Intermediate", "Advanced", "Expert"];
export const EQUIPMENT = ["Full Gym", "Home Gym", "Minimal", "Bodyweight"];
export const SPLITS = {
  "Smart Advisor": { rotation: null, fits: [2, 3, 4, 5, 6, 7] },
  "Full Body": { rotation: [["Full Body A", "full"], ["Full Body B", "full"], ["Full Body C", "full"]], fits: [2, 3, 4] },
  "Upper / Lower": { rotation: [["Upper Body", "upper"], ["Lower Body", "lower"]], fits: [2, 4, 6] },
  "Push / Pull / Legs": { rotation: [["Push Day", "push"], ["Pull Day", "pull"], ["Leg Day", "legs"]], fits: [3, 6] },
  "Power & Hypertrophy (PHUL)": { rotation: [["Upper Power", "upper", "Strength"], ["Lower Power", "lower", "Strength"], ["Upper Hypertrophy", "upper"], ["Lower Hypertrophy", "lower"]], fits: [4] },
  "Push / Pull / Legs + Upper / Lower": { rotation: [["Push Day", "push"], ["Pull Day", "pull"], ["Leg Day", "legs"], ["Upper Body", "upper"], ["Lower Body", "lower"]], fits: [5] },
  "Arnold Split": { rotation: [["Chest & Back", "upper"], ["Shoulders & Arms", "shoulders"], ["Leg Day", "legs"]], fits: [3, 6] },
  "Body-Part Split": { rotation: [["Chest Day", "chest"], ["Back Day", "back"], ["Leg Day", "legs"], ["Shoulders Day", "shoulders"], ["Arms Day", "arms"]], fits: [5] },
  "Torso / Limbs": { rotation: [["Torso", "upper"], ["Limbs", "lower"]], fits: [2, 4, 6] },
};
export const PROGRESSION_STYLES = {
  "Smart Advisor": "Smart Advisor runs the numbers on every set you log and adjusts how you progress as your training changes.",
  Linear: "Same reps every session; add a fixed jump (5 lb upper, 10 lb lower, or 2.5/5 kg) whenever you complete every set. Fast, and it stops working once lifts stall.",
  Double: "Work up through a rep range at one weight. When every set reaches the top, the weight goes up and you start again at the bottom.",
  RPE: "You log reps in reserve; the load is worked out from your estimated max so each top set lands near the target effort. Best once you can judge effort honestly.",
  Waves: "Loads are a percentage of a training max (90% of your estimated max). Short cycles run a 3-week 5/3/1-style wave; 8+ week cycles run volume, intensity and peak blocks.",
};
export function defaultConfig() {
  return { scheduleMode: "weekly", daysPerWeek: 4, weekdays: ["Monday", "Tuesday", "Thursday", "Friday"], daysOn: 3, daysOff: 1,
    sessionMinutes: 60, mesocycleWeeks: 6, deload: true, experience: "Beginner", goal: "General Fitness", equipment: "Full Gym",
    injuries: [], split: "Smart Advisor", progression: "Smart Advisor" };
}
const goalFocus = { "Build Muscle": "Muscle Building", "Get Stronger": "Strength", "Lose Weight": "Fat Loss", "Improve Endurance": "Endurance", "Increase Flexibility": "General Fitness", "General Fitness": "General Fitness", Longevity: "General Fitness" };

/** resolvedSplit (Smart Advisor when the planner is not used). */
export function resolvedSplit(cfg) {
  if (cfg.split !== "Smart Advisor") return cfg.split;
  const days = cfg.scheduleMode === "weekly" ? cfg.weekdays.length : cfg.daysOn;
  const experienced = cfg.experience !== "Beginner";
  if (cfg.goal === "Longevity" || cfg.goal === "Increase Flexibility") return days <= 4 ? "Full Body" : "Upper / Lower";
  if (days < 4) return "Full Body";
  if (days === 4) return experienced && (cfg.goal === "Get Stronger" || cfg.goal === "Build Muscle") ? "Power & Hypertrophy (PHUL)" : "Upper / Lower";
  if (days === 5) return experienced ? "Push / Pull / Legs + Upper / Lower" : "Upper / Lower";
  return experienced ? "Push / Pull / Legs" : "Upper / Lower";
}
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const INJURY_SWAPS = { "Low back": { "Deadlifts": "Trap Bar Deadlift", "Back Squats": "Goblet Squat", "Barbell Rows": "Chest-Supported Rows", "Romanian Deadlifts": "Hip Thrusts" },
  Shoulder: { "Overhead Press": "Landmine Press", "Barbell Bench Press": "Dumbbell Bench Press", "Weighted Dips": "Close Grip Push-ups", "Push Press": "Landmine Press" },
  Knee: { "Back Squats": "Box Squat", "Bulgarian Split Squats": "Glute Bridges", "Jump Squats": "Glute Bridges", "Lunges": "Step-ups", "Leg Extensions": "Leg Curls" } };
const BODYWEIGHT_SWAPS = { "Barbell Bench Press": "Push-ups", "Bench Press": "Push-ups", "Dumbbell Bench Press": "Push-ups", "Dumbbell Press": "Push-ups", "Incline Dumbbell Press": "Incline Push-ups", "Overhead Press": "Pike Push-ups", "Dumbbell Shoulder Press": "Pike Push-ups", "Lat Pulldowns": "Pull-ups", "Seated Cable Rows": "Inverted Rows", "Barbell Rows": "Inverted Rows", "Dumbbell Rows": "Inverted Rows", "Leg Press": "Bodyweight Squats", "Back Squats": "Bodyweight Squats", "Squats": "Bodyweight Squats", "Deadlifts": "Glute Bridges", "Romanian Deadlifts": "Single-Leg Glute Bridges", "Leg Extensions": "Lunges", "Leg Curls": "Glute Bridges", "Hip Thrusts": "Glute Bridges", "Lateral Raises": "Pike Push-ups", "Face Pulls": "Inverted Rows", "Bicep Curls": "Chin-ups", "Hammer Curls": "Chin-ups", "Tricep Extensions": "Diamond Push-ups", "Chest Flyes": "Push-ups", "Calf Raises": "Calf Raises", "Seated Calf Raises": "Calf Raises" };

/** explicitSplitSchedule + generateProgram (non-planner path). */
export function generateProgram(cfg, today = new Date()) {
  const split = resolvedSplit(cfg);
  const rotation = SPLITS[split].rotation;
  const weekly = cfg.scheduleMode === "weekly";
  const days = weekly ? WEEKDAYS.filter(d => cfg.weekdays.includes(d)) : Array.from({ length: cfg.daysOn }, (_, i) => `Day ${i + 1}`);
  const lcm = days.length * rotation.length / gcd(days.length, rotation.length);
  const entries = Math.min(42, lcm);
  const cycles = Math.ceil(entries / days.length);
  const focus = goalFocus[cfg.goal] || "General Fitness";
  const min = cfg.sessionMinutes;
  const longevity = cfg.goal === "Longevity";
  const out = [];
  for (let i = 0; i < entries; i++) {
    const [type, group, focusOverride] = rotation[i % rotation.length];
    const cycle = Math.floor(i / days.length) + 1;
    const dayName = days[i % days.length];
    const label = cycles > 1 ? (weekly ? `${dayName} · Wk ${cycle}` : `${dayName} · Cycle ${cycle}`) : dayName;
    const warm = min >= 45 ? ["Easy Cardio Warm-up 5 min", "Dynamic Drills 3 min", "Ramp-up Sets 3 min"] : ["Easy Cardio Warm-up 3 min", "Dynamic Drills 2 min", "Ramp-up Sets 2 min"];
    const finish = longevity ? (min >= 60 ? ["Mobility Flow 10 min", "Zone 2 Cardio 15 min"] : min >= 45 ? ["Mobility Flow 5 min", "Zone 2 Cardio 10 min"] : ["Mobility Flow 5 min"]) : [];
    const used = warm.reduce((s, w) => s + Number(/(\d+) min/.exec(w)[1]), 0) + finish.reduce((s, w) => s + Number(/(\d+) min/.exec(w)[1]), 0);
    const liftMinutes = Math.max(15, min - used);
    const grp = group === "full" ? "Full Body" : group;
    let lifts = generateExercises(grp, liftMinutes, focusOverride || focus).map(raw => {
      const p = parseTarget(raw);
      let name = p.name;
      for (const area of cfg.injuries) name = INJURY_SWAPS[area]?.[name] || name;
      if (cfg.equipment === "Bodyweight") name = BODYWEIGHT_SWAPS[name] || name;
      let rest = raw.slice(p.name.length);
      if (longevity && p.repMin != null && p.repMin < 8) rest = rest.replace(/x\d+$/, "x8");
      return name + rest;
    });
    out.push(workout(label, type, [...warm, ...lifts, ...finish], min));
  }
  return { schedule: out, split };
}

/** Training-day index → today's workout (generateProgram step 5). null = rest day. */
export function todaysWorkout(state, now = new Date()) {
  const s = state.schedule || [];
  if (!s.length) return null;
  const start = new Date(state.cycleStartDay || now); start.setHours(0, 0, 0, 0);
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const diff = Math.round((today - start) / 86400000);
  if (state.scheduleMode === "rolling") {
    const cycle = state.cycleDaysOn + state.cycleDaysOff;
    const slot = ((diff % cycle) + cycle) % cycle;
    if (slot >= state.cycleDaysOn) return null;
    return s[(Math.floor(diff / cycle) * state.cycleDaysOn + slot) % s.length];
  }
  const name = WEEKDAYS[(today.getDay() + 6) % 7];
  const weekdays = state.trainingWeekdays?.length ? state.trainingWeekdays : [...new Set(s.map(w => w.dayOfWeek.split(" · ")[0]))];
  if (!weekdays.includes(name)) return null;
  if (!state.rotationIndexed) return s.find(w => w.dayOfWeek.split(" · ")[0] === name) || null;
  let count = 0;
  for (let d = new Date(start); d < today; d.setDate(d.getDate() + 1)) if (weekdays.includes(WEEKDAYS[(d.getDay() + 6) % 7])) count++;
  return s[count % s.length];
}

// ---- Mesocycle (MesoPhase) ----
export const CLASSIC_12_WEEK = [
  { name: "Hypertrophy", weeks: 4, repRange: "8-12", focus: "Muscle growth with moderate weight and controlled tempo.", emoji: "💎" },
  { name: "Strength", weeks: 4, repRange: "3-5", focus: "Heavy lifting for maximum strength on the main lifts.", emoji: "⚔️" },
  { name: "Endurance", weeks: 4, repRange: "15+", focus: "High reps to build muscular endurance and recovery capacity.", emoji: "🏃" },
];
const RECIPES = {
  Muscle: [["Accumulation", 2, "10-15", "Higher volume, moderate weight, controlled tempo.", "💎"], ["Hypertrophy", 2, "8-12", "Add load each week while keeping reps clean.", "📈"], ["Intensification", 1, "6-8", "Heavier sets to lift the ceiling for the next cycle.", "⚔️"]],
  Strength: [["Base", 1, "6-8", "Build work capacity on the main lifts.", "🧱"], ["Strength", 2, "3-5", "Heavy compound lifts, long rests.", "⚔️"], ["Peak", 1, "1-3", "Low volume, top singles and doubles.", "🏔️"]],
  "Fat loss": [["Circuit", 1, "12-15", "Short rests, full-body circuits.", "🔥"], ["Strength Retention", 1, "6-8", "Keep the heavy lifts while in a calorie deficit.", "🛡️"], ["Conditioning", 1, "15+", "Higher reps and extra conditioning work.", "🏃"]],
  Athletic: [["General Prep", 1, "8-12", "Movement quality and base strength.", "🧱"], ["Strength", 1, "3-5", "Heavy compound lifts.", "⚔️"], ["Power", 1, "3-5", "Fast, explosive reps and jumps.", "⚡"]],
  General: CLASSIC_12_WEEK.map(p => [p.name, 1, p.repRange, p.focus, p.emoji]),
  Longevity: [["Foundation", 1, "10-15", "Joint-friendly volume and mobility.", "🌱"], ["Strength", 1, "6-10", "Moderate-heavy lifts for bone and muscle health.", "💪"], ["Capacity", 1, "12-20", "Endurance, balance and zone 2 work.", "🫀"]],
};
export const TEMPLATE_GOALS = Object.keys(RECIPES);
/** MesoPhase.template(goal:weeks:) */
export function mesoTemplate(goal, weeks) {
  const recipe = RECIPES[goal];
  const total = Math.max(recipe.length, weeks);
  const shareSum = recipe.reduce((s, r) => s + r[1], 0);
  const split = recipe.map(r => Math.max(1, Math.floor(total * r[1] / shareSum)));
  const sum = () => split.reduce((a, b) => a + b, 0);
  let i = 0;
  while (sum() < total) { split[i % split.length]++; i++; }
  while (sum() > total) { const j = split.map((v, k) => (v > 1 ? k : -1)).filter(k => k >= 0).pop(); if (j == null) break; split[j]--; }
  return recipe.map((r, k) => ({ id: newId(), name: r[0], weeks: split[k], repRange: r[2], focus: r[3], emoji: r[4] }));
}
/** MesocycleView: current phase and progress. */
export function mesoProgress(phases, scheduleCount, loggedCount) {
  const totalWeeks = phases.reduce((s, p) => s + p.weeks, 0) || 1;
  const wpw = Math.max(1, scheduleCount);
  const total = totalWeeks * wpw;
  const current = loggedCount % total;
  const week = Math.floor(current / wpw);
  let acc = 0, phase = phases[0];
  for (const p of phases) { acc += p.weeks; if (week < acc) { phase = p; break; } }
  return { phase, current, total, totalWeeks };
}
