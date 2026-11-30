// legacy-movement-ids.mjs — frozen list of the exercise names the v7 web app logged as "catalog:<name>" movement ids.
// The v7 app shipped a program catalog (now archived in _archive/prebuilt-programs-2026-11-29/); workouts trained from it
// were saved with ids like "catalog:Bench Press". Old cloud saves still hold those sessions, and validateState rejects any
// exercise id it does not know, so the engine keeps this list (names only, no program structure) to keep them valid.
// Do not edit: it must match what v7 users already saved. Mirrored byte-for-byte in Server/functions/_lib/.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
export const LEGACY_CATALOG_MOVEMENTS = Object.freeze([
  "Bench Press", "Overhead Press", "Incline Dumbbell Press", "Tricep Dips", "Deadlift", "Pull-ups", "Barbell Rows",
  "Face Pulls", "Squats", "Romanian Deadlifts", "Leg Press", "Calf Raises", "Cable Flyes", "Tricep Pushdowns",
  "Seated Rows", "Barbell Curls", "Leg Curls", "Incline Bench Press", "Dumbbell Shoulder Press", "Lateral Raises",
  "Overhead Tricep Extension", "Lat Pulldowns", "Hammer Curls", "Front Squats", "Walking Lunges",
  "Seated Calf Raises", "Plank", "Lunges", "Farmer's Carry", "Power Cleans", "Pause Squats", "Ab Wheel",
  "Close-Grip Bench Press", "Dumbbell Rows", "Deficit Deadlifts", "Back Extensions", "Push-ups", "Rear Delt Flyes",
  "Shrugs", "Rows", "Burpees", "Mountain Climbers", "Jump Squats", "Deadlifts", "Battle Ropes", "Sled Push",
  "Box Jumps", "Nordic Curls", "Push Press", "Medicine Ball Throws", "Weighted Pull-ups", "Snatch",
  "Overhead Squats", "Snatch Pulls", "Core Work", "Clean and Jerk", "Strict Press", "Hang Snatch", "Hang Cleans",
  "Jerk Dips", "Pike Push-ups", "Dips", "Inverted Rows", "Chin-ups", "Hollow Hold", "Pistol Squat Progressions",
  "Glute Bridges", "Hanging Leg Raises", "Goblet Squats", "Dumbbell Press", "Single-Leg Romanian Deadlifts",
  "Incline Walk", "Dead Bug", "Bird Dog", "Side Plank", "Trap Bar Deadlift", "Step-ups", "Mobility Flow",
  "Dumbbell Bench Press", "Dumbbell Romanian Deadlifts", "Dumbbell Thrusters", "Renegade Rows", "Split Squats",
]);
