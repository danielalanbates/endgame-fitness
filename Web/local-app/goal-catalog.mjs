// goal-catalog.mjs — the Goals tree: category → branch → … → goal, and every goal has four levels
// (Beginner, Intermediate, Advanced, Competitor). Pure data plus tiny builders; no DOM, no logic.
// goals.mjs resolves a goal + level into benchmarks and measures them from the player's own data.
//
// To add a goal: add one `goal(...)` under the right branch. To add a branch or category: add a
// `branch(...)`. Nothing else needs to change — the tree, the picker, the assessment and the program
// direction are all driven from this file. See Docs/GOALS_TREE.md.
//
// HONESTY: every number below is the app's own rough training target, NOT an official standard or a
// qualifying mark. Levels are guides, not certificates. The app can't track run/ride/swim distance or
// pace, so endurance goals are measured by logged cardio minutes only.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.

export const LEVELS = [
  { id: "beginner", name: "Beginner", icon: "🌱", blurb: "New to this, or coming back after a long break. Build the habit and the base." },
  { id: "intermediate", name: "Intermediate", icon: "🔨", blurb: "Training consistently for a year or more. Build capacity and skill." },
  { id: "advanced", name: "Advanced", icon: "🔥", blurb: "Several years of structured training. Chase specific numbers." },
  { id: "competitor", name: "Competitor", icon: "🏆", blurb: "Training to compete. The app's highest targets; a result is earned at real events." },
];
export const LEVEL_IDS = LEVELS.map(l => l.id);

// ---------- Race-time specs (goal times) ----------
// parts "ms": a two-part time is minutes:seconds (5K "25:00"); "hm": hours:minutes (marathon "3:30").
export const RACES = {
  "5k": { label: "5K", mi: 3.10686, km: 5, min: 12 * 60, max: 60 * 60, parts: "ms", example: "25:00" },
  "10k": { label: "10K", mi: 6.21371, km: 10, min: 25 * 60, max: 2 * 3600, parts: "ms", example: "52:00" },
  half: { label: "half marathon", mi: 13.1094, km: 21.0975, min: 55 * 60, max: 3.5 * 3600, parts: "hm", example: "1:55:00" },
  marathon: { label: "marathon", mi: 26.21875, km: 42.195, min: 2 * 3600, max: 6 * 3600, parts: "hm", example: "3:30:00" },
};

// ---------- Benchmark builders ----------
// Every builder takes four values, one per level (beginner → competitor), or for strength targets a
// [male, female] pair of four bodyweight multiples. `from` is the first level (0–3) that includes it.
const rel = (key, label, match, tbl, from = 0) => ({ key, label, kind: "lift", match, unit: "lb", rel: tbl, from });
const reps = (key, label, match, tbl, from = 0) => ({ key, label, kind: "reps", match, unit: "reps", sexBy: tbl, from });
const skill = (key, label, id, from) => ({ key, label, kind: "skill", skill: id, unit: "", by: [1, 1, 1, 1], from });
const mins = (key, label, kind, by, unit, from = 0) => ({ key, label, kind, by, unit, from });
const wk = (by, label = "Cardio per week") => mins("weekly", label, "minutes-week", by, "min");
const z2 = by => mins("zone2", "Zone 2 per week", "minutes-week", by, "min");
const lg = (by, label = "Longest session") => mins("longest", label, "minutes-session", by, "min");
const mc = (by, label = "Metcon sessions per week") => mins("metcon", label, "sessions-week", by, "/wk");
const ev = (by, label = "Strongman event sessions per week") => mins("events", label, "events-week", by, "/wk");
const dy = by => mins("days", "Training days per week", "days-week", by, "/wk");
const mb = by => mins("mobility", "Mobility sessions per week", "mobility-week", by, "/wk");
const pace = () => ({ key: "pace", label: "Required average pace", kind: "pace", needsTime: true, informational: true, unit: "/mi", by: [0, 0, 0, 0] });

