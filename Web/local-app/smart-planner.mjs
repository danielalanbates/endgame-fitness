// smart-planner.mjs — function-by-function port of SmartPlanner.swift (Smart Advisor planner, version 3).
// Constants (catalog, drill pools, rep ranges, per-set minutes, warm-ups, goal templates, volume ranges) are
// copied from the Swift source. Not ported: the placement cost search (cost/place), adjustVolume's
// swap heuristics, qualityScore and rest-day walk planning — program-generator.mjs replaces those with a
// priority-aware placement, an MRV-capped volume fitter and a program audit.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { LANDMARKS } from "./smart-coach.mjs";
import * as J from "./joints.mjs";
import { painKey } from "./pain-rules.mjs";
import * as CM from "./cardio-modality.mjs";
import { limiterPenalty } from "./fatigue-limiters.mjs";

export const VERSION = 3;
export const COMPOUND = new Set(["squat", "hinge", "lunge", "hPush", "vPush", "hPull", "vPull"]);
export const isCompound = p => COMPOUND.has(p);
export const MUSCLE_GROUPS = ["Chest", "Back", "Shoulders", "Biceps", "Triceps", "Quads", "Hamstrings", "Glutes", "Calves", "Core"];
export const MAJOR_GROUPS = ["Chest", "Back", "Shoulders", "Quads", "Hamstrings", "Glutes"];
const M = m => ({ heavy: false, beginner: true, flags: [], reps: null, heavyOnly: false, safeFor: [], longevity: 0, longevityOnly: false, ...m });
const disjoint = (a, b) => { const s = new Set(b); return !a.some(x => s.has(x)); };

