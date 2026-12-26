// speed-guide.mjs — how fast to move on every exercise, in one plain line (Daniel, 2026-12-24: "every lift needs a power
// or speed easy to understand guide statement"). The speed is set by what the movement is for (power work is explosive,
// isolation work is slow, holds are held) and, for the big lifts, by the player's top goal.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. Questions: help@batesai.org · batesai.org
import { pausePosition } from "./tempo.mjs";

/** The four speeds, plus holds. Each label reads on its own; the line under it says what to do. */
export const SPEEDS = ["Slow", "Medium", "Fast", "Explosive", "Hold"];

const clean = s => String(s || "").replace(/^(warm-?up|skill|rehab):\s*/i, "").trim();
// Each list matches the word alone or with a plural ending ("curl", "curls"; "flye", "flyes").
const words = list => new RegExp(`\\b(?:${list.join("|")})(?:s|es)?\\b`, "i");
const POWER = words(["clean", "snatch", "jerk", "push press", "thruster", "swing", "jump", "bound", "hop", "throw", "toss", "slam", "chest pass", "clap", "plyo", "sprint", "sled push", "sled drag", "sled pull", "prowler", "atlas stone", "stone", "keg load", "sandbag load", "sandbag to shoulder", "log lift", "log clean", "axle clean", "tire flip", "explosive", "burpee", "broad jump", "power clean", "power snatch"]);
const CARDIO = words(["bike", "cycling", "treadmill", "elliptical", "jog", "jogging", "running", "rowing machine", "erg", "stair climber", "stairmaster", "jump rope", "skipping", "brisk walk", "swimming", "zone 2", "recumbent"]);
const GRIND = words(["squat", "deadlift", "bench", "row", "press", "lunge", "pull-up", "chin-up"]); // strongman grinds stay with the big lifts
const CARRY = words(["carry", "farmer's walk", "farmer walk", "yoke walk", "yoke", "suitcase", "waiter walk", "front rack walk", "zercher walk", "husafell"]);
const HOLD = words(["plank", "hold", "dead hang", "active hang", "wall sit", "l-sit", "hollow body", "hollow", "isometric", "support hold"]);
const NEGATIVE = words(["negative", "eccentric", "nordic curl", "nordic", "tempo", "slow"]);
const PAUSED = words(["pause", "paused"]);
const CORE = words(["dead bug", "bird dog", "pallof press", "pallof", "rollout", "ab wheel", "reverse snow angel", "prone y-t-w", "y-t-w", "copenhagen", "side bend", "russian twist", "twist", "crunch", "sit-up", "v-up"]);
const ISOLATION = words(["curl", "raise", "fly", "flye", "extension", "kickback", "shrug", "calf", "face pull", "pullover", "pull-over", "adduction", "abduction", "pec deck", "pushdown", "skull crusher", "toes-to-bar", "knees-to-elbow", "squeeze", "lat pull", "wrist roller"]);
const MOBILITY = words(["stretch", "mobility", "cat-cow", "cat cow", "world's greatest", "thread the needle", "circle", "rotation", "open book", "90/90", "couch", "child's pose", "pigeon", "foam roll", "leg swing", "arm swing", "dislocate", "pull-apart", "band pull-apart", "glute activation", "march", "scap", "smr", "hip flexor", "release"]);

/** The player's top goal and focus areas, from the saved program's answers (program-generator.mjs). */
export function goalOf(answers) {
  const a = answers || {};
  const top = (a.priorityMode === "custom" ? a.customPriorities : a.priorities)?.[0] || a.priorities?.[0] || null;
  return { top, explosive: (a.focusAreas || []).includes("phosphagen"), age: Number(a.age) || 0 };
}

const S = (label, line) => ({ label, line });

/**
 * How fast to move on one exercise: { label, line }, or null for cardio and walks (they carry their own pace guide).
 * @param ex  an exercise ({ name, kind, tracking, pause, ramp, targetRepMax, protocol }) or a name
 * @param goal what goalOf() returns (optional)
 */
export function speedOf(ex, goal = {}) {
  const e = typeof ex === "string" ? { name: ex } : ex || {};
  const raw = String(e.baseName || e.name || ""), name = clean(raw), kind = e.kind || "";
  if (!name) return null;
  if (kind === "cardio" || kind === "walk" || kind === "intervals" || CARDIO.test(name)) return null;
  if (/^rehab:/i.test(raw) || kind === "rehab") return S("Slow", "Slow and smooth, about 3 seconds each way. Stay out of pain.");
  if (e.ramp || /^ramp-up/i.test(name)) return S("Medium", "Same form as your work sets: smooth and quick, never rushed.");
  if (kind === "metcon" || e.protocol) return S("Fast", "Keep a quick, steady pace you can hold. Slow down before your form slips.");
  if (e.tracking === "timed") return S("Hold", "Hold still and breathe steadily. Stop when your position slips.");
  if (/^warm-?up:/i.test(raw) || kind === "warmup" || kind === "mobility" || kind === "stability" || kind === "balance" || MOBILITY.test(name))
    return S("Slow", "Move slowly through your full range and breathe. Ease in where it feels tight.");
  if (/^skill:/i.test(raw)) return S("Medium", "Smooth and controlled. Clean reps matter more than speed.");
  if (NEGATIVE.test(name)) return S("Slow", "Lower as slowly as you can, 3 to 5 seconds. Get back to the top any way you like.");
  if (CARRY.test(name)) return S("Fast", "Quick, short steps. Stay tall and braced the whole way.");
  if (POWER.test(name) || (kind === "power" && !GRIND.test(name))) return S("Explosive", "Move as fast and hard as you can on every rep. Reset fully before the next one.");
  if (HOLD.test(name)) return S("Hold", "Hold still and breathe steadily. Stop when your position slips.");
  if (e.pause || PAUSED.test(name)) return S("Slow", `Lower under control, pause at the ${pausePosition(name)} without bouncing, then drive up.`);
  if (CORE.test(name)) return S("Slow", "Move slowly and keep your middle still. Breathe out as you reach or curl.");
  if (ISOLATION.test(name)) return S("Slow", "Lift in about 1 second and lower in about 3. No swinging.");
  // The big lifts follow what the player is training for.
  const top = Number(e.targetRepMax) || Number(e.repMax) || Number(String(e.reps ?? "").match(/(\d+)\s*$/)?.[1]) || 0; // "3-5" reads as 5
  const heavy = top > 0 && top <= 3;
  if (heavy) return S("Fast", "Lower under control, then push as hard as you can. Heavy weight still moves slowly, and that is fine.");
  if (goal.explosive || goal.top === "strength" || goal.top === "sport")
    return S("Fast", "Lower under control, then drive up as fast as you can.");
  if (goal.age >= 55 || goal.top === "longevity" || goal.top === "mobility")
    return S("Medium", "Lower in about 2 seconds, then push up smoothly. Control the whole rep.");
  return S("Medium", "Lower slowly, about 2 to 3 seconds, then drive up with control. No bouncing.");
}

/** The speed as the In-depth coaching line reads it (tempo.mjs): "slow", "medium", "fast" or "explosive"; null for holds and cardio. */
export function speedKey(ex, goal = {}) {
  const s = speedOf(ex, goal)?.label;
  return s && s !== "Hold" ? s.toLowerCase() : null;
}

/** "Speed: Fast · Lower under control, then drive up as fast as you can." */
export const speedText = s => (s ? `Speed: ${s.label} · ${s.line}` : "");
