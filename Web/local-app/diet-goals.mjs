// diet-goals.mjs — more than one thing can matter about food, and none of it has to match the training goal.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
//
// Food runs one block at a time (lose, gain, recomposition, maintain): that is the main nutrition goal, picked by the
// player or by the app. Around it the player can rank other aims: fuelling training, heart health, steady energy,
// digestion, healthy ageing. And they can name the block that should follow the current one. This module turns that
// ranking, together with what the training asks for, into bounded adjustments to the day's targets, each with its reason,
// and says plainly where food and training pull in different directions and how that was settled.
//
// It never loosens a safety limit: every figure here is a cap on a pace or a floor under protein or fibre, applied inside
// the ranges diet-targets.mjs already allows. No imports, so it runs anywhere the engine does.

/** The aims a player can rank beside their main nutrition goal, in the order they are offered. */
export const AIMS = Object.freeze([
  { id: "perform", label: "Fuel my training", blurb: "Eat enough to train hard and recover. Weight change stays gentle." },
  { id: "heart", label: "Heart health", blurb: "More fibre, and saturated fat and sodium kept in view." },
  { id: "bloodSugar", label: "Steady energy", blurb: "More fibre and protein spread through the day." },
  { id: "gut", label: "Easier digestion", blurb: "Fibre raised step by step, with water to match." },
  { id: "ageing", label: "Healthy ageing", blurb: "Protein kept high enough to hold muscle as the years go by." },
]);
export const DIRECTIONS = Object.freeze(["lose", "gain", "recomp", "maintain"]);
const AIM_IDS = new Set(AIMS.map(a => a.id));
export const MAX_AIMS = AIMS.length;
export const aimLabel = id => AIMS.find(a => a.id === id)?.label || id;

/** A saved ranking, cleaned: known aims only, each once, in the player's order. */
export function normalizeAims(list) {
  const out = [];
  for (const id of Array.isArray(list) ? list : []) if (AIM_IDS.has(id) && !out.includes(id)) out.push(id);
  return out.slice(0, MAX_AIMS);
}
/** The block to run after the current one, when the player named one that differs from it. */
export const normalizeThen = (then, pursue) => (DIRECTIONS.includes(then) && then !== pursue ? then : null);

// Paces are % of bodyweight a week. FULL is the engine's own usual pace for most people, so a cap at FULL changes nothing
// for them and only slows the faster pace offered at higher body fat.
export const PACE = Object.freeze({ GENTLE: 0.35, FULL: 0.5, GAIN_SMALL: 0.125 });
export const PROTEIN = Object.freeze({ CUT_WHILE_BUILDING: 2.0, AGEING: 1.6, AGEING_FROM: 50 });
export const FIBRE = Object.freeze({ FLOOR_G: 30, GENTLE_G: 25, LOW_KCAL: 1800 });

const BUILDING = new Set(["muscle", "strength"]), LIGHT_FOR_IT = new Set(["endurance", "relative", "weightClass"]);
const KIND_WORDS = { muscle: "build muscle", strength: "get stronger", relative: "be strong for your bodyweight", endurance: "build endurance", perform: "perform", weightClass: "make a weight class", fatLoss: "lose fat", recomp: "recompose", look: "look leaner", health: "stay healthy" };
const BLOCK_WORDS = { lose: "lose fat", gain: "gain", recomp: "recompose", maintain: "hold your weight" };
const HARD = new Set(["maxTime", "allOut", "maxTraining"]);

/**
 * What the ranking does to today's plan.
 * settings: { pursue, aims, then }. ctx: { direction (the block food is in now: lose | gain | recomp | maintain | …),
 * trainingKind (diet.mjs goalKind), intensity, hoursPerWeek, age, weekShape (the week shape in the settings), kcal,
 * trainWithFood (false when the player turned off holding training sets in a cut) }.
 * Returns { aims, then, rateCapPct, gainCapPct, proteinFloorPerKg, fibreFloorG, notes: [{ aim, text }],
 * tensions: [{ text }] }. A field is null when nothing asks for it.
 */