export const CATALOG = [
  // Squat
  M({ name: "Back Squats", pattern: "squat", gear: ["barbell"], muscles: {"Quads": 1, "Glutes": 0.5}, heavy: true, flags: ["Knee", "Low back"], longevity: -1 }),
  M({ name: "Barbell Box Squats", pattern: "squat", gear: ["barbell"], muscles: {"Quads": 1, "Glutes": 0.5}, heavy: true, flags: ["Low back"], longevity: -1 }),
  M({ name: "Front Squats", pattern: "squat", gear: ["barbell"], muscles: {"Quads": 1, "Glutes": 0.5}, heavy: true, beginner: false, flags: ["Knee", "Low back"], longevity: -1 }),
  M({ name: "Belt Squats", pattern: "squat", gear: ["machine"], muscles: {"Quads": 1, "Glutes": 0.5}, heavy: true, flags: ["Knee"], safeFor: ["Low back"] }),
  M({ name: "Leg Press", pattern: "squat", gear: ["machine"], muscles: {"Quads": 1, "Glutes": 0.5}, safeFor: ["Low back"], longevity: 1 }),
  M({ name: "Goblet Squats", pattern: "squat", gear: ["dumbbell", "kettlebell"], muscles: {"Quads": 1, "Glutes": 0.5}, safeFor: ["Low back"], longevity: 1 }),
  M({ name: "Safety Bar Squats", pattern: "squat", gear: ["machine"], muscles: {"Quads": 1, "Glutes": 0.5}, flags: ["Low back"], longevity: 1, longevityOnly: true }),
  M({ name: "Pistol Squats", skill: "pistol", pattern: "squat", gear: ["bodyweight"], muscles: {"Quads": 1, "Glutes": 0.5}, heavy: true, beginner: false, flags: ["Knee", "Ankle"], reps: "3-6", heavyOnly: true, longevity: -1 }),
  M({ name: "Bodyweight Squats", pattern: "squat", gear: ["bodyweight"], muscles: {"Quads": 1, "Glutes": 0.5}, reps: "15-20" }),
  M({ name: "Box Squats", pattern: "squat", gear: ["bodyweight"], muscles: {"Quads": 1, "Glutes": 0.5}, reps: "12-15" }),
  // Hinge
  M({ name: "Deadlifts", pattern: "hinge", gear: ["barbell"], muscles: {"Hamstrings": 1, "Glutes": 1, "Back": 0.5}, heavy: true, beginner: false, flags: ["Low back"], longevity: -1 }),
  M({ name: "Trap Bar Deadlifts", pattern: "hinge", gear: ["machine"], muscles: {"Hamstrings": 0.5, "Glutes": 1, "Quads": 0.5}, heavy: true, flags: ["Low back"], longevity: -1 }),
  M({ name: "High-Handle Trap Bar Deadlifts", pattern: "hinge", gear: ["machine"], muscles: {"Hamstrings": 0.5, "Glutes": 1, "Quads": 0.5}, flags: ["Low back"], longevity: 1, longevityOnly: true }),
  M({ name: "Dumbbell Romanian Deadlifts", pattern: "hinge", gear: ["dumbbell", "kettlebell"], muscles: {"Hamstrings": 1, "Glutes": 0.5}, flags: ["Low back"], longevity: 1, longevityOnly: true }),
  M({ name: "Romanian Deadlifts", pattern: "hinge", gear: ["barbell", "dumbbell"], muscles: {"Hamstrings": 1, "Glutes": 0.5}, flags: ["Low back"], longevity: -1 }),
  M({ name: "Kettlebell Swings", pattern: "hinge", gear: ["kettlebell"], muscles: {"Hamstrings": 0.5, "Glutes": 1}, beginner: false, flags: ["Low back"], reps: "15-20", longevity: -1 }),
  M({ name: "Back Extensions", pattern: "hinge", gear: ["machine"], muscles: {"Hamstrings": 0.5, "Glutes": 0.5, "Back": 0.5}, flags: ["Low back"] }),
  M({ name: "Single-Leg Hip Hinges", pattern: "hinge", gear: ["bodyweight"], muscles: {"Hamstrings": 0.5, "Glutes": 0.5}, reps: "10-12" }),
  // Lunge / single leg
  M({ name: "Bulgarian Split Squats", pattern: "lunge", gear: ["dumbbell", "barbell", "bodyweight"], muscles: {"Quads": 1, "Glutes": 1}, beginner: false, flags: ["Knee", "Ankle"] }),
  M({ name: "Split Squats", pattern: "lunge", gear: ["dumbbell", "kettlebell", "bodyweight"], muscles: {"Quads": 1, "Glutes": 1}, flags: ["Knee", "Ankle"], longevity: 1, longevityOnly: true }),
  M({ name: "Walking Lunges", pattern: "lunge", gear: ["dumbbell", "bodyweight"], muscles: {"Quads": 1, "Glutes": 0.5}, flags: ["Knee", "Ankle"] }),
  M({ name: "Reverse Lunges", pattern: "lunge", gear: ["dumbbell", "kettlebell", "bodyweight"], muscles: {"Quads": 1, "Glutes": 0.5}, flags: ["Knee", "Ankle"] }),
  M({ name: "Step-ups", pattern: "lunge", gear: ["dumbbell", "bodyweight"], muscles: {"Quads": 1, "Glutes": 0.5}, flags: ["Knee", "Ankle"] }),
  // Horizontal push
  M({ name: "Barbell Bench Press", pattern: "hPush", gear: ["barbell"], muscles: {"Chest": 1, "Triceps": 0.5, "Shoulders": 0.5}, heavy: true, flags: ["Shoulder"], longevity: -1 }),
  M({ name: "Dumbbell Bench Press", pattern: "hPush", gear: ["dumbbell"], muscles: {"Chest": 1, "Triceps": 0.5, "Shoulders": 0.5}, longevity: 1 }),
  M({ name: "Incline Dumbbell Press", pattern: "hPush", gear: ["dumbbell"], muscles: {"Chest": 1, "Shoulders": 0.5, "Triceps": 0.5} }),
  M({ name: "Machine Chest Press", pattern: "hPush", gear: ["machine"], muscles: {"Chest": 1, "Triceps": 0.5, "Shoulders": 0.5} }),
  M({ name: "Neutral-Grip Dumbbell Press", pattern: "hPush", gear: ["dumbbell"], muscles: {"Chest": 1, "Triceps": 0.5, "Shoulders": 0.5}, safeFor: ["Shoulder"], longevity: 1 }),
  M({ name: "Dumbbell Floor Press", pattern: "hPush", gear: ["dumbbell"], muscles: {"Chest": 1, "Triceps": 0.5}, safeFor: ["Shoulder"] }),
  M({ name: "Ring Dips", skillOnly: true, skill: "dip", pattern: "hPush", gear: ["suspension"], muscles: {"Chest": 1, "Triceps": 1, "Shoulders": 0.5}, beginner: false, flags: ["Shoulder"], reps: "6-10" }),
  M({ name: "Weighted Dips", skill: "dip", pattern: "hPush", gear: ["machine"], muscles: {"Chest": 1, "Triceps": 1, "Shoulders": 0.5}, heavy: true, beginner: false, flags: ["Shoulder"], heavyOnly: true, longevity: -1 }),
  M({ name: "Push-ups", pattern: "hPush", gear: ["bodyweight"], muscles: {"Chest": 1, "Triceps": 0.5, "Shoulders": 0.5}, reps: "8-15", longevity: 1 }),
  M({ name: "Incline Push-ups", pattern: "hPush", gear: ["bodyweight"], muscles: {"Chest": 1, "Triceps": 0.5, "Shoulders": 0.5}, reps: "10-15" }),
  M({ name: "Archer Push-ups", pattern: "hPush", gear: ["bodyweight"], muscles: {"Chest": 1, "Triceps": 0.5, "Shoulders": 0.5}, heavy: true, beginner: false, reps: "4-8", heavyOnly: true, longevity: -1 }),
  // Vertical push
  M({ name: "Overhead Press", pattern: "vPush", gear: ["barbell"], muscles: {"Shoulders": 1, "Triceps": 0.5}, heavy: true, flags: ["Shoulder"], longevity: -1 }),
  M({ name: "Handstand Push-ups", skillOnly: true, skill: "hspu", pattern: "vPush", gear: ["bodyweight"], muscles: {"Shoulders": 1, "Triceps": 0.5}, heavy: true, beginner: false, flags: ["Shoulder", "Wrist", "Neck"], reps: "3-8" }),
  M({ name: "Dumbbell Shoulder Press", pattern: "vPush", gear: ["dumbbell", "kettlebell"], muscles: {"Shoulders": 1, "Triceps": 0.5}, flags: ["Shoulder"] }),
  M({ name: "Landmine Press", pattern: "vPush", gear: ["barbell"], muscles: {"Shoulders": 1, "Chest": 0.5, "Triceps": 0.5}, safeFor: ["Shoulder"], longevity: 1 }),
  M({ name: "Half-Kneeling Landmine Press", pattern: "vPush", gear: ["barbell"], muscles: {"Shoulders": 1, "Triceps": 0.5}, safeFor: ["Shoulder"], longevity: 1 }),
  M({ name: "Pike Push-ups", pattern: "vPush", gear: ["bodyweight"], muscles: {"Shoulders": 1, "Triceps": 0.5}, beginner: false, flags: ["Shoulder"], reps: "6-12", longevity: -1 }),
  M({ name: "Incline Pike Push-ups", pattern: "vPush", gear: ["bodyweight"], muscles: {"Shoulders": 1, "Triceps": 0.5}, flags: ["Shoulder"], reps: "6-10" }),
  // Horizontal pull
  M({ name: "Suspension Rows", pattern: "hPull", gear: ["suspension"], muscles: {"Back": 1, "Biceps": 0.5}, reps: "10-15", longevity: 1 }),
  M({ name: "Barbell Rows", pattern: "hPull", gear: ["barbell"], muscles: {"Back": 1, "Biceps": 0.5}, heavy: true, beginner: false, flags: ["Low back"], longevity: -1 }),
  M({ name: "Chest-Supported Rows", pattern: "hPull", gear: ["dumbbell", "machine"], muscles: {"Back": 1, "Biceps": 0.5}, longevity: 1 }),
  M({ name: "One-Arm Dumbbell Rows", pattern: "hPull", gear: ["dumbbell", "kettlebell"], muscles: {"Back": 1, "Biceps": 0.5} }),
  M({ name: "Seated Cable Rows", pattern: "hPull", gear: ["cable"], muscles: {"Back": 1, "Biceps": 0.5}, longevity: 1 }),
  M({ name: "Inverted Rows", pattern: "hPull", gear: ["pullupBar"], muscles: {"Back": 1, "Biceps": 0.5} }),
  M({ name: "Band Rows", pattern: "hPull", gear: ["bandHandle"], muscles: {"Back": 1, "Biceps": 0.5} }),
  M({ name: "Doorframe Rows", pattern: "hPull", gear: ["bodyweight"], muscles: {"Back": 1, "Biceps": 0.5}, reps: "10-15" }),
  M({ name: "Towel Rows", pattern: "hPull", gear: ["bodyweight"], muscles: {"Back": 1, "Biceps": 0.5}, reps: "10-15" }),
  // Vertical pull
  M({ name: "Weighted Pull-ups", pattern: "vPull", gear: ["pullupBar"], muscles: {"Back": 1, "Biceps": 0.5}, heavy: true, beginner: false, flags: ["Shoulder"], heavyOnly: true, longevity: -1 }),
  M({ name: "Pull-ups", skill: "pullUp", pattern: "vPull", gear: ["pullupBar"], muscles: {"Back": 1, "Biceps": 0.5}, beginner: false, flags: ["Shoulder"], reps: "5-10", longevity: -1 }),
  M({ name: "Lat Pulldowns", pattern: "vPull", gear: ["cable"], muscles: {"Back": 1, "Biceps": 0.5}, safeFor: ["Shoulder"], longevity: 1 }),
  M({ name: "Strict Muscle-ups", skillOnly: true, skill: "muscleUp", pattern: "vPull", gear: ["pullupBar", "suspension"], muscles: {"Back": 1, "Triceps": 0.5, "Chest": 0.25}, heavy: true, beginner: false, flags: ["Shoulder", "Elbow"], reps: "2-5", longevity: -1 }),
  M({ name: "Chin-ups", skill: "pullUp", pattern: "vPull", gear: ["pullupBar"], muscles: {"Back": 1, "Biceps": 1}, beginner: false, flags: ["Shoulder"], reps: "5-10", longevity: -1 }),
  M({ name: "Assisted Pull-ups", pattern: "vPull", gear: ["machine"], muscles: {"Back": 1, "Biceps": 0.5}, flags: ["Shoulder"], longevity: 1, longevityOnly: true }),
  // Needs a bar and a band; ranks with the band moves, so a gym's lat pulldown or assisted machine comes first.
  M({ name: "Band-Assisted Pull-ups", pattern: "vPull", gear: ["bandLoop"], muscles: {"Back": 1, "Biceps": 0.5}, flags: ["Shoulder"], reps: "5-8" }),
  M({ name: "Band Lat Pulldowns", pattern: "vPull", gear: ["bandHandle"], muscles: {"Back": 1, "Biceps": 0.5} }),
  M({ name: "Prone Lat Pulls", pattern: "vPull", gear: ["bodyweight"], muscles: {"Back": 1}, reps: "12-15" }),
  // Core / carry
  M({ name: "Toes-to-Bar", skillOnly: true, skill: "t2b", pattern: "core", gear: ["pullupBar"], muscles: {"Core": 1}, beginner: false, reps: "6-10" }),
  M({ name: "L-Sit Hold", skillOnly: true, skill: "lsit", pattern: "core", gear: ["bodyweight"], muscles: {"Core": 1}, beginner: false, flags: ["Wrist"], reps: "20s" }),
  M({ name: "Plank", pattern: "core", gear: ["bodyweight"], muscles: {"Core": 1}, reps: "40s" }),
  M({ name: "Dead Bug", pattern: "core", gear: ["bodyweight"], muscles: {"Core": 1}, reps: "10", longevity: 1 }),
  M({ name: "Pallof Press", pattern: "core", gear: ["bandHandle", "cable"], muscles: {"Core": 1}, reps: "10", longevity: 1 }),
  M({ name: "Hanging Knee Raises", pattern: "core", gear: ["pullupBar"], muscles: {"Core": 1}, reps: "10-12", longevity: -1 }),
  M({ name: "Side Plank", pattern: "core", gear: ["bodyweight"], muscles: {"Core": 1}, reps: "30s", longevity: 1 }),
  M({ name: "Bird Dog", pattern: "core", gear: ["bodyweight"], muscles: {"Core": 1}, reps: "8", longevity: 1, longevityOnly: true }),
  M({ name: "Stability Ball Rollouts", pattern: "core", gear: ["stabilityBall"], muscles: {"Core": 1}, reps: "10-12", longevity: 1 }),
  M({ name: "Medicine Ball Slams", pattern: "core", gear: ["medicineBall", "slamBall"], muscles: {"Core": 1}, beginner: false, flags: ["Low back", "Shoulder"], reps: "10" }),
  M({ name: "Ab Wheel Rollouts", pattern: "core", gear: ["abWheel", "machine"], muscles: {"Core": 1}, beginner: false, flags: ["Low back"], reps: "8-12", longevity: -1 }),
  M({ name: "Farmer's Carry", pattern: "carry", gear: ["dumbbell", "kettlebell"], muscles: {"Core": 0.5, "Back": 0.5}, reps: "40m", longevity: 1 }),
  M({ name: "Grip Trainer Squeezes", pattern: "carry", gear: ["gripTrainer"], muscles: {"Core": 0.25, "Back": 0.25}, reps: "15", longevity: 1, longevityOnly: true }),
  M({ name: "Thigh Toner Squeezes", pattern: "glute", gear: ["thighToner"], muscles: {"Glutes": 0.5, "Quads": 0.5}, reps: "15", longevity: 1, longevityOnly: true }),
  M({ name: "Suitcase Carry", pattern: "carry", gear: ["dumbbell", "kettlebell"], muscles: {"Core": 1}, reps: "30m", longevity: 1 }),
  // Calves
  M({ name: "Standing Calf Raises", pattern: "calf", gear: ["machine"], muscles: {"Calves": 1}, flags: ["Ankle"] }),
  M({ name: "Stair Calf Raises", pattern: "calf", gear: ["dumbbell", "bodyweight"], muscles: {"Calves": 1}, flags: ["Ankle"] }),
  M({ name: "Single-Leg Stair Calf Raises", pattern: "calf", gear: ["dumbbell", "bodyweight"], muscles: {"Calves": 1}, reps: "12-15", flags: ["Ankle"] }),
  M({ name: "Dumbbell Calf Raises", pattern: "calf", gear: ["dumbbell"], muscles: {"Calves": 1}, flags: ["Ankle"] }),
  M({ name: "Single-Leg Calf Raises", pattern: "calf", gear: ["bodyweight"], muscles: {"Calves": 1}, reps: "12-15", flags: ["Ankle"] }),
  // Arms
  M({ name: "Barbell Curls", pattern: "biceps", gear: ["barbell"], muscles: {"Biceps": 1} }),
  M({ name: "Reverse Curls", pattern: "biceps", gear: ["barbell", "dumbbell"], muscles: {"Biceps": 0.75}, reps: "10-15" }),
  M({ name: "Dumbbell Curls", pattern: "biceps", gear: ["dumbbell"], muscles: {"Biceps": 1} }),
  M({ name: "Hammer Curls", pattern: "biceps", gear: ["dumbbell"], muscles: {"Biceps": 1} }),
  M({ name: "Cable Curls", pattern: "biceps", gear: ["cable"], muscles: {"Biceps": 1} }),
  M({ name: "Band Curls", pattern: "biceps", gear: ["bandHandle"], muscles: {"Biceps": 1} }),
  M({ name: "Cable Pushdowns", pattern: "triceps", gear: ["cable"], muscles: {"Triceps": 1}, longevity: 1 }),
  M({ name: "Overhead Dumbbell Extensions", pattern: "triceps", gear: ["dumbbell"], muscles: {"Triceps": 1} }),
  M({ name: "Skull Crushers", pattern: "triceps", gear: ["barbell", "dumbbell"], muscles: {"Triceps": 1}, longevity: -1 }),
  M({ name: "Band Pushdowns", pattern: "triceps", gear: ["bandHandle"], muscles: {"Triceps": 1} }),
  M({ name: "Diamond Push-ups", pattern: "triceps", gear: ["bodyweight"], muscles: {"Triceps": 1, "Chest": 0.5}, reps: "8-15" }),
  // Shoulders
  M({ name: "Lateral Raises", pattern: "lateral", gear: ["dumbbell"], muscles: {"Shoulders": 1} }),
  M({ name: "Cable Lateral Raises", pattern: "lateral", gear: ["cable"], muscles: {"Shoulders": 1} }),
  M({ name: "Band Lateral Raises", pattern: "lateral", gear: ["bandHandle"], muscles: {"Shoulders": 1} }),
  M({ name: "Prone Y-T-W Raises", pattern: "lateral", gear: ["bodyweight"], muscles: {"Shoulders": 1, "Back": 0.25}, reps: "10" }),
  M({ name: "Dumbbell Shrugs", pattern: "rearDelt", gear: ["dumbbell"], muscles: {"Shoulders": 1}, reps: "10-15" }),
  M({ name: "Barbell Shrugs", pattern: "rearDelt", gear: ["barbell"], muscles: {"Shoulders": 1}, reps: "10-15" }),
  M({ name: "Face Pulls", pattern: "rearDelt", gear: ["cable"], muscles: {"Shoulders": 0.5, "Back": 0.5} }),
  M({ name: "Band Face Pulls", pattern: "rearDelt", gear: ["bandHandle"], muscles: {"Shoulders": 0.5, "Back": 0.5} }),
  M({ name: "Rear Delt Flyes", pattern: "rearDelt", gear: ["dumbbell"], muscles: {"Shoulders": 0.5, "Back": 0.5} }),
  M({ name: "Reverse Snow Angels", pattern: "rearDelt", gear: ["bodyweight"], muscles: {"Shoulders": 0.5, "Back": 0.5}, reps: "10-12" }),
  // Chest isolation
  M({ name: "Cable Flyes", pattern: "chestIso", gear: ["cable"], muscles: {"Chest": 1} }),
  M({ name: "Pec Deck", pattern: "chestIso", gear: ["machine"], muscles: {"Chest": 1}, flags: ["Shoulder"] }),
  M({ name: "Dumbbell Flyes", pattern: "chestIso", gear: ["dumbbell"], muscles: {"Chest": 1}, flags: ["Shoulder"] }),
  // Glutes / hamstrings / quads isolation
  M({ name: "Barbell Hip Thrusts", pattern: "glute", gear: ["barbell"], muscles: {"Glutes": 1, "Hamstrings": 0.5}, heavy: true }),
  M({ name: "Hip Thrusts", pattern: "glute", gear: ["dumbbell", "machine"], muscles: {"Glutes": 1, "Hamstrings": 0.5}, longevity: 1 }),
  M({ name: "Glute Bridges", pattern: "glute", gear: ["bodyweight"], muscles: {"Glutes": 1, "Hamstrings": 0.5}, reps: "12-20", longevity: 1 }),
  M({ name: "Single-Leg Glute Bridges", pattern: "glute", gear: ["bodyweight"], muscles: {"Glutes": 1, "Hamstrings": 0.5}, reps: "10-12" }),
  M({ name: "Leg Curls", pattern: "hamIso", gear: ["machine"], muscles: {"Hamstrings": 1} }),
  M({ name: "Sliding Leg Curls", pattern: "hamIso", gear: ["bodyweight"], muscles: {"Hamstrings": 1}, reps: "6-10" }),
  M({ name: "Hamstring Walkouts", skillOnly: true, skill: "ladder", pattern: "hamIso", gear: ["bodyweight"], muscles: {"Hamstrings": 1, "Glutes": 0.5}, reps: "6-10" }),
  M({ name: "Nordic Curls", skill: "nordic", pattern: "hamIso", gear: ["bodyweight"], muscles: {"Hamstrings": 1}, beginner: false, reps: "4-6", longevity: -1 }),
  M({ name: "Leg Extensions", pattern: "quadIso", gear: ["machine"], muscles: {"Quads": 1}, flags: ["Knee"] }),
  M({ name: "Wall Sits", pattern: "quadIso", gear: ["bodyweight"], muscles: {"Quads": 1}, reps: "45s" }),
  // Rungs that only exist on a progression ladder (ladders.mjs): skill "ladder" is never ticked, so the generator never builds them on its
  // own. They arrive when a player misses the minimum reps of a harder rung, or steps there from the workout card.
  M({ name: "Wall Push-ups", skillOnly: true, skill: "ladder", pattern: "hPush", gear: ["bodyweight"], muscles: {"Chest": 1, "Triceps": 0.5, "Shoulders": 0.5}, reps: "10-15" }),
  M({ name: "Knee Push-ups", skillOnly: true, skill: "ladder", pattern: "hPush", gear: ["bodyweight"], muscles: {"Chest": 1, "Triceps": 0.5, "Shoulders": 0.5}, reps: "8-15" }),
  M({ name: "Feet-Elevated Pike Push-ups", skillOnly: true, skill: "ladder", pattern: "vPush", gear: ["bodyweight"], muscles: {"Shoulders": 1, "Triceps": 0.5}, beginner: false, flags: ["Shoulder", "Wrist"], reps: "5-10", longevity: -1 }),
  M({ name: "Freestanding Handstand Push-ups", skillOnly: true, skill: "ladder", pattern: "vPush", gear: ["bodyweight"], muscles: {"Shoulders": 1, "Triceps": 0.5}, heavy: true, beginner: false, flags: ["Shoulder", "Wrist", "Neck"], reps: "1-5", longevity: -1 }),
  M({ name: "Pull-up Negatives", skillOnly: true, skill: "ladder", pattern: "vPull", gear: ["pullupBar"], muscles: {"Back": 1, "Biceps": 0.5}, flags: ["Shoulder"], reps: "3-5" }),
  M({ name: "Box Pistol Squats", skillOnly: true, skill: "ladder", pattern: "squat", gear: ["bodyweight"], muscles: {"Quads": 1, "Glutes": 0.5}, beginner: false, flags: ["Knee", "Ankle"], reps: "4-8" }),
];
const ORDER = new Map(CATALOG.map((m, i) => [m.name, i]));

// ---------- What a lift is like to do ----------
// Two lifts of one pattern are not the same training. For building muscle the lifts that load a muscle while it is long, through a
// full range, do the most per set; a swing, a throw or a held position does little, however hard it feels. The planner uses
// this to choose between lifts of a pattern on a muscle-building day (ranked): it is never a safety rule, so injuries,
// equipment, level and the weekly joint limits are all applied first.
/** Loaded hardest where the muscle is long: a deep stretch under the weight. */
const LONG = new Set(["Back Squats", "Front Squats", "Belt Squats", "Leg Press", "Goblet Squats", "Safety Bar Squats", "Pistol Squats",
  "Romanian Deadlifts", "Dumbbell Romanian Deadlifts", "Back Extensions", "Single-Leg Hip Hinges",
  "Bulgarian Split Squats", "Split Squats", "Walking Lunges", "Reverse Lunges",
  "Dumbbell Bench Press", "Incline Dumbbell Press", "Neutral-Grip Dumbbell Press", "Ring Dips", "Weighted Dips", "Dumbbell Flyes", "Cable Flyes", "Pec Deck",
  "Dumbbell Shoulder Press", "Cable Lateral Raises",
  "One-Arm Dumbbell Rows", "Seated Cable Rows", "Weighted Pull-ups", "Pull-ups", "Chin-ups", "Lat Pulldowns", "Assisted Pull-ups",
  "Overhead Dumbbell Extensions", "Skull Crushers", "Nordic Curls",
  "Standing Calf Raises", "Stair Calf Raises", "Single-Leg Stair Calf Raises", "Stability Ball Rollouts", "Ab Wheel Rollouts", "Toes-to-Bar"]);