// Strength tables: [male multiples, female multiples] of bodyweight at beginner/intermediate/advanced/competitor.
const SQ = [[.75, 1.25, 1.75, 2.25], [.5, .9, 1.35, 1.75]];
const DL = [[1, 1.5, 2, 2.6], [.75, 1.15, 1.6, 2.1]];
const BP = [[.6, 1, 1.4, 1.8], [.35, .65, .95, 1.25]];
const OHP = [[.4, .65, .9, 1.15], [.25, .4, .6, .8]];
const ROW = [[.5, .8, 1.1, 1.4], [.35, .55, .8, 1]];
const HIP = [[1, 1.5, 2, 2.75], [.8, 1.3, 1.9, 2.6]];
const SQ_L = [[.75, 1, 1.25, 1.5], [.5, .75, 1, 1.25]]; // endurance athletes: enough strength to stay healthy
const DL_L = [[1, 1.25, 1.5, 1.75], [.75, 1, 1.25, 1.5]];
const SQ_M = [[.9, 1.35, 1.8, 2.2], [.65, 1, 1.4, 1.75]]; // athletic: sport and power athletes
const DL_M = [[1.1, 1.6, 2.1, 2.5], [.8, 1.2, 1.65, 2]];
const BP_M = [[.6, .95, 1.3, 1.6], [.35, .6, .85, 1.1]];
const PULL = [[3, 8, 15, 20], [1, 4, 9, 13]];
const PUSH = [[10, 25, 40, 60], [4, 15, 30, 45]];
const squat = (t = SQ, from = 0) => rel("squat", "Back squat 1RM", ["Back Squats"], t, from);
const dead = (t = DL, from = 0) => rel("deadlift", "Deadlift 1RM", ["Deadlifts"], t, from);
const bench = (t = BP, from = 0) => rel("bench", "Bench press 1RM", ["Barbell Bench Press"], t, from);
const press = (t = OHP, from = 0) => rel("press", "Overhead press 1RM", ["Overhead Press"], t, from);
const row = (t = ROW, from = 0) => rel("row", "Barbell row 1RM", ["Barbell Rows"], t, from);
const hip = (t = HIP, from = 0) => rel("hip", "Hip thrust 1RM", ["Barbell Hip Thrusts", "Hip Thrusts"], t, from);
const pull = (t = PULL, from = 0) => reps("pullups", "Strict pull-ups, unbroken", ["Pull-ups"], t, from);
const push = (t = PUSH, from = 0) => reps("pushups", "Push-ups, unbroken", ["Push-ups"], t, from);
const cj = (t, from = 1) => rel("cleanjerk", "Clean & jerk 1RM", ["Clean and Jerk"], t, from);
const snatch = (t, from = 1) => rel("snatch", "Snatch 1RM", ["Power Snatch", "Snatch"], t, from);
// Strength that keeps an endurance or sport athlete robust: squat from intermediate, deadlift from advanced.
const robust = (sq = SQ_L, dl = DL_L) => [squat(sq, 1), dead(dl, 2)];
const athletic = () => [squat(SQ_M, 1), dead(DL_M, 1), bench(BP_M, 2)];

// ---------- Tree builders ----------
const P = { M: "muscle", S: "strength", L: "longevity", B: "mobility", F: "fatloss", C: "conditioning", P: "sport" };
const pr = s => [...s].map(c => P[c]);
/** A goal (leaf): priorities as letters (M S L B F C P) in order, benchmarks for the four levels. A goal may also carry its own
 *  `mix`: the share of the training each priority gets (percent, in the same order as the letters). Without one, the order
 *  alone sets the shares. */
const goal = (id, name, icon, blurb, priorities, benchmarks, extra = {}) => ({ id, name, icon, blurb, priorities: pr(priorities), benchmarks, ...extra });
/** A branch: a group of goals or deeper branches. */
const branch = (id, name, icon, blurb, children) => ({ id, name, icon, blurb, children });

const ENDURANCE = (id, name, icon, blurb, weekly, longest, opts = {}) => goal(id, name, icon, blurb, opts.priorities || "CLS",
  [wk(weekly, opts.weeklyLabel), lg(longest, opts.longestLabel), ...(opts.noStrength ? [] : robust()), dy(opts.days || [3, 4, 5, 6]), ...(opts.extra || [])], opts.time ? { time: opts.time } : {});