export function resolveAims(settings = {}, ctx = {}) {
  const aims = normalizeAims(settings.aims), then = normalizeThen(settings.then, settings.pursue);
  const dir = ctx.direction || null, kind = ctx.trainingKind || null, has = id => aims.includes(id);
  const out = { aims, then, rateCapPct: null, gainCapPct: null, proteinFloorPerKg: null, fibreFloorG: null, notes: [], tensions: [] };
  const cap = pct => { out.rateCapPct = out.rateCapPct == null ? pct : Math.min(out.rateCapPct, pct); };
  const protein = perKg => { out.proteinFloorPerKg = Math.max(out.proteinFloorPerKg || 0, perKg); };
  const fibre = g => { out.fibreFloorG = Math.max(out.fibreFloorG || 0, g); };
  const losing = dir === "lose" || dir === "recomp";
  const hardTraining = HARD.has(ctx.intensity) || (ctx.hoursPerWeek || 0) >= 6;

  // ----- where food and training pull apart: say so, and say how it was settled -----
  if (losing && BUILDING.has(kind)) {
    cap(PACE.FULL); protein(PROTEIN.CUT_WHILE_BUILDING);
    out.tensions.push({ text: `You train to ${KIND_WORDS[kind]} and eat to ${BLOCK_WORDS[dir]}. Both can move, slowly: the pace is held to ${PACE.FULL}% of bodyweight a week and protein is set high.${ctx.trainWithFood === false ? "" : " While you log food or weigh in during the cut, training holds its sets instead of adding more."} Expect strength to hold now and climb again after the cut.` });
  } else if (losing && hardTraining) {
    cap(PACE.FULL);
    out.tensions.push({ text: `You are training hard while eating to ${BLOCK_WORDS[dir]}. The pace is held to ${PACE.FULL}% of bodyweight a week so the sessions still get done well.` });
  }
  if (dir === "gain" && kind === "fatLoss") out.tensions.push({ text: "Your training is set for fat loss and your food for gaining. Food decides which way your weight goes, so it will rise. If fat loss matters more right now, change the nutrition goal." });
  if (dir === "gain" && LIGHT_FOR_IT.has(kind)) {
    out.gainCapPct = PACE.GAIN_SMALL;
    out.tensions.push({ text: `Extra bodyweight costs you when you train to ${KIND_WORDS[kind]}, so the surplus is kept as small as it goes.` });
  }
  if (dir === "maintain" && (kind === "fatLoss" || kind === "look")) out.tensions.push({ text: `Your training goal is to ${KIND_WORDS[kind]}, and your food is set to hold your weight. Fitness will improve; the scale will stay about where it is.` });

  // ----- the ranked aims -----
  if (has("perform")) {
    if (losing) {
      // Ranked first, it outranks the cut itself: the gentlest pace. Otherwise the usual one.
      const first = aims[0] === "perform", pct = first ? PACE.GENTLE : PACE.FULL;
      cap(pct);
      out.notes.push({ aim: "perform", text: `Fuel my training: the pace is held to ${pct}% of bodyweight a week${first ? ", because you ranked it first" : ""}.` });
    }
    if (ctx.weekShape === "training") out.notes.push({ aim: "perform", text: "Fuel my training: more of the week's food lands on training days." });
    else if (!losing) out.notes.push({ aim: "perform", text: "Fuel my training: calories stay at or above what you burn, so sessions are never short of fuel." });
  }
  const lowKcal = (ctx.kcal || 0) > 0 && ctx.kcal < FIBRE.LOW_KCAL;
  if (has("heart")) { fibre(lowKcal ? FIBRE.GENTLE_G : FIBRE.FLOOR_G); out.notes.push({ aim: "heart", text: "Heart health: fibre is set higher. Keep an eye on the saturated fat and sodium lines in your diary." }); }
  if (has("bloodSugar")) { fibre(lowKcal ? FIBRE.GENTLE_G : FIBRE.FLOOR_G); out.notes.push({ aim: "bloodSugar", text: "Steady energy: fibre is set higher. Protein at each meal and fewer sugary drinks do the rest." }); }
  if (has("gut")) { fibre(FIBRE.GENTLE_G); out.notes.push({ aim: "gut", text: "Easier digestion: fibre is set a little higher. Add it a few grams a week, with water, not all at once." }); }
  if (has("ageing")) {
    if ((ctx.age || 0) >= PROTEIN.AGEING_FROM) protein(PROTEIN.AGEING);
    out.notes.push({ aim: "ageing", text: (ctx.age || 0) >= PROTEIN.AGEING_FROM ? `Healthy ageing: protein is at least ${PROTEIN.AGEING} g per kg, which holds muscle better from ${PROTEIN.AGEING_FROM} on.` : "Healthy ageing: protein stays in its full range, and strength training does the most here." });
  }
  if (then) out.notes.push({ aim: "then", text: `${cap1(BLOCK_WORDS[then])} comes next${dir === "lose" ? ": it takes over once your trend weight reaches your goal weight" : ", when you switch to it"}.` });
  if (out.proteinFloorPerKg === 0) out.proteinFloorPerKg = null;
  if (out.fibreFloorG === 0) out.fibreFloorG = null;
  return out;
}
const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * What food says to training. A real cut lowers what the body recovers from, so the training block holds its sets where
 * it would have added more; a recomposition adds half. Everything else trains as planned. This is coaching judgment:
 * the loads stay heavy, only the extra sets wait.
 * kind: the block food is in this week (diet.mjs runDiet().kind). Returns { state, ramp } or null.
 */
export function energyFor(kind) {
  if (kind === "lose") return { state: "deficit", ramp: 0 };
  if (kind === "recomp") return { state: "smallDeficit", ramp: 0.5 };
  return null;
}