/** Loaded hardest where the muscle is short, or through a small range. */
const SHORT = new Set(["Barbell Hip Thrusts", "Hip Thrusts", "Glute Bridges", "Single-Leg Glute Bridges", "Dumbbell Calf Raises", "Single-Leg Calf Raises",
  "Dead Bug", "Bird Dog", "Band Pushdowns", "Band Curls", "Band Lateral Raises", "Band Face Pulls", "Band Rows", "Band Lat Pulldowns", "Prone Lat Pulls", "Reverse Snow Angels", "Prone Y-T-W Raises"]);
/** The range is cut short on purpose (a box, the floor). */
const PARTIAL = new Set(["Barbell Box Squats", "Box Squats", "Dumbbell Floor Press", "Wall Push-ups"]);
/** Thrown or swung: power and conditioning, not tension. */
const BALLISTIC = new Set(["Kettlebell Swings", "Medicine Ball Slams"]);
/** Costs the whole body far more than it gives any one muscle. */
const TAXING = new Set(["Deadlifts", "Trap Bar Deadlifts"]);
/** Held, not moved. */
const HELD = new Set(["Wall Sits", "Plank", "Side Plank", "L-Sit Hold", "Pallof Press", "Farmer's Carry", "Suitcase Carry", "Grip Trainer Squeezes"]);
/** { stretch: 0 | 1 | 2, partial, ballistic, held, taxing } for a catalog lift (a name the catalog does not list reads as an ordinary full-range lift). */
export function liftTraits(name) {
  return { stretch: LONG.has(name) ? 2 : SHORT.has(name) ? 0 : 1, partial: PARTIAL.has(name), ballistic: BALLISTIC.has(name), held: HELD.has(name), taxing: TAXING.has(name) };
}
/** How much muscle a set of this lift builds next to the other lifts of its pattern: higher is better; under 0 it is the wrong tool. */
export function growthFit(name) {
  const t = liftTraits(name);
  return t.stretch - (t.partial ? 1.5 : 0) - (t.taxing ? 0.5 : 0) - (t.ballistic || t.held ? 3 : 0);
}
/** Is this a muscle-building pick? A hypertrophy day, or any ordinary lifting day of a program whose first aim is muscle. */
const forGrowth = (ctx, intensity) => intensity === "hypertrophy" || (ctx.goal === "Build Muscle" && intensity !== "circuit" && intensity !== "endurance");
/** A held position (its "reps" are seconds). */
export const isHold = it => /\ds$/.test(String(it?.reps || ""));
/**
 * The most sets one lift takes in one session. Past it a lift only repeats its own fatigue, so the muscle's further sets go to a
 * second exercise (program-generator.mjs fitVolume adds one). Trunk work stops at four, and a held position at three.
 */
export function topSets(it, ctx) {
  const base = isCompound(it.pattern) ? ctx.maxSets : ctx.isoSets + 1;
  if (isHold(it)) return Math.min(base, 3);
  return it.pattern === "core" || it.pattern === "carry" ? Math.min(base, 4) : base;
}

const D = (name, scheme, flags = [], gear = null, areas = null) => ({ name, scheme, flags, gear, areas });
export const ROM_AREAS = ["shoulder", "hip", "ankle", "tspine"];
export const MOBILITY_POOL = [D("Cat-Cow", "2x10", [], null, ["tspine"]), D("World's Greatest Stretch", "2x30s", [], null, ["hip", "tspine"]), D("Hip Flexor Stretch", "2x45s", [], null, ["hip"]), D("Thoracic Rotations", "2x10", [], null, ["tspine"]),
  D("90/90 Hip Switches", "2x8", [], null, ["hip"]), D("Deep Squat Hold", "2x30s", ["Knee"], null, ["ankle", "hip"]), D("Hamstring Floss", "2x10", [], null, ["hip"]), D("Shoulder CARs", "2x5", [], null, ["shoulder"]),
  D("Ankle Rocks", "2x10", [], null, ["ankle"]), D("Couch Stretch", "2x45s", ["Knee"], null, ["hip"]), D("Child's Pose", "2x45s", [], null, ["tspine", "shoulder"]), D("Thread the Needle", "2x8", [], null, ["tspine", "shoulder"])];
export const BALANCE_POOL = [D("Single-Leg Balance", "3x30s"), D("Tandem Stance", "3x30s"), D("Heel-to-Toe Walk", "3x10"),
  D("Single-Leg Clock Reaches", "2x6", ["Knee"]), D("Eyes-Closed Single-Leg Balance", "3x20s")];
export const STABILITY_POOL = [D("Dead Bug", "3x10"), D("Bird Dog", "3x8"), D("Side Plank", "3x30s"), D("Glute Bridge Hold", "3x30s"), D("Pallof Press", "3x10", [], ["bandHandle", "cable"])];

// ---------- Items / sessions ----------
export function item(o) { return { kind: "lift", name: "", sets: 1, reps: "", minutes: 0, pattern: null, muscles: {}, perSet: 0, heavyLoad: false, aerobic: 0, gear: [], essential: false, superset: false, warmDrill: false, ...o }; }
/** Minutes one more set of a lift adds. Paired lifts share their rest; a small move done inside a big lift's rest costs half. */
export const setCost = it => it.perSet * (!it.superset ? 1 : it.rides ? 0.5 : 0.65);
export function duration(it) {
  if (it.kind === "lift") return it.superset ? it.sets * setCost(it) + 0.5 : it.sets * it.perSet + 1;
  if (it.kind === "outside") return 0;
  return it.minutes;
}
export function itemText(it) {
  if (it.kind === "lift") return `${it.name} ${it.sets}x${it.reps}`;
  if (["warmup", "cardio", "walk", "outside"].includes(it.kind)) return `${it.name} ${Math.round(it.minutes)} min`;
  return `${it.name} ${it.reps}`;
}
export const sessionMinutes = s => s.items.reduce((a, it) => a + duration(it), 0);
export const setsOf = (s, g) => s.items.filter(it => it.kind === "lift" || it.kind === "stability").reduce((a, it) => a + (it.kind === "lift" ? it.sets * (it.muscles[g] || 0) : 0), 0);

// ---------- Context (SmartPlanner.Ctx) ----------
export const GEAR = { "Full Gym": ["barbell", "dumbbell", "kettlebell", "bench", "rack", "cable", "machine", "pullupBar", "bandHandle", "bandLoop", "bodyweight"],
  "Home Gym": ["barbell", "dumbbell", "kettlebell", "bench", "rack", "pullupBar", "bandHandle", "bandLoop", "bodyweight"], Minimal: ["dumbbell", "kettlebell", "bandHandle", "bandLoop", "pullupBar", "bodyweight"], Bodyweight: ["bodyweight"] };
/** config: { goal, experience, equipment, injuries[], sessionLength, includeDeload, mesocycleWeeks }.
 *  Optional extensions (default to Swift behaviour): jointSafe (force joint-safe selection), preferLongevity
 *  (sort lower-risk variations first without filtering), extraFlags (name → injury flags for areas Swift has no tags for). */
/** Lifts in one session by experience. "Expert" is the name saves made before 8.32 carry for six years or more. */
export const MAX_EXERCISES = { Beginner: 5, Intermediate: 7, Advanced: 8, Veteran: 9, Expert: 9 };
export function makeCtx(config) {
  const c = { goal: "General Fitness", experience: "Beginner", equipment: "Full Gym", injuries: [], sessionLength: 60, includeDeload: true, mesocycleWeeks: 6, ...config };
  const goal = c.goal, exp = c.experience, beginner = exp === "Beginner";
  // Training intensity (Daniel, 2026-12-19): "maxTime" fills the whole session, so the set fitter may add a set
  // per move and one more move. "allOut" is the maximum recoverable workload: two more sets per move, one more
  // move, MRV volume targets and a harder RIR wave (program-generator.mjs). "minimum" (Daniel, 2026-12-20) takes
  // a set off per move for the smallest dose. Anything else is balanced.
  const intensity = ["minimum", "light", "balanced", "maxTime", "allOut", "maxTraining"].includes(c.intensity) ? c.intensity : "balanced";
  // More work is first more exercises, then more sets of each: a muscle gains more from a second exercise than from a sixth and
  // seventh set of the first. So the fuller modes add a set per move and one move (maxTime) or two (allOut, maxTraining).
  const all = intensity === "allOut" || intensity === "maxTraining";
  const setBoost = all || intensity === "maxTime" ? 1 : intensity === "minimum" ? -1 : 0;
  const extraMove = all ? 2 : intensity === "maxTime" ? 1 : 0;
  // The most sets one lift gets in one session, whatever time is left over.
  // Five for most; six when an experienced lifter asks for everything; one fewer under 18 and from 55.
  const age = Number(c.age);
  const liftCeiling = (all && !beginner ? 6 : 5) - (age >= 55 || (age > 0 && age < 18) ? 1 : 0);
  return {
    liftCeiling,
    // Under 18: loaded lifts never go under this many reps (program-generator.mjs ageTier). 0 = no floor of this kind.
    repFloor: Number(c.repFloor) > 0 ? Number(c.repFloor) : 0,
    intensity,
    config: c, goal, beginner, injuries: [...c.injuries],
    length: Math.min(120, Math.max(15, c.sessionLength)),
    skills: Array.isArray(c.skills) ? c.skills : null, // null = not answered: no skill gating
    gear: Array.isArray(c.gear) && c.gear.length ? [...new Set([...c.gear, "bodyweight"])] : GEAR[c.equipment] || GEAR["Full Gym"], // gear = the Equipment tab checklist
    healthGoal: !["Build Muscle", "Get Stronger"].includes(goal),
    rehabOpens: !!c.rehabOpens, // rehab moves open this day, so a short session's warm-up does not repeat the gentle start
    paired: !!c.paired, // sessions of 30 minutes or less: lifts are built as pairs done back to back (strengthItems)
    longCardio: !!c.longCardio, // the goal's one long cardio session may run past the usual 45-minute zone 2 cap
    jointSafe: c.jointSafe ?? goal === "Longevity",
    preferLongevity: !!c.preferLongevity,
    extraFlags: c.extraFlags || {},
    romAreas: Array.isArray(c.romAreas) ? [...c.romAreas] : [], // ROM screen fails steer mobility drills first
    maxHR: Number.isFinite(c.maxHR) && c.maxHR >= 120 && c.maxHR <= 220 ? Math.round(c.maxHR) : null, // tested max HR anchors zone 2 bands
    flagsFor: typeof c.flagsFor === "function" ? c.flagsFor : null, // web: name → injury areas (keyword rules) for drills and warm-ups
    maxExercises: (MAX_EXERCISES[exp] ?? 5) + extraMove,
    maxSets: Math.min(liftCeiling, (beginner ? 4 : 5) + setBoost),
    compoundSets: Math.min(liftCeiling, ({ Beginner: 2, Intermediate: 3 }[exp] ?? 4) + setBoost),
    isoSets: Math.min(liftCeiling - 2, (beginner ? 2 : 3) + setBoost), // an isolation move tops out a set under a compound lift (topSets)
    weekUse: c.weekUse || null, // joints.mjs tracker shared across the week's builds (web generator)
    featured: new Set(Array.isArray(c.featured) ? c.featured : []), // goal-plan.mjs: the goal's own lifts, chosen first wherever gear and injuries allow
    cardioShare: Number.isFinite(c.cardioShare) ? c.cardioShare : null, // goal-plan.mjs: share of the week the goal gives to cardio
    avoid: Array.isArray(c.avoid) ? c.avoid : [], // painKey()s of movements with a pain "stop" flag (pain-rules.mjs)
    painAreas: Array.isArray(c.painAreas) ? [...c.painAreas] : [], // the areas those stops cover: warm-ups route around them and add extra prep
    goalId: c.goalId || null, age: Number.isFinite(c.age) ? c.age : null, // cardio-modality.mjs: the pursuit goal decides which activity the cardio uses; age gives an estimated heart-rate band
    modalityDay: c.modalityDay || null, // cardio-modality.mjs daysAround(): the leg training around this day and its place in the week's cardio
    fatigue: c.fatigue && !c.fatigue.empty ? c.fatigue : null, // fatigue-limiters.mjs: opt-in in-depth training limiters
  };
}
/** Ticked injuries plus the areas a pain log stops: what warm-ups, drills, cardio choice and intervals stay away from. */
const heldOf = ctx => [...(ctx.injuries || []), ...(ctx.painAreas || [])];
const flagsOf = (m, ctx) => [...m.flags, ...(ctx.extraFlags[m.name] || []), ...(ctx.flagsFor ? ctx.flagsFor(m.name) : [])]; // web: flagsFor adds the elbow rule (program-generator.mjs injuryFlags)
/** Drills and warm-up drills: pool flags + the name-based extra flags + keyword rules (web; Swift filtered pool flags only). */
const drillFlags = (d, ctx) => [...d.flags, ...(ctx.extraFlags[d.name] || []), ...(ctx.flagsFor ? ctx.flagsFor(d.name) : [])];