// ---------- The tree ----------
export const GOAL_TREE = [
  branch("running", "Running", "🏃", "Road, track, trail and obstacle racing: every way people train to run.", [
    branch("distance", "Distance running", "🛣️", "5K up to ultramarathons. Optional goal time works out your pace.", [
      ENDURANCE("run-5k", "5K", "🏁", "Run a faster or first 5K: build the aerobic base, then the speed on top.", [60, 100, 150, 200], [25, 40, 55, 70], { time: "5k", extra: [pace()] }),
      ENDURANCE("run-10k", "10K", "🏁", "Race a 10K: more weekly volume and a long run, with strength to stay healthy.", [70, 120, 180, 240], [35, 55, 75, 95], { time: "10k", extra: [pace()] }),
      ENDURANCE("run-half", "Half marathon", "🏅", "Train for 13.1 miles: steady weekly volume and a growing long run.", [90, 150, 210, 270], [45, 75, 100, 125], { time: "half", extra: [pace()] }),
      ENDURANCE("marathon", "Marathon", "🏃", "Train for 26.2 miles. Add a goal time and the pace, weekly volume and long run are worked out from it.", [150, 240, 300, 360], [75, 150, 180, 210], { time: "marathon", extra: [pace()], weeklyLabel: "Running per week", longestLabel: "Longest run" }),
      ENDURANCE("ultra", "Ultramarathon (50K and up)", "⛰️", "Very long races: big weekly time on feet, back-to-back long days and durable legs.", [150, 270, 360, 450], [90, 180, 240, 300]),
    ]),
    branch("short-track", "Short track running", "⚡", "Sprints, 400m, middle distance and hurdles: speed, power and lactate tolerance.", [
      goal("sprints", "Sprints (100m–200m)", "💨", "Maximum speed and power: heavy lifting, plyometrics and short, fast, fully rested work.", "PSB", [squat(SQ_M, 0), dead(DL_M, 1), hip([[1, 1.75, 2.5, 3.25], [.8, 1.5, 2.2, 3]], 1), wk([30, 50, 70, 90], "Conditioning per week"), dy([3, 4, 5, 6])]),
      goal("run-400", "400m", "🔥", "The hardest sprint: speed plus a big tolerance for fatigue.", "PCS", [squat(SQ_M, 0), dead(DL_M, 1), wk([45, 80, 110, 140]), lg([20, 30, 40, 50]), dy([3, 4, 5, 6])]),
      goal("middle", "Middle distance (800m–1500m)", "🚀", "Speed and aerobic power together: intervals on top of a solid aerobic base.", "CPS", [wk([60, 110, 160, 210]), lg([30, 50, 65, 80]), ...robust(SQ_M, DL_M), dy([3, 4, 5, 6])]),
      goal("hurdles", "Hurdles", "🚧", "Sprint speed plus rhythm, hip mobility and trail-leg flexibility.", "PBS", [squat(SQ_M, 0), dead(DL_M, 1), mb([1, 2, 3, 4]), wk([30, 50, 70, 90], "Conditioning per week"), dy([3, 4, 5, 6])]),
      goal("steeple", "Steeplechase & 3000m–5000m", "🏞️", "Aerobic engine with the strength and springiness to clear barriers.", "CPS", [wk([70, 120, 170, 220]), lg([35, 55, 70, 85]), ...robust(SQ_M, DL_M), dy([3, 4, 5, 6])]),
    ]),
    branch("off-road", "Trail & obstacle racing", "🌲", "Hills, mud and obstacles: strong legs, grip and a big engine.", [
      ENDURANCE("trail", "Trail running", "🌲", "Hills and rough ground: time on feet, strong legs and ankles.", [90, 150, 210, 280], [60, 120, 180, 240]),
      ENDURANCE("xc", "Cross country", "🍂", "Race cross country: a strong aerobic engine with hill and speed work.", [80, 130, 180, 230], [40, 65, 85, 105]),
      goal("ocr", "Obstacle course racing", "🧗", "Spartan, Tough Mudder and the like: run far, climb, carry and hold on.", "CSP", [wk([60, 120, 180, 240], "Running per week"), lg([45, 90, 120, 150]), pull([[2, 6, 12, 18], [1, 3, 8, 12]]), squat(SQ_L, 1), dead(DL_M, 1), mc([0, 1, 2, 2]), dy([3, 4, 5, 6])]),
    ]),
  ]),

  branch("strength", "Strength", "🏋️", "Get as strong as you can, by the lift, the sport or your own body.", [
    goal("general-strength", "General strength (barbell basics)", "🏋️", "Squat, deadlift, press and row: get steadily stronger on the big lifts.", "SML", [squat(), dead(), bench(), press(), row(), dy([3, 3, 4, 4])]),
    goal("powerlifting", "Powerlifting", "🔱", "Squat, bench and deadlift for the biggest total.", "SMP", [
      squat([[1, 1.5, 2, 2.5], [.75, 1.1, 1.5, 1.9]]), bench([[.75, 1.1, 1.5, 1.9], [.45, .7, 1, 1.3]]), dead([[1.25, 1.75, 2.25, 2.75], [1, 1.4, 1.8, 2.25]]), dy([3, 4, 4, 5])]),
    goal("oly", "Olympic weightlifting", "🥇", "Snatch and clean & jerk: speed, technique, mobility and strength.", "SPB", [
      squat([[1, 1.5, 2, 2.5], [.75, 1.15, 1.6, 2]]), snatch([[.5, .8, 1.1, 1.4], [.35, .6, .85, 1.1]], 1), cj([[.65, 1, 1.4, 1.75], [.5, .8, 1.1, 1.4]], 1), mb([1, 2, 2, 3]), dy([3, 4, 5, 6])]),
    // Strongman (7.63.0): its own branch. Event sessions are real strongman events (strongman.mjs: the implement, or the closest
    // substitute the player's gear allows), no longer generic metcons. "strongman" keeps its id so saved goals and levels carry over.
    branch("strongman-sport", "Strongman", "🪨", "Odd objects and moving events: yoke, farmer's walk, log, stones and sled.", [
      goal("strongman", "Strongman (all-round)", "🪨", "Heavy odd objects: deadlifts, overhead pressing, carries and every event.", "SPC", [
        squat([[1, 1.5, 2, 2.5], [.75, 1.1, 1.5, 1.9]]), dead([[1.25, 1.75, 2.25, 2.9], [1, 1.4, 1.85, 2.4]]), press([[.5, .8, 1.1, 1.4], [.3, .5, .75, 1]]), ev([1, 1, 2, 3]), dy([3, 4, 4, 5])],
        { events: ["yoke", "log", "farmers", "stones", "sled"] }),
      goal("strongman-static", "Static strength (log, axle, deadlift)", "🪵", "Press it overhead and pull it from the floor: log, axle and the deadlift.", "SMP", [
        dead([[1.25, 1.75, 2.3, 3], [1, 1.4, 1.9, 2.5]]), press([[.55, .85, 1.15, 1.45], [.3, .55, .8, 1.05]]), bench(BP, 1), ev([1, 1, 2, 2], "Event sessions per week (log, stones)"), dy([3, 4, 4, 5])],
        { events: ["log", "stones"] }),
      goal("strongman-moving", "Moving events (yoke, carries, sled)", "⛩️", "Pick it up and move: yoke, farmer's walk and sled, with the legs and lungs to match.", "SCP", [
        squat([[1, 1.5, 2, 2.4], [.75, 1.1, 1.5, 1.85]]), dead([[1.25, 1.75, 2.2, 2.7], [1, 1.4, 1.8, 2.2]]), ev([1, 2, 2, 3], "Event sessions per week (yoke, carries, sled)"), wk([30, 45, 60, 80]), dy([3, 4, 5, 5])],
        { events: ["yoke", "farmers", "sled"] }),
      goal("strongman-stones", "Stones & loading", "🪨", "Lap, load and shoulder: atlas stones, kegs and sandbags.", "SPM", [
        dead([[1.25, 1.75, 2.25, 2.8], [1, 1.4, 1.8, 2.3]]), squat([[1, 1.4, 1.9, 2.3], [.75, 1.05, 1.45, 1.8]]), row(ROW, 1), ev([1, 1, 2, 2], "Event sessions per week (stones, carries)"), dy([3, 4, 4, 5])],
        { events: ["stones", "farmers", "yoke"] }),
    ]),
    goal("calisthenics", "Bodyweight strength (calisthenics)", "🤸", "Master your own bodyweight: pull-ups, dips, levers and handstands.", "SBM", [
      pull(), push(), skill("pistol", "Pistol squat", "pistol", 1), skill("dip", "Dips", "dip", 0), skill("lsit", "L-sit", "lsit", 1), skill("handstand", "Freestanding handstand", "handstand", 2),
      skill("hspu", "Handstand push-ups", "hspu", 2), skill("muscleup", "Muscle-ups", "muscleUp", 2), skill("frontlever", "Front lever", "frontLever", 3), skill("planche", "Planche", "planche", 3), dy([3, 4, 4, 5])]),
    goal("grip-arms", "Arms & grip", "💪", "Strong forearms, hands and arms for lifting, climbing and daily life.", "SM", [pull(), dead(DL, 1), dy([2, 3, 3, 4])]),
  ]),

  branch("physique", "Muscle & physique", "💪", "Build size and shape, from first gains to the stage.", [
    goal("build-muscle", "Build muscle (general)", "💪", "Add lean size across the whole body with steady progressive overload.", "MSL", [squat(SQ, 0), bench(BP, 0), row(ROW, 0), press(OHP, 1), dy([3, 4, 5, 5])], { mix: { muscle: 70, strength: 20, longevity: 10 } }),
    goal("bodybuilding", "Bodybuilding (stage)", "🏆", "Maximum muscle and symmetry, then a lean stage look. Competing is earned on stage.", "MSF", [squat(SQ, 1), bench(BP, 1), row(ROW, 1), press(OHP, 1), pull(PULL, 1), z2([60, 90, 120, 150]), dy([4, 5, 6, 6])], { mix: { muscle: 85, strength: 10, fatloss: 5 } }),
    goal("glutes", "Glutes & lower body", "🍑", "Glute, quad and hamstring size and strength.", "MS", [hip(), squat(), dead(DL, 1), dy([3, 3, 4, 4])], { mix: { muscle: 75, strength: 25 } }),
    goal("upper-body", "Upper-body size", "🦍", "Chest, back, shoulders and arms: bigger and stronger on top.", "MS", [bench(), press(), row(), pull(), dy([3, 4, 4, 5])], { mix: { muscle: 75, strength: 25 } }),
    goal("athletic-look", "Lean & athletic look", "🪞", "Muscle with low body fat: a strong, defined, athletic build.", "MFC", [squat(), bench(), pull(), z2([60, 90, 120, 150]), dy([3, 4, 5, 5])], { mix: { muscle: 60, fatloss: 25, conditioning: 15 } }),
  ]),

  branch("bodycomp", "Fat loss & body composition", "🔥", "Change your body, keep your muscle. No weight targets here: we measure the training.", [
    goal("fat-loss", "Fat loss", "🔥", "Lose fat while keeping strength: consistent training, strength work and steady cardio.", "FCS", [dy([3, 4, 5, 5]), z2([90, 150, 200, 240]), squat(SQ_L, 1), mc([0, 1, 1, 2])]),
    goal("recomp", "Recomposition (lose fat, build muscle)", "⚖️", "Lift hard and keep cardio moderate: slowly trade fat for muscle.", "MFS", [squat(), bench(), pull(), z2([60, 90, 120, 150]), dy([3, 4, 5, 5])]),
    goal("gain", "Gain weight & size", "🍚", "Eat and lift to add muscle size: heavy compound work and enough rest.", "MS", [squat(), dead(), bench(), row(), dy([3, 4, 4, 5])]),
    goal("restart", "Get back into shape", "🔄", "Back after a long layoff: rebuild the habit gently, then add load.", "LFC", [dy([2, 3, 4, 4]), z2([45, 90, 140, 180]), lg([20, 35, 50, 60])]),
  ]),

  branch("functional", "CrossFit & functional fitness", "🏆", "Mixed-modal training: strength, gymnastics and engine all at once.", [
    goal("crossfit", "CrossFit", "🏆", "Be broadly strong, skilled and conditioned. Advanced targets sit at Regionals level, Competitor at CrossFit Games level; spots are earned at the real qualifiers.", "PSC", [
      squat([[.9, 1.3, 1.7, 2], [.65, 1, 1.35, 1.6]]), dead([[1.2, 1.7, 2.1, 2.5], [.9, 1.35, 1.7, 2]]), cj([[.6, .95, 1.25, 1.5], [.45, .75, 1, 1.15]], 1), snatch([[.45, .7, .95, 1.15], [.35, .55, .75, .9]], 1),
      pull([[6, 10, 15, 20], [3, 6, 12, 15]]), skill("muscleup", "Muscle-ups", "muscleUp", 2), skill("hspu", "Handstand push-ups", "hspu", 2), skill("pistol", "Pistol squat", "pistol", 1),
      z2([60, 120, 150, 180]), lg([30, 60, 75, 90]), mc([1, 2, 2, 2])], { trainDays: [3, 4, 5, 6], levelNotes: { advanced: "Regionals / Semifinal level numbers.", competitor: "CrossFit Games level numbers." } }),
    branch("fitness-racing", "Fitness racing", "🏅", "Run, then work, then run again: HYROX and similar.", [
      goal("hyrox", "HYROX", "🏅", "Run fast between stations and stay strong through all eight. Competitor targets sit at Nationals level.", "CSP", [
        squat([[.9, 1.35, 1.6, 1.75], [.65, 1.05, 1.3, 1.4]], 0), dead([[1.2, 1.75, 2.1, 2.25], [.9, 1.4, 1.7, 1.8]], 0), z2([90, 130, 160, 180]), lg([45, 75, 100, 120]), mc([1, 2, 2, 2]), dy([3, 4, 5, 6])], { levelNotes: { competitor: "HYROX Nationals level numbers." } }),
      goal("deka", "DEKA & other fitness races", "⏱️", "Short, repeated fitness stations: engine, strength endurance and quick transitions.", "CSP", [z2([60, 100, 140, 170]), lg([30, 50, 70, 90]), mc([1, 2, 2, 3]), squat(SQ_L, 1), dy([3, 4, 5, 5])]),
    ]),
    goal("functional-fitness", "General functional fitness", "🧰", "Capable at everything: lift, carry, climb, run and recover.", "SCL", [squat(), dead(), pull(), z2([60, 100, 140, 180]), mc([0, 1, 2, 2]), dy([3, 4, 5, 5])]),
  ]),

  branch("endurance", "Cycling, swimming, rowing & triathlon", "🚴", "Endurance sports off your feet and combined.", [
    branch("cycling", "Cycling", "🚴", "Road, gravel, mountain and track.", [
      ENDURANCE("road-bike", "Road cycling", "🚴", "Ride faster and farther: big aerobic volume, long rides and strong legs.", [120, 240, 360, 480], [60, 120, 180, 240]),
      ENDURANCE("century", "Century & gran fondo", "🛣️", "Finish a 100-mile (or 100 km) ride: build the long ride and the fuel plan.", [120, 210, 300, 390], [75, 150, 210, 270]),
      ENDURANCE("mtb", "Mountain biking", "🚵", "Hills, technical riding and repeated hard efforts.", [90, 180, 270, 360], [60, 105, 150, 195]),
      goal("track-bike", "Track cycling", "🏟️", "Power and speed on the boards: heavy squats, sprints and short efforts.", "PSC", [squat(SQ_M, 0), dead(DL_M, 1), wk([60, 120, 180, 240]), dy([3, 4, 5, 6])]),
    ]),
    branch("swimming", "Swimming", "🏊", "Pool and open water: technique, volume and confidence.", [
      ENDURANCE("swim-pool", "Pool swimming", "🏊", "Swim faster and longer: regular sessions, technique and aerobic volume.", [45, 90, 150, 210], [30, 45, 60, 75]),
      ENDURANCE("swim-open", "Open-water swimming", "🌊", "Swim in lakes and the sea: distance, sighting and cold-water confidence.", [45, 90, 135, 180], [30, 60, 90, 120]),
    ]),
    branch("rowing", "Rowing", "🚣", "Erg and on the water.", [
      goal("row-2k", "Rowing 2K (erg)", "🚣", "The 2,000 m test: power, a big engine and strong legs.", "CSP", [wk([60, 120, 180, 240], "Rowing & cardio per week"), lg([25, 45, 65, 85]), squat(SQ_M, 0), dead(DL_M, 1), dy([3, 4, 5, 6])]),
      ENDURANCE("row-long", "Rowing endurance (6K and up)", "🛶", "Long erg pieces and on-water volume.", [90, 150, 210, 270], [45, 70, 95, 120]),
    ]),
    branch("triathlon", "Triathlon", "🏊", "Swim, bike, run: build all three and the transitions.", [
      ENDURANCE("tri-sprint", "Sprint triathlon", "🏁", "Short-course racing: balanced swim, bike and run.", [90, 150, 210, 270], [45, 75, 100, 125]),
      ENDURANCE("tri-olympic", "Olympic-distance triathlon", "🏅", "A 1.5K swim, 40K bike and 10K run.", [120, 200, 280, 360], [60, 100, 140, 180]),
      ENDURANCE("tri-70-3", "Half Ironman (70.3)", "🥈", "Half-distance racing: big volume and a steady long day.", [150, 270, 390, 510], [90, 150, 210, 270]),
      ENDURANCE("ironman", "Ironman", "🥇", "A full iron-distance race: massive aerobic volume and patience.", [180, 330, 480, 630], [120, 210, 300, 360]),
    ]),
  ]),

  branch("combat", "Combat sports", "🥊", "Fight fitness: power, engine and the resilience to take and give.", [
    goal("boxing", "Boxing", "🥊", "Punching power, footwork and rounds of hard conditioning.", "CPS", [wk([60, 110, 160, 210], "Roadwork & conditioning per week"), mc([1, 2, 3, 3]), ...athletic(), dy([3, 4, 5, 6])]),
    goal("muay-thai", "Muay Thai & kickboxing", "🦵", "Strikes with all limbs: engine, hip mobility and a strong base.", "CPB", [wk([60, 110, 160, 210], "Roadwork & conditioning per week"), mc([1, 2, 3, 3]), ...athletic(), mb([1, 2, 2, 3]), dy([3, 4, 5, 6])]),
    goal("mma", "Mixed martial arts", "🥋", "Striking, grappling and the engine to do both for rounds.", "CPS", [wk([60, 110, 160, 210], "Roadwork & conditioning per week"), mc([1, 2, 3, 3]), ...athletic(), pull(PULL, 1), dy([4, 5, 5, 6])]),
    goal("bjj", "Brazilian jiu-jitsu", "🥋", "Grappling: grip, hips, a strong frame and the conditioning to keep rolling.", "PSB", [pull(PULL, 0), squat(SQ_M, 1), dead(DL_M, 1), mb([1, 2, 3, 3]), wk([45, 80, 120, 160], "Conditioning per week"), dy([3, 4, 5, 5])]),
    goal("wrestling", "Wrestling", "🤼", "Explosive strength, grip and neck, plus match-length conditioning.", "PSC", [squat(SQ_M, 0), dead(DL_M, 1), pull(PULL, 1), wk([60, 100, 150, 190], "Conditioning per week"), mc([1, 2, 2, 3]), dy([4, 5, 5, 6])]),
    goal("judo", "Judo", "🥋", "Throws and grips: explosive hips, grip strength and balance.", "PSB", [squat(SQ_M, 0), dead(DL_M, 1), pull(PULL, 1), mb([1, 2, 2, 3]), wk([45, 80, 120, 160], "Conditioning per week"), dy([3, 4, 5, 5])]),
  ]),

  branch("sports", "Team, racquet & field sports", "⚽", "Get fitter for the game you play: speed, power, repeat efforts and durable joints.", [
    goal("basketball", "Basketball", "🏀", "Jump, sprint and change direction, over and over.", "PSC", [...athletic(), wk([45, 80, 120, 150], "Conditioning per week"), mc([1, 1, 2, 2]), dy([3, 4, 5, 5])]),
    goal("soccer", "Soccer", "⚽", "Repeated sprints on a big aerobic base.", "CPS", [wk([60, 100, 150, 190], "Running per week"), lg([30, 45, 60, 75]), ...athletic(), dy([3, 4, 5, 5])]),
    goal("football", "American football", "🏈", "Size, speed and power for collisions and short bursts.", "SPM", [squat(SQ_M, 0), dead(DL_M, 0), bench(BP_M, 0), mc([1, 1, 2, 2]), dy([3, 4, 5, 5])]),
    goal("rugby", "Rugby", "🏉", "Strength, contact durability and a big repeat-effort engine.", "SCP", [squat(SQ_M, 0), dead(DL_M, 0), bench(BP_M, 1), wk([45, 80, 120, 150], "Conditioning per week"), mc([1, 1, 2, 2]), dy([3, 4, 5, 5])]),
    goal("volleyball", "Volleyball", "🏐", "Vertical jump, shoulder health and quick lateral movement.", "PSB", [squat(SQ_M, 1), dead(DL_M, 1), mb([1, 2, 2, 3]), wk([30, 60, 90, 120], "Conditioning per week"), dy([3, 4, 4, 5])]),
    goal("hockey", "Ice hockey & lacrosse", "🏒", "Explosive legs, hips and repeat sprints.", "PSC", [squat(SQ_M, 0), dead(DL_M, 1), wk([45, 80, 120, 150], "Conditioning per week"), mc([1, 1, 2, 2]), dy([3, 4, 5, 5])]),
    goal("baseball", "Baseball & softball", "⚾", "Rotational power, shoulder health and sprint speed.", "PSB", [squat(SQ_M, 1), dead(DL_M, 1), mb([1, 2, 2, 3]), wk([30, 50, 80, 100], "Conditioning per week"), dy([3, 4, 4, 5])]),
    goal("tennis", "Tennis & racquet sports", "🎾", "Footwork, rotational power and repeated points.", "PCB", [wk([45, 80, 120, 150], "Conditioning per week"), squat(SQ_L, 1), mb([1, 2, 2, 3]), dy([3, 4, 4, 5])]),
    goal("golf", "Golf", "⛳", "Rotation, hip and thoracic mobility, and legs that stay strong over 18 holes.", "BLS", [mb([1, 2, 3, 3]), squat(SQ_L, 1), z2([60, 90, 120, 150]), dy([2, 3, 4, 4])]),
  ]),

  branch("outdoors", "Outdoor & adventure", "⛰️", "Mountains, snow, water and rock.", [
    goal("hiking", "Day hiking", "🥾", "Climb and descend all day: strong legs and a steady aerobic base.", "CLS", [wk([60, 100, 150, 200], "Hiking & cardio per week"), lg([60, 120, 180, 240]), squat(SQ_L, 1), dy([2, 3, 4, 4])]),
    goal("backpacking", "Backpacking & rucking", "🎒", "Carry load over distance: legs, back, feet and a big aerobic base.", "CSL", [wk([60, 110, 160, 210], "Ruck & cardio per week"), lg([60, 120, 180, 240]), squat(SQ_L, 1), dead(DL_L, 1), dy([2, 3, 4, 5])]),
    goal("mountaineering", "Mountaineering", "🏔️", "High altitude and long days: aerobic capacity, carrying strength and grit.", "CSL", [wk([90, 150, 220, 300], "Aerobic per week"), lg([90, 150, 240, 300]), squat(SQ_L, 1), dead(DL_L, 1), dy([3, 4, 5, 5])]),
    goal("bouldering", "Bouldering", "🧗", "Power, finger strength and body tension on short hard problems.", "SPB", [pull(PULL, 0), push(PUSH, 0), skill("lsit", "L-sit", "lsit", 1), skill("frontlever", "Front lever", "frontLever", 3), mb([1, 2, 2, 3]), dy([3, 4, 4, 5])]),
    goal("sport-climbing", "Sport & trad climbing", "🧗‍♀️", "Endurance on the wall: pull strength, core and the stamina for long routes.", "SPC", [pull(PULL, 0), wk([45, 80, 120, 160], "Climbing & cardio per week"), skill("lsit", "L-sit", "lsit", 1), mb([1, 2, 2, 3]), dy([3, 4, 4, 5])]),
    goal("snow", "Skiing & snowboarding", "⛷️", "Strong, fatigue-resistant legs and the balance to absorb the mountain.", "SCP", [squat(SQ_M, 0), wk([45, 80, 120, 150], "Conditioning per week"), mb([1, 1, 2, 2]), dy([3, 3, 4, 4])]),
    goal("surf", "Surfing & paddling", "🏄", "Shoulder endurance, pop-up power and a durable lower back.", "CBS", [wk([45, 80, 120, 160], "Paddle & cardio per week"), push(PUSH, 0), pull(PULL, 1), mb([1, 2, 2, 3]), dy([3, 3, 4, 4])]),
  ]),

  branch("mobility", "Mobility & movement", "🤸", "Move better, bend further, stay supple.", [
    goal("general-mobility", "General mobility", "🤸", "Free up hips, shoulders, spine and ankles; keep it up weekly.", "BLS", [mb([2, 3, 4, 5]), dy([2, 3, 4, 4])]),
    goal("flexibility", "Flexibility & splits", "🧘", "Deeper ranges of motion: hamstrings, hips, shoulders and the splits.", "BL", [mb([3, 4, 5, 6]), dy([3, 4, 5, 5])]),
    goal("yoga", "Yoga", "🧘‍♀️", "Strength, balance and breath in a regular practice.", "BLS", [mb([2, 3, 4, 5]), push(PUSH, 1), dy([2, 3, 4, 5])]),
    goal("gymnastics", "Gymnastics & handstands", "🤸‍♂️", "Body control, handstands, holds and the mobility they demand.", "SBP", [skill("handstand", "Freestanding handstand", "handstand", 1), skill("lsit", "L-sit", "lsit", 0), skill("hspu", "Handstand push-ups", "hspu", 2), skill("planche", "Planche", "planche", 3), mb([2, 3, 4, 5]), dy([3, 4, 5, 6])]),
    goal("back-health", "Posture & back health", "🪑", "Undo desk life: strong back and glutes, open hips and chest.", "BLS", [mb([2, 3, 4, 4]), row(ROW, 0), hip(HIP, 1), dy([2, 3, 3, 4])]),
  ]),

  branch("health", "Health & longevity", "❤️", "Train for the decades ahead.", [
    goal("healthy-aging", "Healthy aging", "🌱", "Strength, aerobic fitness and balance to stay independent and active for life.", "LSB", [dy([2, 3, 4, 4]), z2([60, 100, 140, 180]), squat(SQ_L, 1), dead(DL_L, 1), mb([1, 2, 2, 3])]),
    goal("older-adults", "Strength after 60", "🧓", "Keep muscle and bone: steady strength work, walking and balance.", "LSB", [dy([2, 3, 3, 4]), wk([60, 90, 120, 150], "Walking & cardio per week"), squat(SQ_L, 1), mb([1, 2, 3, 3])]),
    goal("heart-health", "Heart health & VO₂ max", "❤️‍🔥", "Lots of easy aerobic work plus some hard intervals to lift your aerobic ceiling.", "CLS", [z2([90, 150, 210, 270]), lg([30, 45, 60, 75]), mc([0, 1, 1, 2], "Hard interval sessions per week"), dy([3, 4, 5, 5])]),
    goal("general-fitness", "General fitness", "⭐", "Be strong, fit and mobile without chasing one thing.", "LSC", [dy([2, 3, 4, 5]), z2([45, 90, 130, 170]), squat(SQ_L, 1), pull(PULL, 2)]),
    goal("energy", "Energy, sleep & stress", "🌙", "Regular, moderate training that helps you feel and sleep better.", "LBF", [dy([2, 3, 4, 4]), z2([45, 80, 110, 140]), mb([1, 2, 3, 3])]),
  ]),

  branch("tactical", "Military, police & fire", "🎖️", "Pass the test and handle the job: run, carry, climb, drag.", [
    goal("military", "Military fitness test", "🎖️", "Push-ups, pull-ups, a timed run and general strength for service fitness tests.", "CSP", [push(), pull(), wk([45, 80, 120, 160], "Running per week"), lg([25, 40, 55, 70]), squat(SQ_L, 1), dy([3, 4, 5, 6])]),
    goal("firefighter", "Firefighter", "🚒", "Carry, drag, climb and keep going in heavy gear.", "SCP", [squat(SQ_M, 0), dead(DL_M, 0), pull(PULL, 1), wk([45, 80, 120, 150], "Cardio per week"), mc([1, 1, 2, 2]), dy([3, 4, 5, 5])]),
    goal("police", "Police academy", "🚓", "Sprint, climb, drag and pass the academy fitness standards.", "CSP", [push(), pull(), wk([45, 80, 110, 140], "Running per week"), squat(SQ_L, 1), dead(DL_L, 1), dy([3, 4, 5, 5])]),
    goal("selection", "Special-forces selection", "🪖", "Long rucks, hard days and the resilience to keep going: the toughest preparation.", "CSL", [push([[25, 45, 65, 80], [10, 25, 40, 55]]), pull([[6, 12, 18, 24], [2, 6, 12, 16]]), wk([90, 150, 220, 300], "Ruck & running per week"), lg([60, 120, 180, 240]), squat(SQ_L, 1), dead(DL_L, 1), dy([4, 5, 6, 6])]),
  ]),
];

// Goals that existed before the tree (7.10.0). Stored goals with these ids are read as a tree goal + level.
export const LEGACY_GOALS = {
  "crossfit-games": { id: "crossfit", level: "competitor" },
  "crossfit-regionals": { id: "crossfit", level: "advanced" },
  "hyrox-nationals": { id: "hyrox", level: "competitor" },
  marathon: { id: "marathon", level: "intermediate" },
  "marathon-time": { id: "marathon", level: "advanced" },
};