export function fatigueOf(t) {
  switch (t) {
    case "fullBody": case "limbs": return [2, 3, 3];
    case "upper": case "push": case "pull": case "chest": case "torso": return [3, 0, 2];
    case "back": return [3, 1, 2];
    case "shoulders": return [3, 0, 1];
    case "arms": return [2, 0, 1];
    default: return [0, 3, 3];
  }
}
export function specFatigue(s) {
  switch (s.kind) {
    case "strength": { const ts = s.groups?.length ? s.groups : [s.template || "fullBody"]; const f = [0, 0, 0]; for (const t of ts) fatigueOf(t).forEach((v, i) => { f[i] = Math.max(f[i], v); }); return f; }
    case "mixed": return s.template === "upper" ? [3, 1, 2] : s.template === "lower" ? [0, 3, 2] : [2, 2, 2];
    case "zone2": return [0, 1, 1];
    case "intervals": return [0, 2, 3];
    case "gentleIntervals": return [0, 2, 2];
    default: return [0, 0, 0];
  }
}
export const isHard = s => Math.max(...specFatigue(s)) >= 3;

export function patterns(t, variant) {
  switch (t) {
    case "fullBody": return [["squat", "hPush", "hPull", "hamIso", "core", "vPull", "lateral", "glute", "calf", "biceps", "triceps"],
      ["hinge", "vPush", "vPull", "lunge", "carry", "hPush", "hamIso", "rearDelt", "triceps", "biceps"],
      ["squat", "hPush", "hPull", "hinge", "core", "vPush", "lateral", "rearDelt", "biceps", "triceps"]][variant % 3];
    case "upper": return ["hPush", "hPull", "vPull", "vPush", "chestIso", "lateral", "triceps", "biceps", "rearDelt"];
    case "lower": return variant % 2 === 0 ? ["squat", "hinge", "lunge", "hamIso", "calf", "core", "glute", "quadIso"] : ["hinge", "squat", "glute", "quadIso", "hamIso", "calf", "core", "lunge"];
    case "push": return ["hPush", "vPush", "chestIso", "lateral", "triceps", "hPush"];
    case "pull": return ["vPull", "hPull", "rearDelt", "biceps", "hPull", "biceps"];
    case "legs": return ["squat", "hinge", "lunge", "quadIso", "hamIso", "calf", "glute", "core"];
    case "chest": return ["hPush", "hPush", "chestIso", "hPush", "triceps"];
    case "back": return ["vPull", "hPull", "hPull", "vPull", "rearDelt"];
    case "shoulders": return ["vPush", "lateral", "rearDelt", "vPush", "lateral"];
    case "arms": return ["biceps", "triceps", "biceps", "triceps", "biceps", "triceps"];
    case "torso": return ["hPush", "hPull", "vPush", "vPull", "chestIso", "rearDelt"];
    case "limbs": return ["squat", "hinge", "biceps", "triceps", "lunge", "calf"];
  }
  return [];
}
export function fallback(p) {
  switch (p) {
    case "lunge": case "hinge": case "squat": return ["glute"];
    case "vPull": return ["hPull"];
    case "vPush": case "rearDelt": return ["lateral"];
    case "chestIso": case "triceps": return ["hPush"];
    case "quadIso": return ["squat"];
    case "hamIso": return ["hinge", "glute"];
    case "carry": return ["core"];
    default: return [];
  }
}
/** What a movement needs besides the weight itself. A dumbbell press without a bench is a floor press, so it is not offered. */
const ALSO_NEEDS = {
  "Back Squats": { barbell: ["rack"] }, "Barbell Box Squats": { barbell: ["rack"] }, "Front Squats": { barbell: ["rack"] }, "Barbell Bench Press": { barbell: ["bench", "rack"] },
  "Barbell Hip Thrusts": { barbell: ["bench"] }, "Landmine Press": { barbell: ["landmine"] }, "Half-Kneeling Landmine Press": { barbell: ["landmine"] },
  "Dumbbell Bench Press": { dumbbell: ["bench"] }, "Incline Dumbbell Press": { dumbbell: ["bench"] }, "Neutral-Grip Dumbbell Press": { dumbbell: ["bench"] }, "Dumbbell Flyes": { dumbbell: ["bench"] },
  "Chest-Supported Rows": { dumbbell: ["bench"] }, "Hip Thrusts": { dumbbell: ["bench"] }, "Band-Assisted Pull-ups": { band: ["pullupBar"] }, "Weighted Dips": { machine: ["pullupBar"] },
};
/** The ways this player can do a movement with what they have: its gear, minus any that is missing its bench, rack or bar. Empty: they can't. */
export const usableGear = (m, own) => m.gear.filter(g => own.includes(g) && (ALSO_NEEDS[m.name]?.[g] || []).every(n => own.includes(n)));
/** Prime-mover muscle keys of a catalog lift (the same keys the soreness check-in offers), for matching sore muscles to lifts. */
export function musclesOf(name) {
  const prep = /^(?:Warm-up: )?(?:Ramp-up Sets for|Practice Set of) (.+?)(?: \(.*)?$/.exec(String(name || ""));
  if (prep) return musclesOf(prep[1]);
  const m = CATALOG.find(x => x.name === name);
  return m ? Object.keys(m.muscles || {}).filter(k => (m.muscles[k] || 0) >= 0.5) : [];
}
export function gearRank(m, ctx) {
  const g = usableGear(m, ctx.gear);
  if (g.some(x => x === "barbell" || x === "machine")) return 0;
  if (g.some(x => ["dumbbell", "kettlebell", "cable", "pullupBar", "landmine", "suspension", "medicineBall", "slamBall"].includes(x))) return 1;
  return g.some(x => ["bandHandle", "bandLoop", "stabilityBall", "abWheel", "gripTrainer"].includes(x)) ? 2 : 3;
}
export function ranked(q, ctx, intensity, used) {
  // A sore area held out after logged pain is routed around exactly like an injury the player named: the slot goes to a lift
  // that does not load it, instead of losing its lift at the end of the build (program-generator.mjs clearHeld).
  let c = CATALOG.filter(m => m.pattern === q && usableGear(m, ctx.gear).length && disjoint(flagsOf(m, ctx), heldOf(ctx)) && !ctx.avoid.includes(painKey(m.name)));
  c = ctx.jointSafe ? c.filter(m => m.longevity >= 0) : c.filter(m => !m.longevityOnly);
  if (ctx.beginner) c = c.filter(m => m.beginner);
  c = c.filter(m => !m.skill || (ctx.skills ? ctx.skills.includes(m.skill) : !m.skillOnly)); // gymnastics lifts need the skill ticked
  // Bands are the last resort (Daniel, 2026-12-18: free weights beat bands for hypertrophy, so bands are used last
  // and least). Remember whether a free-weight option survived the safety filters above: the weekly joint limits
  // and the already-used-today filter below must not silently demote the player to band work when one did — the
  // slot hands over to pick()'s fallback pattern instead. When safety itself ruled the free weights out (a hurt
  // elbow flags every loaded row; Band Rows is the gentle row that remains), band work is still allowed.
  const tierOf = m => Math.min(2, Math.max(0, gearRank(m, ctx) - 1));
  const freeWeightExisted = q !== "core" && q !== "carry" && c.some(m => tierOf(m) === 0);
  // Before the intensity filters, so a heavy lift at its limit hands over to the next variation. Weekly joint limits: drop exercises (and isolation patterns) already used as often as their joints allow.
  if (ctx.weekUse) c = c.filter(m => J.allowed(m, ctx.weekUse));
  // The goal's own lifts come first (goal-plan.mjs). Everything before this has already honoured gear, injuries, pain stops and the weekly
  // joint limits, so an unsafe or impossible main lift is never forced; an exercise made for the player's injury still wins. Placed before the intensity filters so a bodyweight or light goal lift (push-ups, pull-ups) is not dropped from a heavy day; if the intensity rules out every featured lift the day falls back to them as usual.
  let featuredApplied = false;
  if (ctx.featured.size) {
    const fe = c.filter(m => ctx.featured.has(m.name) && !used.has(m.name)), safe = m => !disjoint(m.safeFor, ctx.injuries);
    if (fe.length && (!c.some(safe) || fe.some(safe))) { c = fe; featuredApplied = true; }
  }
  if (intensity === "heavy") { const h = c.filter(m => m.heavy); if (h.length) c = h; }
  else { const l = c.filter(m => !m.heavyOnly); if (l.length) c = l; }
  if (intensity === "endurance" || intensity === "circuit") { const l = c.filter(m => !m.heavy); if (l.length) c = l; }
  c = c.filter(m => !used.has(m.name));
  if (!c.length) return [];
  if (q !== "core" && q !== "carry") {
    const best = Math.min(...c.map(tierOf));
    // A goal's featured lifts are deliberate even when they are light, so they are exempt from the band guard.
    if (freeWeightExisted && best === 1 && !featuredApplied) return []; // tier 1 is band/small-gear work; bodyweight (tier 2) variety still stands
    c = c.filter(m => tierOf(m) === best);
  }
  // Building muscle: of the lifts still standing, only those within a step of the best one for growth take a turn, so the
  // rotation between days never reaches a swing, a hold or a shortened lift while a full-range lift is there to do.
  const growth = forGrowth(ctx, intensity);
  if (growth) { const top = Math.max(...c.map(m => growthFit(m.name))); c = c.filter(m => growthFit(m.name) >= top - 1); }
  const lon = ctx.jointSafe || ctx.preferLongevity;
  const care = !!ctx.weekUse?.opts?.jointCare, seen = m => ctx.weekUse?.names.get(m.name) || 0;
  return c.sort((a, b) => {
    const sa = disjoint(a.safeFor, ctx.injuries) ? 1 : 0, sb = disjoint(b.safeFor, ctx.injuries) ? 1 : 0;
    if (sa !== sb) return sa - sb;
    if (lon && a.longevity !== b.longevity) return b.longevity - a.longevity;
    if (ctx.fatigue) {
      const fa = limiterPenalty(a, ctx.fatigue, intensity), fb = limiterPenalty(b, ctx.fatigue, intensity);
      if (fa !== fb) return fa - fb;
    }
    // Rotate: an exercise not yet used this week beats a repeat; under joint care the lower joint stress wins next.
    if (seen(a) !== seen(b)) return seen(a) - seen(b);
    if (care) { const pa = J.peakStress(a), pb = J.peakStress(b); if (Math.abs(pa - pb) >= 0.25) return pa - pb; }
    const ra = gearRank(a, ctx), rb = gearRank(b, ctx);
    if (ra !== rb) return ra - rb;
    if (growth && growthFit(a.name) !== growthFit(b.name)) return growthFit(b.name) - growthFit(a.name);
    return ORDER.get(a.name) - ORDER.get(b.name);
  });
}
/**
 * Building muscle, is this swing, hold or shortened lift surplus to the day? It is when a full-range lift already there trains
 * the same main muscle: the sets are better spent on that lift. With nothing else for the muscle, it stays.
 */
export function surplus(m, items, ctx, intensity) {
  if (!m || m.pattern === "core" || m.pattern === "carry" || !forGrowth(ctx, intensity) || growthFit(m.name) > -1) return false;
  const main = Object.keys(m.muscles).filter(g => m.muscles[g] >= 1);
  return items.some(it => it.kind === "lift" && it.name !== m.name && growthFit(it.name) > -1 && main.some(g => (it.muscles?.[g] || 0) >= 1));
}
export function pick(p, variant, ctx, intensity, used, present = new Set()) {
  const m = pickStrict(p, variant, ctx, intensity, used, present);
  if (m || !ctx.jointSafe) return m;
  // Joint-safe selection found nothing for this pattern or the patterns that stand in for it. Rather than leave the muscle with
  // no work at all, take the gentlest lift the player's gear, injuries and pain stops allow. It is still built joint-safe:
  // eight reps or more (makeItem), never a heavy day's low reps.
  const open = ranked(p, { ...ctx, jointSafe: false, preferLongevity: true }, intensity === "heavy" ? "general" : intensity, used);
  return open.sort((a, b) => b.longevity - a.longevity)[0] || null;
}
function pickStrict(p, variant, ctx, intensity, used, present = new Set()) {
  const chain = [p, ...fallback(p).filter(x => !present.has(x))];
  // Building muscle, a slot left with only a swing, a hold or a shortened lift first asks its stand-in patterns for a
  // full-range lift (a second squat beats a wall sit). When they have none either, as can happen around an injury or with
  // no equipment, the slot keeps what it had: some work for the muscle beats none. Trunk work always keeps what it has.
  const growth = forGrowth(ctx, intensity) && p !== "core" && p !== "carry";
  let poor = null;
  for (let qi = 0; qi < chain.length; qi++) {
    const c = ranked(chain[qi], ctx, intensity, used);
    if (!c.length) continue;
    if (growth && growthFit(c[0].name) <= -1) { poor ??= c[0]; continue; }
    if (qi === 0 && intensity === "heavy" && !c.some(m => m.heavy) && gearRank(c[0], ctx) >= 2) {
      for (const f of chain.slice(1)) { const h = ranked(f, ctx, "heavy", used).find(m => m.heavy); if (h) return h; }
    }
    if (ctx.jointSafe) {
      const key = m => `${disjoint(m.safeFor, ctx.injuries) ? 1 : 0}|${m.longevity}`;
      const top = key(c[0]), best = c.filter(m => key(m) === top);
      return best[variant % Math.min(best.length, 3)];
    }
    // Building muscle with the week's use known: the list is already in turn order (a lift not yet used this week first), so the
    // best lift whose turn it is takes the slot. Counting the variant on top would skip it for the next one down.
    if (ctx.weekUse && forGrowth(ctx, intensity)) return c[0];
    return c[variant % Math.min(c.length, 3)];
  }
  return poor;
}
/**
 * The decision trail of one pick: the lifts for the same slot that the player's equipment allows and that would normally come
 * before the one chosen, each with the rule that set it aside, as [name, code]. At most two. Codes: an injury area ("Knee"),
 * "pain" (stopped after a pain entry), "level" (waits for more training), "joints" (kept out of a joint-safe plan), "week"
 * (its joints have had their share this week), "goal" (the chosen lift is one the goal names), "heavy" and "light" (wrong for
 * today's reps), "used" (already in this workout or the one before), "made" (the chosen lift is made for an injury the
 * player has), "gentler" (the chosen lift is easier on the joints), "turn" (it is another day's turn). `p` is the slot's
 * pattern; when the chosen lift has another pattern it stands in for the slot, and "gear" means nothing for the slot can
 * be done with the player's equipment. Call it before the pick is added to `used` and recorded for the week.
 */
export function passedOver(p, m, ctx, intensity, used) {
  const tried = c => c.pattern === p && c.name !== m.name && (!c.skill || (ctx.skills ? ctx.skills.includes(c.skill) : !c.skillOnly)) && (ctx.jointSafe || !c.longevityOnly);
  const pool = CATALOG.filter(c => tried(c) && usableGear(c, ctx.gear).length), standIn = m.pattern !== p;
  if (standIn && !pool.length) return [["", "gear"]];
  const before = c => standIn || gearRank(c, ctx) < gearRank(m, ctx) || (gearRank(c, ctx) === gearRank(m, ctx) && ORDER.get(c.name) < ORDER.get(m.name));
  const lon = ctx.jointSafe || ctx.preferLongevity, care = !!ctx.weekUse?.opts?.jointCare, seen = c => ctx.weekUse?.names.get(c.name) || 0;
  const strict = ctx.jointSafe && m.longevity >= 0; // a joint-safe plan that had to reach past its own list says nothing about joints
  const why = c => {
    const hurt = flagsOf(c, ctx).find(f => ctx.injuries.includes(f));
    if (hurt) return hurt;
    if (ctx.avoid.includes(painKey(c.name))) return "pain";
    if (ctx.jointSafe && c.longevity < 0) return strict ? "joints" : null;
    if (ctx.beginner && !c.beginner) return "level";
    if (ctx.weekUse && !J.allowed(c, ctx.weekUse)) return "week";
    if (ctx.featured.has(m.name) && !ctx.featured.has(c.name)) return "goal";
    if (intensity === "heavy" ? m.heavy && !c.heavy : c.heavyOnly && !m.heavyOnly) return intensity === "heavy" ? "heavy" : "light";
    if ((intensity === "endurance" || intensity === "circuit") && c.heavy && !m.heavy) return "light";
    if (used.has(c.name)) return "used";
    if (standIn) return null;
    if (!disjoint(m.safeFor, ctx.injuries) && disjoint(c.safeFor, ctx.injuries)) return "made";
    if (lon && m.longevity > c.longevity) return "gentler";
    if (seen(c) > seen(m)) return "turn";
    if (care && J.peakStress(c) - J.peakStress(m) >= 0.25) return "gentler";
    return "turn";
  };
  const out = [];
  for (const c of pool.filter(before).sort((a, b) => gearRank(a, ctx) - gearRank(b, ctx) || ORDER.get(a.name) - ORDER.get(b.name))) {
    const code = why(c);
    if (code && (!out.length || out[0][1] === code)) out.push([c.name, code]);
    if (out.length === 2) break;
  }
  return out;
}

// ---------- Paired sets (sessions of 30 minutes or less) ----------
const BIG_LOWER = new Set(["squat", "hinge", "lunge"]);
/** Small moves that fit inside a big lift's rest without taking anything from it. */
export const RIDERS = new Set(["biceps", "triceps", "calf", "core", "lateral", "rearDelt"]);
/**
 * How well two lifts go back to back. -1: never (they share a muscle, both are big leg lifts, or one is a carry, which
 * takes the grip the other needs). 3: a push with a pull. 2: a big lift with a small move. 1: two small moves. 0: anything else.
 */
export function pairScore(a, b) {
  if (a.pattern === "carry" || b.pattern === "carry") return -1;
  if (BIG_LOWER.has(a.pattern) && BIG_LOWER.has(b.pattern)) return -1;
  for (const g of Object.keys(a.muscles)) if (a.muscles[g] >= 0.5 && (b.muscles[g] || 0) >= 0.5) return -1;
  const ra = region(a.pattern), rb = region(b.pattern), ca = isCompound(a.pattern), cb = isCompound(b.pattern);
  if ((ra === 0 && rb === 1) || (ra === 1 && rb === 0)) return 3;
  if (ca !== cb && RIDERS.has(ca ? b.pattern : a.pattern)) return 2;
  return !ca && !cb ? 1 : 0;
}
const pairLabel = it => (typeof it.superset === "string" && /^p\d+$/.test(it.superset) ? it.superset : null);
/**
 * Marks who costs half the usual time (`rides`): the small move of a pair with one big lift, which is done inside the big
 * lift's rest, and every station of a round of three, where two other lifts fill each lift's rest.
 */
function markRiders(group) {
  for (const it of group) delete it.rides;
  if (group.length >= 3) { for (const it of group) it.rides = true; return; }
  if (group.length === 2 && isCompound(group[0].pattern) !== isCompound(group[1].pattern)) {
    const small = isCompound(group[0].pattern) ? group[1] : group[0];
    if (RIDERS.has(small.pattern)) small.rides = true;
  }
}
/**
 * Pairs a session's lifts so each pair is done back to back. The best matches are made first (a push with a pull, then a
 * big lift with a small move), a lift nothing suits stays on its own, and pairs keep the order of their first lift. With
 * `trio`, a main lift left on its own becomes the third station of the first pair it suits. Mutates `items` (order,
 * `superset`, `rides`) and returns it.
 */
export function pairUp(items, trio = false) {
  for (const it of items) { it.superset = false; delete it.rides; }
  const matches = [];
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) { const sc = pairScore(items[i], items[j]); if (sc >= 0) matches.push([sc, i, j]); }
  matches.sort((x, y) => y[0] - x[0] || x[1] - y[1] || x[2] - y[2]);
  const mate = new Map();
  for (const [, i, j] of matches) if (!mate.has(i) && !mate.has(j)) { mate.set(i, j); mate.set(j, i); }
  const groups = [], placed = new Set();
  items.forEach((it, i) => {
    if (placed.has(i)) return;
    const g = [it]; placed.add(i);
    if (mate.has(i)) { g.push(items[mate.get(i)]); placed.add(mate.get(i)); }
    groups.push(g);
  });
  if (trio) for (const solo of groups.filter(g => g.length === 1 && g[0].essential)) {
    const home = groups.find(g => g.length === 2 && g.every(x => pairScore(x, solo[0]) >= 0));
    if (home) { home.push(solo[0]); solo.length = 0; }
  }
  let n = 0;
  for (const g of groups) if (g.length > 1) { n++; for (const it of g) it.superset = `p${n}`; markRiders(g); }
  items.splice(0, items.length, ...groups.flat());
  return items;
}
/** The pairs of a session as lists of lifts, in order; a lift on its own is a list of one. */
export function pairGroups(items) {
  const out = [], at = new Map();
  for (const it of items) {
    const k = pairLabel(it);
    if (k && at.has(k)) at.get(k).push(it); else { const g = [it]; out.push(g); if (k) at.set(k, g); }
  }
  return out;
}
/**
 * After lifts were taken out of a paired session: a lift whose partner is gone goes back to full rests, and a small move
 * only rides while its big lift is still there. Returns true when anything changed (the session's minutes then changed too).
 */
export function settlePairs(items) {
  let changed = false;
  for (const g of pairGroups(items.filter(it => it.kind === "lift" && pairLabel(it)))) {
    if (g.length === 1) { g[0].superset = false; if (g[0].rides) delete g[0].rides; changed = true; continue; }
    const rode = g.filter(it => it.rides).length;
    markRiders(g);
    if (g.filter(it => it.rides).length !== rode) changed = true;
  }
  return changed;
}
/**
 * A short session's lifts as pairs. The day's main lifts always stay; every other lift is tried in the plan's own order and
 * kept when the session still fits, up to six lifts in 30 minutes and four in 20. Every lift starts at two sets (one where
 * the plan's own count is one), so a lift is left out whole before any lift drops under that, and the time left over goes
 * to whole rounds: one more set for each lift of a pair.
 */
function pairedItems(items, budget, ctx) {
  const all = [...items], want = new Map(all.map(it => [it, it.sets]));
  const most = Math.min(ctx.maxExercises, budget >= 22 ? 6 : budget >= 13 ? 4 : 3);
  const time = xs => xs.reduce((a, it) => a + duration(it), 0);
  for (const it of all) it.sets = Math.min(2, it.sets);
  let kept = all.filter(it => it.essential);
  if (!kept.length) kept = all.slice(0, 1);
  // Pairs are the rule. Only when the main lifts alone run long does the one on its own join a pair as a third station.
  const trio = time(pairUp(kept)) > budget + 1e-9;
  pairUp(kept, trio);
  for (const it of all) {
    if (kept.includes(it) || kept.length >= most) continue;
    const trial = pairUp(all.filter(x => x === it || kept.includes(x)), trio); // always in the plan's own order
    if (time(trial) <= budget + 1e-9) kept = trial; else pairUp(kept, trio);
  }
  // The main lifts alone still run long: single sets from the last lift back, then the last lift goes.
  for (let i = kept.length - 1; time(kept) > budget && i >= 0; i--) if (kept[i].sets > 1) kept[i].sets--;
  while (time(kept) > budget && kept.length > 1) { kept.pop(); pairUp(kept, true); }
  const hurt = heldOf(ctx).length || ctx.avoid.length, fill = ctx.intensity === "maxTime" || ctx.intensity === "allOut" || ctx.intensity === "maxTraining";
  const top = it => topSets(it, ctx);
  const caps = [it => want.get(it), it => Math.min(4, top(it))];
  if (hurt || fill) caps.push(it => Math.min(ctx.liftCeiling, top(it) + (isHold(it) ? 0 : 1)));
  for (const cap of caps) {
    let grew = true;
    while (grew) {
      grew = false;
      for (const g of pairGroups(kept)) {
        if (!g.every(it => it.sets < cap(it))) continue;
        if (time(kept) + g.reduce((a, it) => a + setCost(it), 0) <= budget + 1e-9) { for (const it of g) it.sets++; grew = true; }
      }
    }
  }
  return kept;
}
export function reps(i, compound, ctx) {
  const exp = ctx.config.experience;
  switch (i) {
    case "heavy": return compound ? (ctx.beginner ? "5" : exp === "Intermediate" ? "4-6" : "3-5") : "8-12";
    case "hypertrophy": return compound ? (ctx.beginner ? "8-12" : "6-10") : "10-15";
    case "foundation": return compound ? (ctx.beginner ? "10-15" : "8-12") : (ctx.beginner ? "12-15" : "10-15");
    case "general": return compound ? "8-12" : "10-15";
    case "endurance": return compound ? "12-15" : "15-20";
    case "circuit": return compound ? "10-12" : "12-15";
  }
  return "8-12";
}
export function perSet(i, compound) {
  if (!compound) return i === "circuit" ? 1.5 : 2.0;
  return { heavy: 3.5, hypertrophy: 2.75, foundation: 2.75, general: 2.5, endurance: 2.0, circuit: 1.75 }[i];
}
export function region(p) {
  if (p === "hPush" || p === "vPush") return 0;
  if (p === "hPull" || p === "vPull") return 1;
  if (p === "squat" || p === "hinge" || p === "lunge") return 2;
  return null;
}
export function makeItem(m, sets, intensity, ctx) {
  const compound = isCompound(m.pattern);
  let r = m.reps ?? (intensity === "heavy" && compound && !m.heavy ? "6-8" : reps(intensity, compound, ctx));
  const lo = parseInt(r.split("-")[0], 10);
  if (ctx.jointSafe && Number.isFinite(lo) && lo < (ctx.beginner && compound ? 10 : 8)) r = compound ? reps("foundation", true, ctx) : "8-12";
  // Under 18, a lift with weight on it is never programmed under the floor: strength still builds at 6 to 10 reps, and the
  // heaviest low-rep work waits for an adult frame and a coach. Bodyweight moves keep their own reps (five pull-ups are five pull-ups).
  else if (ctx.repFloor && Number.isFinite(lo) && lo < ctx.repFloor && m.gear.some(g => ["barbell", "dumbbell", "kettlebell", "cable", "machine", "landmine"].includes(g)) && !m.gear.includes("bodyweight"))
    r = ctx.repFloor >= 8 ? (compound ? "8-12" : "10-15") : (compound ? "6-8" : "8-12");
  return item({ kind: "lift", name: m.name, sets, reps: r, pattern: m.pattern, muscles: { ...m.muscles }, perSet: perSet(intensity, compound),
    heavyLoad: intensity === "heavy" && compound && m.heavy, gear: [...m.gear] });
}
export function strengthItems(input, variant, intensity, budget, ctx, used) {
  let pats = [...input];
  if (ctx.goal === "Build Muscle") pats = [...pats.filter(p => p !== "core" && p !== "carry"), ...pats.filter(p => p === "core" || p === "carry")];
  const ess = [];
  for (let r = 0; r < 3; r++) {
    const i = pats.findIndex(p => region(p) === r && region(pick(p, variant, ctx, intensity, used)?.pattern) === r);
    if (i >= 0) ess.push(i);
  }
  ess.sort((a, b) => a - b);
  pats = [...ess.map(i => pats[i]), ...pats.filter((_, i) => !ess.includes(i))];
  // Called-out focus muscles keep their slots: their isolation patterns fill before other isolation,
  // so a short day cuts something else instead of the very muscles the player asked to grow.
  const focus = new Set(ctx.config?.focusAreas || []);
  if (focus.size) {
    const isoGroup = { biceps: "Biceps", triceps: "Triceps", calf: "Calves", lateral: "Shoulders", rearDelt: "Shoulders", chestIso: "Chest", quadIso: "Quads", hamIso: "Hamstrings", glute: "Glutes" };
    const head = pats.slice(0, ess.length), tail = pats.slice(ess.length);
    pats = [...head, ...tail.filter(p => focus.has(isoGroup[p])), ...tail.filter(p => !focus.has(isoGroup[p]))];
  }
  let items = [];
  const present = new Set();
  pats.forEach((p, k) => {
    if (items.length >= ctx.maxExercises && !ctx.paired) return; // a paired session tries every slot: its small moves come last and cost little
    const m = pick(p, variant, ctx, intensity, used, present);
    if (!m || surplus(m, items, ctx, intensity)) return;
    if (m.pattern !== p && present.has(m.pattern)) return;
    const compound = isCompound(m.pattern);
    let sets = compound ? (intensity === "heavy" ? ctx.compoundSets : Math.min(3, ctx.compoundSets)) : ctx.isoSets;
    if (intensity === "heavy" && compound && !ctx.beginner) sets = Math.min(ctx.liftCeiling, sets + 1);
    const over = passedOver(p, m, ctx, intensity, used);
    used.add(m.name); present.add(m.pattern); J.record(m, ctx.weekUse);
    const it = makeItem(m, sets, intensity, ctx);
    it.sets = Math.min(it.sets, topSets(it, ctx));
    it.essential = k < ess.length && region(m.pattern) != null;
    // A stand-in marker needs its reason beside it: a fallback with nothing picked over says nothing, so it carries no trail at all.
    if (over.length) { it.over = over; if (m.pattern !== p) it.standIn = true; }
    items.push(it);
  });
  // A lift that was picked and then left out is no longer in the week: its joints get their days back (joints.mjs).
  const picked = [...items], settle = kept => {
    const out = picked.filter(it => !kept.includes(it));
    ctx.cut?.push(...out.map(it => it.name));
    for (const it of out) J.forget(it, ctx.weekUse, kept);
    return kept;
  };
  if (ctx.paired) return settle(pairedItems(items, budget, ctx));
  const leave = i => items.splice(i, 1);
  const time = () => items.reduce((a, it) => a + duration(it), 0);
  const lastIdx = f => { for (let i = items.length - 1; i >= 0; i--) if (f(items[i])) return i; return -1; };
  const superset = () => {
    const pu = items.findIndex(it => it.essential && region(it.pattern) === 0), pl = items.findIndex(it => it.essential && region(it.pattern) === 1);
    if (pu < 0 || pl < 0 || items[pu].superset) return;
    items[pu].superset = true; items[pl].superset = true;
    if (pl !== pu + 1) { const [pull] = items.splice(pl, 1); items.splice(pl > pu ? pu + 1 : pu, 0, pull); }
  };
  const loop = (cond, f, act) => { let i; while (cond() && (i = lastIdx(f)) >= 0) act(i); };
  if (ctx.length <= 40 && time() > budget) superset();
  loop(() => time() > budget, it => !it.essential && it.sets > 2, i => items[i].sets--);
  loop(() => time() > budget, it => it.essential && it.sets > 3, i => items[i].sets--);
  loop(() => time() > budget && items.length > 4, it => !it.essential, leave);
  if (time() > budget) superset();
  loop(() => time() > budget, it => !it.essential, leave);
  loop(() => time() > budget, it => it.sets > 2, i => items[i].sets--);
  loop(() => time() > budget, it => it.sets > 1, i => items[i].sets--);
  while (time() > budget && items.length > 1) leave(items.length - 1);
  for (const compoundPass of [true, false]) {
    let grew = true;
    while (grew) {
      grew = false;
      for (const it of items) {
        if (isCompound(it.pattern) !== compoundPass) continue;
        const cap = topSets(it, ctx);
        const step = setCost(it);
        if (it.sets < cap && time() + step <= budget) { it.sets++; grew = true; }
      }
    }
  }
  settle(items);
  // Backfill (Daniel, 2026-12-19): injuries and pain stops can empty whole patterns, leaving the session well
  // under its time with the survivors already at their normal caps. Spend the gap where it is safe: one
  // more set per surviving lift (their weekly groups are under volume from the lost lifts anyway), never past the lift ceiling.
  // Intensity (Daniel, 2026-12-19): maxTime and allOut spend the same leftover gap even when nothing hurts —
  // the base caps above are already raised for those modes, so one extra set per move is enough here.
  const fillMode = ctx.intensity === "maxTime" || ctx.intensity === "allOut" || ctx.intensity === "maxTraining";
  if ((heldOf(ctx).length || ctx.avoid.length || fillMode) && time() < budget - 3) {
    const headroom = 1;
    for (const compoundPass of [true, false]) {
      let grew = true;
      while (grew) {
        grew = false;
        for (const it of items) {
          if (isCompound(it.pattern) !== compoundPass) continue;
          const cap = Math.min(ctx.liftCeiling, topSets(it, ctx) + (isHold(it) ? 0 : headroom));
          const step = setCost(it);
          if (it.sets < cap && time() + step <= budget) { it.sets++; grew = true; }
        }
      }
    }
  }
  return items;
}
/** A mobility scheme done as a single set: "2x10" -> "1x10", "2x45s" -> "1x45s". The reps or hold per set stay the same. */
export const oneSet = scheme => String(scheme).replace(/^\s*\d+\s*x\s*/i, "1x");
/** cooldown: these drills close a day whose main work is done (lifting, cardio, intervals), so mobility moves are one set
 *  (7.39.0: "Thoracic Rotations 2 x 10" as a cooldown read as too much). Mobility and recovery days keep their 2 sets. */
export function drills(minutes, balance, stability, offset, ctx, used, coreFirst = false, cooldown = false) {
  if (minutes < 2) return [];
  const ok = d => disjoint(drillFlags(d, ctx), heldOf(ctx)) && (d.gear ? !disjoint(d.gear, ctx.gear) : true);
  // ROM screen steering (WORLD_CLASS_GAPS Objective 4): restricted areas go first, stable order otherwise.
  const romFail = new Set(ctx.romAreas || []);
  const hit = d => (d.areas || []).some(x => romFail.has(x)) ? 0 : 1;
  const preferFail = pool => [...pool].sort((a, b) => hit(a) - hit(b));
  const mob = preferFail(MOBILITY_POOL.filter(ok)), bal = BALANCE_POOL.filter(ok), stab = STABILITY_POOL.filter(ok);
  let order = [["mobility", mob, 2.5]];
  if (balance) order.push(["balance", bal, 3]);
  order.push(["mobility", mob, 2.5]);
  if (stability) order.push(["stability", stab, 3]);
  if (coreFirst) order = [["stability", stab.filter(d => d.name !== "Glute Bridge Hold"), 2.5], ["balance", bal, 2.5], ["mobility", mob, 2.5]];
  const items = [], counters = {};
  let spent = 0, k = 0;
  while (spent + 2.5 <= minutes + 0.5 && k < 40) {
    const [kind, pool, t] = order[k % order.length];
    k++;
    if (!pool.length) continue;
    let n = counters[kind] || 0, d = pool[(offset + n) % pool.length], tries = 0;
    while (used.has(d.name) && tries < pool.length) { n++; tries++; d = pool[(offset + n) % pool.length]; }
    counters[kind] = n + 1;
    if (used.has(d.name)) continue;
    used.add(d.name);
    const it = item({ kind, name: d.name, reps: cooldown && kind === "mobility" ? oneSet(d.scheme) : d.scheme, minutes: t });
    if (kind === "stability" && d.name !== "Glute Bridge Hold") { it.sets = parseInt(d.scheme.split("x")[0], 10) || 0; it.muscles = { Core: 1 }; }
    items.push(it);
    spent += t;
  }
  return items;
}
// ---------- Cardio: one purposeful activity per block (cardio-modality.mjs), never a list to pick from ----------
const modInput = (ctx, role, extra = {}) => ({ role, gear: ctx.gear, injuries: heldOf(ctx), goalId: ctx.goalId, aim: ctx.goal, jointSafe: ctx.jointSafe, beginner: ctx.beginner, ...(ctx.modalityDay || {}), ...extra });
/** The activity chosen for a block ("zone2", "long", "pulse", "finisher", "intervals"): { id, name, why }. */
export const modalityFor = (ctx, role, extra) => CM.chooseModality(modInput(ctx, role, extra));
const zone2Role = ctx => (ctx.longCardio ? "long" : "zone2");
export const zone2Name = ctx => `Zone 2 Cardio (${modalityFor(ctx, zone2Role(ctx)).name})`;
/** Zone 2 is 60 to 70 percent of max heart rate: a tested max when the player has one, else an estimate from age (208 minus 0.7 x age). */
const hrBand = ctx => { const mx = ctx.maxHR || (ctx.age ? Math.round(208 - 0.7 * ctx.age) : null); return mx ? { lo: Math.round(mx * 0.6), hi: Math.round(mx * 0.7), tested: !!ctx.maxHR } : null; };
export const gentleRaise = minutes => item({ kind: "warmup", name: "Warm-up: Gentle Pulse Raise (slow walking, arms swinging)", minutes, aerobic: minutes * 0.5 });
export const zone2 = (minutes, ctx) => {
  const m = modalityFor(ctx, zone2Role(ctx)), band = hrBand(ctx);
  const how = CM.howFor(m.id, CM.available(ctx.gear)) + (band && !band.tested ? ` Aim for about ${band.lo} to ${band.hi} beats a minute (60 to 70 percent of a max estimated from your age).` : "");
  return item({ kind: "cardio", name: `Zone 2 Cardio (${m.name})` + (ctx.maxHR ? ` (~${band.lo}-${band.hi} bpm)` : ""), minutes: Math.round(minutes), aerobic: Math.round(minutes), why: m.why, how });
};
const LETTERS = ["A", "B", "C", "D", "E", "F"];
export function strengthLabel(t, i, variant) {
  const tag = { heavy: "Heavy", hypertrophy: "Hypertrophy", endurance: "Strength-Endurance", circuit: "Strength Circuit" }[i] || "Strength";
  const letter = LETTERS[variant % 6];
  const name = { fullBody: "Full Body", upper: "Upper Body", lower: "Lower Body", push: "Push", pull: "Pull", legs: "Legs" }[t] || t[0].toUpperCase() + t.slice(1);
  return `${name} ${tag} ${letter}`;
}
export function sessionCap(kind, ctx) {
  const len = ctx.length;
  switch (kind) {
    case "strength": case "mixed": return len;
    case "intervals": return Math.min(len, ctx.goal === "Longevity" ? 55 : 50);
    case "gentleIntervals": return Math.min(len, ctx.goal === "Longevity" ? 50 : 45);
    case "mobility": return Math.min(len, ctx.goal === "Increase Flexibility" ? 45 : 40);
    case "recovery": return Math.min(len, 40);
    case "zone2": return ctx.healthGoal || ctx.longCardio ? len : Math.min(len, 45);
  }
  return len;
}
export const intervalMode = ctx => modalityFor(ctx, "intervals").name;

// ---------- Warm-up ----------
const W = (name, flags = [], gear = null) => ({ name, flags, gear });
export const WARM_DRILLS = {
  0: [W("Scapular Push-ups (10)"), W("Wall Slides (10)", ["Shoulder"]), W("Band Pull-Aparts (15)", [], ["bandHandle", "cable"]), W("Arm Circles (10 each way)")],
  1: [W("Open-Book T-Spine Rotations (8 each side)"), W("Band Pull-Aparts (15)", [], ["bandHandle", "cable"]), W("Arm Circles (10 each way)"), W("Prone Swimmers (8)")],
  2: [W("Leg Swings (10 each leg)"), W("Knee-to-Wall Ankle Rocks (10 each side)"), W("Spiderman Lunge with Reach (5 each side)", ["Knee"]), W("Slow Bodyweight Box Squats (8)")],
  3: [W("Hip Hinge Drill (10)"), W("Bodyweight Glute Bridges (12)"), W("Leg Swings (10 each leg)"), W("Inchworm Walkouts (5)", ["Low back"])],
  4: [W("Leg Swings (10 each leg)"), W("Walking Knee Hugs (8 each leg)"), W("Knee-to-Wall Ankle Rocks (10 each side)"), W("Build-up Efforts (3 x 20 s, getting faster)")],
};
export const BUILD_UPS = "Build-up Efforts (3 x 20 s, getting faster)";
export function strengthWarmup(len, ctx) {
  const base = len >= 45 ? { raise: 5, drills: ctx.healthGoal ? 4 : 3, ramp: 3 } : len >= 30 ? { raise: 3, drills: 3, ramp: 2 } : { raise: 2, drills: 3, ramp: 2 };
  // Older, hurt, or previously-hurt players warm up longer and gentler (Daniel, 2026-12-18): an extra drill at 55+
  // and when anything is marked injured or stopped, a longer pulse raise at 55+, and fewer reps per drill from 40+
  // (scaled where the drills are picked — rep guidance costs no session time). Extra minutes only land when the
  // session is long enough to absorb them (75+): short sessions are time-pressed by definition, and those players
  // still get the gentler reps and the injury-aware drill routing. The session budget still wins: fitTime trims
  // easy cardio first, and drill counts stay small so small-muscle volume still reaches MEV.
  const sore = (ctx.injuries?.length || 0) + (ctx.painAreas?.length || 0) > 0;
  const roomy = len >= 75, older = ctx.age >= 55;
  // A paired session (30 minutes or less) warms up with what it is about to lift: two drills for the first pair's joints,
  // ramp-up sets of its first lift and a shorter ramp for that lift's partner. The easy cardio stays for players of 55 and
  // over and for anyone with something sore, who need the longer, gentler start more than the minutes; when rehab moves
  // already open the day (program-generator.mjs rehabItems), they are that gentle start.
  if (ctx.paired) { const gentle = (older || sore) && !ctx.rehabOpens; return { raise: gentle ? 2 : 0, drills: 2 + (sore && !ctx.rehabOpens ? 1 : 0), ramp: 2, partner: 1 }; }
  return {
    raise: base.raise + (older && roomy ? 1 : 0),
    drills: base.drills + (older && roomy ? 1 : 0) + (sore ? 1 : 0),
    ramp: base.ramp,
  };
}
export const isLoadable = (it, ctx) => usableGear(it, ctx.gear).some(g => ["barbell", "dumbbell", "kettlebell", "cable", "machine"].includes(g));
/** What the day's lifts train, from their movement patterns: "lower", "upper" or "full". */
export function trainedOf(lifts = []) {
  const low = lifts.filter(it => ["squat", "lunge", "hinge"].includes(it.pattern)).length, up = lifts.filter(it => ["hPush", "vPush", "hPull", "vPull"].includes(it.pattern)).length;
  return low && !up ? "lower" : up && !low ? "upper" : "full";
}
export const pulseRaiseName = (ctx, trained) => `Warm-up: Easy Cardio (${modalityFor(ctx, "pulse", { trained }).name})`;
export function warmDrillItems(areasIn, count, ctx, exclude = new Set()) {
  const out = [], taken = new Set(exclude), areas = areasIn.length ? areasIn : [2, 0, 1];
  // Ticked injuries have always ruled drills out; pain-stop areas do too now — a stopped joint gets no warm-up drill either.
  const heldOut = heldOf(ctx);
  let k = 0;
  while (out.length < count && k < 40) {
    const a = areas[k % areas.length]; k++;
    const d = (WARM_DRILLS[a] || []).find(d => disjoint(drillFlags(d, ctx), heldOut) && (d.gear ? !disjoint(d.gear, ctx.gear) : true) && !taken.has(d.name));
    if (!d) continue;
    taken.add(d.name);
    out.push(item({ kind: "warmup", name: `Warm-up: ${scaleWarmupReps(d.name, ctx)}`, minutes: 1, warmDrill: true }));
  }
  return out;
}
/** Fewer reps per warm-up drill from 40+: longer, gentler prep. Time-based build-ups ("3 x 20 s") are untouched. */
export function scaleWarmupReps(name, ctx) {
  if (!(ctx.age >= 40)) return name;
  return String(name).replace(/\((\d+)( each (?:side|leg|way|arm))?\)/, (_, n, each) => `(${Math.max(5, Math.round(Number(n) * 0.8))}${each || ""})`);
}
export function liftWarmup(lifts, ctx, len) {
  const w = strengthWarmup(len, ctx), areas = [];
  for (const it of lifts) {
    const a = { hPush: 0, vPush: 0, hPull: 1, vPull: 1, squat: 2, lunge: 2, hinge: 3 }[it.pattern];
    if (a != null && !areas.includes(a)) areas.push(a);
  }
  const pm = modalityFor(ctx, "pulse", { trained: trainedOf(lifts) });
  let items = w.raise > 0 ? [item({ kind: "warmup", name: `Warm-up: Easy Cardio (${pm.name})`, minutes: w.raise, why: pm.why })] : [];
  const first = lifts.find(it => it.kind === "lift" && isCompound(it.pattern)) || lifts.find(it => it.kind === "lift");
  const loadable = first ? isLoadable(first, ctx) : false;
  items = items.concat(warmDrillItems(areas, w.drills, ctx));
  if (first) items.push(loadable ? item({ kind: "warmup", name: `Warm-up: Ramp-up Sets for ${first.name} (2-3 lighter sets building to your working weight)`, minutes: w.ramp })
    : item({ kind: "warmup", name: `Warm-up: Practice Set of ${first.name} (1 easy set at half your reps)`, minutes: 1 }));
  else if (w.ramp > 0) items = items.concat(warmDrillItems(areas, w.ramp, ctx, new Set(items.map(i => i.name.slice(9)))));
  // The first lift's partner in a pair is a big lift too: it gets its own, shorter ramp, so neither starts cold.
  const mate = w.partner && first && pairLabel(first) ? lifts.find(it => it !== first && it.superset === first.superset && isCompound(it.pattern) && isLoadable(it, ctx)) : null;
  if (mate) items.push(item({ kind: "warmup", name: `Warm-up: Ramp-up Sets for ${mate.name} (1-2 lighter sets building to your working weight)`, minutes: w.partner }));
  return items;
}
export const liftWarmupMinutes = (len, ctx) => { const w = strengthWarmup(len, ctx); return w.raise + w.drills + w.ramp + (w.partner || 0); };

// ---------- Session builder (SmartPlanner.build) ----------
export function build(spec, ctx, avoid = new Set()) {
  spec = { intensity: "general", variant: 0, groups: [], label: null, template: null, ...spec };
  const len = sessionCap(spec.kind, ctx), used = new Set(avoid);
  let items = [], label, budget = len;
  const mobFinisher = ctx.goal === "Longevity" || ctx.goal === "Increase Flexibility" ? (len >= 45 ? 10 : 5) : (len >= 45 ? 5 : 0);
  const noCoreLift = () => !items.some(it => it.kind === "lift" && (it.pattern === "core" || it.pattern === "carry"));
  switch (spec.kind) {
    case "strength": {
      const groups = spec.groups.length ? spec.groups : [spec.template || "fullBody"];
      let pats = [];
      if (groups.length === 1) pats = patterns(groups[0], spec.variant);
      else { const lists = groups.map(g => patterns(g, spec.variant)); const mx = Math.max(...lists.map(l => l.length)); for (let i = 0; i < mx; i++) for (const l of lists) if (i < l.length) pats.push(l[i]); }
      const finisher = spec.groups.length ? 0 : (mobFinisher >= 10 && ctx.goal !== "Increase Flexibility" ? 5 : mobFinisher);
      budget = len - finisher - liftWarmupMinutes(len, ctx);
      items = strengthItems(pats, spec.variant, spec.intensity, budget, ctx, used);
      items = [...liftWarmup(items, ctx, len), ...items];
      items = items.concat(drills(finisher, ctx.goal === "Longevity", false, spec.variant * 3, ctx, used, ctx.jointSafe && noCoreLift(), true));
      // Backfill, part 2 (Daniel, 2026-12-19): what is still left after lifts and the finisher goes to a joint-safe
      // conditioner — an injured day should use the allotted time, not bank it. Pain stops count as injuries here.
      {
        const spent = items.reduce((a, it) => a + duration(it), 0);
        const hurt = heldOf(ctx).length + ctx.avoid.length > 0;
        const hasCardio = items.some(it => it.kind === "cardio" || it.kind === "intervals");
        if (hurt && !hasCardio && len - spent >= 10) {
          const z = Math.min(20, Math.floor((len - spent) / 5) * 5);
          if (z >= 10) items.push(zone2(z, ctx));
        }
      }
      const shown = spec.intensity === "heavy" && !items.some(it => it.heavyLoad) ? "endurance" : spec.intensity;
      label = spec.label ?? strengthLabel(groups[0], shown, spec.variant);
      if (spec.label == null && items.some(it => it.superset)) label += items.some(pairLabel) ? " (Paired Sets)" : " (Push/Pull Superset)";
      break;
    }
    case "mixed": {
      const t = spec.template || "fullBody", warm = liftWarmupMinutes(len, ctx), fin = len >= 45 ? Math.min(mobFinisher, 8) : 0;
      budget = Math.max(8, Math.min(Math.max(Math.round(len * 0.55), Math.min(len, 20)) - 5, len - warm - fin - 10));
      items = strengthItems(patterns(t, spec.variant), spec.variant, spec.intensity, budget, ctx, used);
      const lifted = items.reduce((a, it) => a + duration(it), 0);
      items = [...liftWarmup(items, ctx, len), ...items];
      const rest = Math.max(10, len - lifted - items.filter(it => it.kind === "warmup").reduce((a, it) => a + it.minutes, 0) - fin);
      if (ctx.goal === "Increase Flexibility") {
        items = items.concat(drills(rest + fin, true, true, spec.variant * 2, ctx, used));
        label = `Strength + Mobility ${LETTERS[spec.variant % 6]}`;
      } else {
        const noCore = noCoreLift();
        let z = rest;
        if (ctx.jointSafe && noCore && fin === 0 && rest >= 12.5) {
          items = items.concat(drills(2.5, false, true, spec.variant * 2 + 5, ctx, used, true));
          z = rest - items.filter(it => it.kind === "stability").reduce((a, it) => a + it.minutes, 0);
        }
        items.push(zone2(z, ctx));
        items = items.concat(drills(fin, ctx.goal === "Longevity", false, spec.variant * 2 + 5, ctx, used, ctx.jointSafe && noCore, true));
        label = `Strength + Zone 2 ${LETTERS[spec.variant % 6]}`;
      }
      break;
    }
    case "zone2": {
      const mob = len >= 40 ? (ctx.healthGoal ? 10 : 5) : 0, b = len >= 30 ? 5 : 3;
      const zm = modalityFor(ctx, zone2Role(ctx));
      items = [item({ kind: "warmup", name: `Warm-up: Easy Build to Zone 2 (${zm.name}: start very easy, raise the pace gradually)`, minutes: b, aerobic: b }), zone2(len - mob - b, ctx)];
      items = items.concat(drills(mob, ctx.goal === "Longevity", false, spec.variant * 4 + 1, ctx, used, false, true));
      label = ctx.goal === "Longevity" && mob > 0 ? "Zone 2 + Mobility & Balance" : (mob > 0 ? "Zone 2 + Mobility" : "Zone 2 Cardio");
      break;
    }
    case "intervals": {
      const short = len < 45, warm = short ? 6 : 10, cool = short ? 4 : 5, bal = ctx.goal === "Longevity" && len >= 45 ? 5 : 0;
      const hard = short ? 3 : 4, easy = short ? 2 : 3;
      const n = short ? Math.min(5, Math.max(3, Math.floor((len - warm - cool) / 5))) : Math.min(6, Math.max(4, Math.floor((len - warm - cool - bal) / 7)));
      const block = n * (hard + easy), nDrills = short ? 2 : 3, raise = warm - nDrills;
      const vm = modalityFor(ctx, "intervals");
      const trial = `VO2max Intervals: ${hard} min hard / ${easy} min easy (${vm.name})`;
      if ((ctx.flagsFor ? ctx.flagsFor(trial) : []).some(f => heldOf(ctx).includes(f))) {
        // Hard intervals would load an injury (chest, abdomen): steady Zone 2 at the same length instead.
        const zw = 5, zc = 5;
        items = [item({ kind: "warmup", name: "Warm-up: Easy Walk, building to brisk", minutes: zw, aerobic: zw }), zone2(len - zw - zc, ctx),
          item({ kind: "cardio", name: "Easy Cool-down", minutes: zc, aerobic: zc })];
        label = "Zone 2 Cardio";
        break;
      }
      items = [item({ kind: "warmup", name: `Warm-up: Easy Cardio (${CM.nameOf(vm.id, CM.available(ctx.gear), "pulse")})`, minutes: raise, aerobic: raise })];
      items = items.concat(warmDrillItems([4], nDrills - 1, ctx, new Set([BUILD_UPS])));
      items.push(item({ kind: "warmup", name: `Warm-up: ${BUILD_UPS}`, minutes: 1, warmDrill: true }));
      items.push(item({ kind: "intervals", name: `VO2max Intervals: ${hard} min hard / ${easy} min easy (${vm.name})`, why: vm.why, how: `Go hard but even: about 8 out of 10 effort for each ${hard} minutes, the last one as strong as the first. Keep the easy minutes truly easy.`, sets: n, reps: `${n}x${hard * 60}s`, minutes: block, aerobic: n * hard * 2 + n * easy }),
        item({ kind: "cardio", name: "Easy Cool-down", minutes: cool, aerobic: cool }));
      items = items.concat(drills(Math.min(bal, Math.max(0, len - warm - cool - block)), true, false, spec.variant * 2 + 3, ctx, used, false, true));
      label = ctx.goal === "Longevity" && items.some(it => it.kind === "balance") ? "VO2max Intervals + Balance" : "VO2max Intervals";
      break;
    }
    case "gentleIntervals": {
      if ((ctx.flagsFor ? ctx.flagsFor("Uphill Walk Intervals: 1 min brisk / 2 min easy") : []).some(f => heldOf(ctx).includes(f))) {
        // Even walking intervals are too much for a hurt chest or abdomen: the same time, all of it easy.
        items = [item({ kind: "warmup", name: "Warm-up: Easy Walk, building to brisk", minutes: 5, aerobic: 5 }), zone2(Math.max(10, len - 10), ctx), item({ kind: "cardio", name: "Easy Cool-down", minutes: 5, aerobic: 5 })];
        label = "Zone 2 Cardio";
        break;
      }
      const short = len < 40, warm = short ? 5 : 8, cool = short ? 3 : 5, bal = ctx.goal === "Longevity" && !short ? 5 : 0;
      const n = Math.min(10, Math.max(4, Math.floor((len - warm - cool - bal) / 3))), block = n * 3, raise = warm - 2;
      items = [item({ kind: "warmup", name: "Warm-up: Easy Walk, building to brisk", minutes: raise, aerobic: raise })];
      items = items.concat(warmDrillItems([4], 2, ctx, new Set([BUILD_UPS])));
      items.push(item({ kind: "intervals", name: "Uphill Walk Intervals: 1 min brisk / 2 min easy", sets: n, reps: `${n}x60s`, minutes: block, aerobic: n * 4 }),
        item({ kind: "cardio", name: "Easy Cool-down", minutes: cool, aerobic: cool }));
      items = items.concat(drills(Math.min(Math.max(bal, 2.5), Math.max(0, len - warm - cool - block)), true, false, spec.variant * 2 + 3, ctx, used, false, true));
      label = items.some(it => it.kind === "balance") ? "Gentle Intervals + Balance" : "Gentle Intervals";
      break;
    }
    case "mobility": {
      const raise = 3, walk = len >= 40 && ctx.goal !== "Increase Flexibility" ? 12 : 0;
      items = [gentleRaise(raise)];
      if (walk > 0) items.push(item({ kind: "walk", name: "Easy Walk", minutes: walk, aerobic: walk * 0.5 }));
      items = items.concat(drills(len - walk - raise, true, true, spec.variant * 5, ctx, used));
      label = "Mobility, Balance & Core";
      break;
    }
    default: {
      const raise = 3, walk = Math.round(len * 0.6) - raise;
      items = [gentleRaise(raise), item({ kind: "walk", name: "Easy Walk", minutes: walk, aerobic: walk * 0.5 })];
      items = items.concat(drills(len - walk - raise, false, false, spec.variant * 5 + 2, ctx, used));
      label = "Recovery: Easy Walk + Mobility";
    }
  }
  return { spec, label, items, budget };
}

// ---------- Training-day sequence ----------
export const WEEK_ORDER = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export function weekdays(config) {
  let days = WEEK_ORDER.filter(d => (config.weekdays || []).includes(d));
  if (days.length < config.daysPerWeek) { for (const d of WEEK_ORDER) if (!days.includes(d) && days.length < config.daysPerWeek) days.push(d); days = WEEK_ORDER.filter(d => days.includes(d)); }
  return days.slice(0, Math.max(1, config.daysPerWeek));
}
/** One block of slots (2 weeks weekly, or rolling cycles covering ~2 weeks). startIdx: Monday = 0. */
export function slots(config, startIdx = 0, cycleMultiple = 1) {
  if (config.scheduleMode === "rolling") {
    const on = Math.max(1, config.daysOn), off = Math.max(0, config.daysOff), cycle = on + off, k = Math.max(1, cycleMultiple);
    let c = Math.max(1, Math.ceil(14 / cycle)); c = Math.ceil(c / k) * k;
    while (c > k && c * on > 42) c -= k;
    const out = [];
    for (let ci = 0; ci < c; ci++) for (let d = 0; d < on; d++) out.push({ label: `Day ${d + 1} · Cycle ${ci + 1}`, day: ci * cycle + d, restBefore: d === 0 ? off : 0, cycle: ci });
    return { slots: out, blockDays: c * cycle };
  }
  const days = weekdays(config);
  const order = days.map(n => [n, (WEEK_ORDER.indexOf(n) - startIdx + 7) % 7]).sort((a, b) => a[1] - b[1]);
  const out = [];
  for (let w = 0; w < 2; w++) for (const [name, o] of order) out.push({ label: `${name} · Wk ${w + 1}`, day: w * 7 + o, restBefore: 0, cycle: w });
  return { slots: out.map((s, i) => ({ ...s, restBefore: Math.max(0, s.day - (i === 0 ? out[out.length - 1].day - 14 : out[i - 1].day) - 1) })), blockDays: 14 };
}
export function hardCapacity(sl) {
  if (!sl.length) return 0;
  if (sl.every(s => s.restBefore === 0)) return Math.max(1, Math.floor(sl.length / 2));
  const runs = [], start = Math.max(0, sl.findIndex(s => s.restBefore > 0));
  let len = 0;
  for (let k = 0; k < sl.length; k++) { const s = sl[(start + k) % sl.length]; if (s.restBefore > 0 && len > 0) { runs.push(len); len = 0; } len++; }
  runs.push(len);
  return runs.reduce((a, r) => a + Math.floor((r + 1) / 2), 0);
}
export const decay = rest => (rest === 0 ? 1 : rest === 1 ? 0.35 : 0.1);
export const overlap = (a, b) => (a[0] >= 2 && b[0] >= 2) || (a[1] >= 2 && b[1] >= 2);
export function assignVariants(specs) {
  const counts = {};
  return specs.map(s0 => {
    const s = { groups: [], label: null, template: null, ...s0 };
    const kind = s.kind === "mixed" && !s.groups.length ? "strength" : s.kind;
    const key = `${kind}|${s.template || (s.kind === "mixed" ? "fullBody" : s.groups.join(""))}|${s.label || ""}`;
    s.variant = counts[key] || 0; counts[key] = s.variant + 1;
    return s;
  });
}

// ---------- Goal templates ----------
export function strengthIntensity(goal) {
  return { "Build Muscle": "hypertrophy", "Get Stronger": "heavy", Longevity: "foundation", "Improve Endurance": "endurance", "Lose Weight": "circuit" }[goal] || "general";
}
const S = (kind, template = null, intensity = "general") => ({ kind, template, intensity });
export function candidates(ctx, sl, blockDays) {
  const n = sl.length, w = blockDays / 7, f = n / w, blk = pw => Math.round(pw * w), intensity = strengthIntensity(ctx.goal), out = [];
  const fill = (base, restKinds) => { const s = [...base]; let k = 0; while (s.length < n) { s.push(S(restKinds[k % restKinds.length])); k++; } return s.slice(0, n); };
  if (ctx.goal === "Build Muscle" || ctx.goal === "Get Stronger") {
    const cap = ctx.goal === "Build Muscle" ? (ctx.beginner ? 4 : 6) : (ctx.beginner ? 3 : 4);
    const opts = [Math.min(f, cap)]; if (Math.min(f, cap) - 1 >= 2) opts.push(Math.min(f, cap) - 1);
    for (const pw of opts) {
      const s = Math.max(1, Math.min(n, blk(pw))), i = intensity, templates = [];
      const R = k => Array.from({ length: s }, (_, j) => k(j));
      templates.push(R(() => S("strength", "fullBody", i)));
      const fullBodyOnly = ctx.goal === "Build Muscle" && pw < 3.5;
      if (s >= 2 && !fullBodyOnly) {
        if (ctx.goal === "Get Stronger") {
          const cyc = [S("strength", "upper", "heavy"), S("strength", "lower", "heavy"), S("strength", "upper", "hypertrophy"), S("strength", "lower", "hypertrophy")];
          templates.push(R(j => cyc[j % 4]));
          const lu = [S("strength", "lower", "heavy"), S("strength", "upper", "heavy"), S("strength", "fullBody", "heavy")];
          templates.push(R(j => lu[j % 3]));
        } else templates.push(R(j => S("strength", j % 2 === 0 ? "upper" : "lower", i)));
      }
      // Splits for a lifter past the first year. Which one a week uses is decided by how often each muscle is then trained and
      // how long it rests in between (program-generator.mjs splitCost), so every sensible shape is offered here.
      if (ctx.goal === "Build Muscle" && !ctx.beginner) {
        const ppl = ["push", "pull", "legs"], pul = ["push", "pull", "legs", "upper", "lower"], ulf = ["upper", "lower", "fullBody"];
        if (s === 3) templates.push(R(j => S("strength", ulf[j], i)));
        if (s >= 3) templates.push(R(j => S("strength", ppl[j % 3], i)));
        if (s >= 5) templates.push(R(j => S("strength", pul[j % 5], i)));
      }
      for (const t of templates) { out.push(fill(t, ["zone2", "recovery"])); if (n - s >= 2) out.push(fill(t, ["zone2", "mobility"])); }
    }
    return out;
  }
  if (ctx.goal === "Longevity" && f <= 2.5) return [Array.from({ length: n }, () => S("mixed", "fullBody", intensity))];
  let strengthOpts, intervalOpts, mixedOpts = [0, 1, 2], restKinds;
  switch (ctx.goal) {
    case "Longevity": strengthOpts = [2, 2.5, 3]; intervalOpts = f >= 3 ? (ctx.length < 45 ? [1, 0] : [1]) : [0]; restKinds = [["zone2", "mobility"], ["zone2", "zone2", "mobility"], ["zone2", "recovery"]]; break;
    case "Lose Weight": strengthOpts = f >= 3 ? [3] : [2]; intervalOpts = f >= 6 && !ctx.beginner ? [1, 2] : f >= 4 ? [1] : [0]; restKinds = [["zone2"], ["zone2", "recovery"]]; break;
    // A goal that is mostly cardio (goal-plan.mjs) may keep lifting to one session on a 4-day week.
    case "Improve Endurance": strengthOpts = f <= 2.5 ? [0] : f <= 3.5 ? [1] : ctx.cardioShare >= 0.5 ? [1, 2] : [2]; intervalOpts = f >= 5 && !ctx.beginner ? [1, 2] : [1]; mixedOpts = [0]; restKinds = f >= 5 ? [["zone2"], ["zone2", "zone2", "recovery"]] : [["zone2"]]; break;
    case "Increase Flexibility": strengthOpts = [2]; intervalOpts = [0]; restKinds = [["mobility"], ["mobility", "mobility", "zone2"]]; break;
    default: strengthOpts = [2, 3]; intervalOpts = f >= 4 ? [1] : [0]; restKinds = [["zone2", "mobility"], ["mobility", "zone2"]];
  }
  const cap = hardCapacity(sl), intervalKind = ctx.beginner ? "gentleIntervals" : "intervals";
  for (const so of strengthOpts) for (const io of intervalOpts) for (const mo of mixedOpts) {
    let s = blk(so), i = Math.max(io > 0 ? 1 : 0, blk(io)), m = blk(mo);
    if (f <= 2.5) { s = Math.min(s, n); m = 0; }
    if (ctx.goal === "Improve Endurance") i = Math.min(i, Math.max(0, n - 1));
    while (s + i + m > n && m > 0) m--;
    while (s + i + m > n && i > 0) i--;
    while (s + i + m > n && s > 1) s--;
    const hardI = intervalKind === "intervals" ? i : 0;
    let excess = s + hardI + m - cap;
    while (excess > 0 && m > 0) { m--; excess--; }
    for (const pair of excess > 0 && hardI > 0 && s >= 2 && ctx.length >= 45 ? [true, false] : [false]) {
      let s2 = s, i2 = i, ex = excess, upper = 0;
      if (pair) { upper = 1; ex--; }
      while (ex > 0 && s2 > 1) { s2--; ex--; }
      while (ex > 0 && i2 > 0) { i2--; ex--; }
      if (i2 === 0 || s2 < 2) upper = 0;
      const base = [...Array.from({ length: s2 }, (_, k) => S("strength", k < upper ? "upper" : "fullBody", intensity)), ...Array.from({ length: i2 }, () => S(intervalKind)), ...Array.from({ length: m }, () => S("mixed", "fullBody", intensity))];
      for (const rk of restKinds) out.push(fill(base, rk));
    }
  }
  if (f <= 2.5 && ctx.goal !== "Improve Endurance") out.push(Array.from({ length: n }, () => S("mixed", "fullBody", intensity)));
  return out;
}

// ---------- Volume ----------
/** Weekly set range per landmark group for this goal and lifter (targetRange). */
export function targetRange(group, config) {
  const lm = LANDMARKS.find(l => l.group === group);
  if (!lm) return [0, 0];
  const beginner = config.experience === "Beginner";
  let lo, hi;
  switch (config.goal) {
    case "Build Muscle": lo = beginner ? lm.mev : Math.floor((lm.mev + lm.mav[0]) / 2); hi = beginner ? lm.mav[0] + 2 : lm.mav[1]; break;
    case "Get Stronger": lo = Math.max(3, Math.floor(lm.mev * 0.75)); hi = beginner ? lm.mav[0] : lm.mav[0] + 2; break;
    default:
      lo = MAJOR_GROUPS.includes(group) || group === "Core" ? Math.max(2, Math.ceil(lm.mev * 0.5)) : 0;
      hi = beginner ? Math.max(lo + 2, Math.floor(lm.mav[0] * 0.8)) : lm.mav[0];
  }
  if (!(config.includeDeload ?? true) && (config.mesocycleWeeks ?? 6) >= 6) hi = Math.max(lo, Math.floor(hi * 0.9));
  hi = Math.min(hi, lm.mrv);
  return [lo, Math.max(lo, hi)];
}
export function isoPattern(group) {
  return { Chest: ["chestIso", "hPush"], Back: ["hPull", "vPull"], Shoulders: ["lateral", "vPush"], Biceps: ["biceps"], Triceps: ["triceps"],
    Quads: ["quadIso", "squat"], Hamstrings: ["hamIso", "hinge"], Glutes: ["glute"], Calves: ["calf"] }[group] || ["core"];
}
/** Weekly sets per group across sessions (sessions = one block of `weeks` weeks). */
export function volumeReport(sessions, config, weeks = 1) {
  return MUSCLE_GROUPS.map(g => {
    const total = sessions.reduce((a, s) => a + setsOf(s, g), 0);
    const lm = LANDMARKS.find(l => l.group === g);
    return { group: g, sets: total / weeks, target: targetRange(g, config), mrv: lm?.mrv ?? 99 };
  });
}
