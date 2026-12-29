// pain-skip.mjs — pain in the middle of a workout: what to do with this exercise and the ones still to come.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Pure logic, no screens. Daniel (2026-12-15): "When a user logs pain for a certain location during an exercise, it should also skip or
// replace the exercises after the one skipped that heavily use the joint, or use the joint in a compromised way."
// When pain is logged on a joint ("Shoulder", "Knee", "Low back", …) from inside a workout:
//  - the exercise it was logged on stops (swapped for a safe substitute when none of its sets are done, else the rest of its sets are dropped);
//  - every exercise still to come that loads the SAME joint is swapped for a substitute that does not (when the program has an
//    approved one) or skipped; a block of club-style rounds (Tabata, EMOM…) is skipped when any of its moves loads the joint.
// An exercise "loads the joint" when the program's injury tags for it include the joint, or its joint-stress score for it is high.

/** The areas that name one joint. "Other" and "Not sure" name none, so they only affect the exercise the pain was logged on. */
export const JOINT_AREAS = Object.freeze(["Shoulder", "Elbow", "Wrist", "Knee", "Hip", "Low back", "Neck", "Ankle", "Head"]); // Head: the moves that can set a headache off (heavy straining, upside down, jarring)
export const STRESS_LIMIT = 1.5;
const isWarm = e => e?.kind === "warmup" || /^\s*warm-?up\s*:/i.test(String(e?.name || ""));
const doneCount = e => (e?.sets || []).filter(s => s.completed).length;

/**
 * @param {object[]} exercises  the live workout's exercises
 * @param {number} ei  the exercise the pain was logged on
 * @param {string} area  a pain area
 * @param {{flagsOf:(name:string)=>string[], stressOf?:(name:string, area:string)=>number, swapsFor?:(e:object)=>string[]}} h  helpers from the app
 * @returns {{ei:number, action:"skip"|"swap"|"stop", to?:string, current?:boolean}[]}  the plan, in workout order
 */
/**
 * The choice offered when pain is logged inside a workout, and the one picked to begin with: "keep" (log it and carry on),
 * "stop" (this exercise ends here; the sets done stay) or "route" (stop it, and swap or skip what is still to come that loads the
 * same area). A twinge changes nothing by itself; chest pressure, severe pain, and moderate bone or nerve pain never default to carrying on.
 */
export const TODAY_CHOICES = Object.freeze(["keep", "stop", "route"]);
export function todayDefault({ severity = 3, area = null, kind = null } = {}) {
  const sev = Number(severity) || 0;
  if (area === "Chest" || sev >= 7) return "route";
  // Head pain is read as a same-day headache: route today's headache-trigger moves
  // (heavy straining, upside down, jarring) instead of carrying on unchanged.
  if (area === "Head") return "route";
  if (sev >= 4 || ((kind === "bone" || kind === "nerve") && sev >= 3)) return "stop";
  return "keep";
}
export function planPainChanges(exercises, ei, area, h = {}) {
  const flagsOf = h.flagsOf || (() => []), stressOf = h.stressOf || (() => 0), swapsFor = h.swapsFor || (() => []), musclesOf = h.musclesOf || (() => []);
  // Muscle pain names a muscle (h.muscle): what is still to come that trains it is swapped or skipped, the way a joint's lifts are.
  const muscle = !JOINT_AREAS.includes(area) && h.muscle ? h.muscle : null;
  const joint = JOINT_AREAS.includes(area) ? area : muscle;
  const loads = name => !!joint && (muscle ? musclesOf(name).includes(muscle) : flagsOf(name).includes(joint) || stressOf(name, joint) >= STRESS_LIMIT);
  const safeSwap = e => swapsFor(e).find(n => !loads(n)) || null;
  const out = [];
  exercises.forEach((e, j) => {
    if (!e || j < ei) return;
    const current = j === ei;
    // Head pain is not blamed on the lift it was logged on: only moves that can set a headache off (heavy straining, upside down, jarring) are touched, this one included.
    if (current && area === "Head" && !([e.name, ...(e.movements || []).map(m => m.name)].some(loads) || loads(e.baseName || e.name))) return;
    if (!current) {
      if (e.closed || doneCount(e) > 0 || !joint) return; // finished or folded exercises stay as they are; no named joint means nothing else is touched
      const moves = (e.movements || []).map(m => m.name);
      if (!(e.kind === "metcon" || e.protocol ? [e.name, ...moves].some(loads) : loads(e.baseName || e.name))) return;
    }
    if (current && doneCount(e) > 0) return out.push({ ei: j, action: "stop", current }); // keep what was done, drop the rest of its sets
    if (e.kind === "metcon" || e.protocol) return out.push({ ei: j, action: "skip", current });
    const to = safeSwap(e);
    out.push(to ? { ei: j, action: "swap", to, current } : { ei: j, action: "skip", current });
  });
  return out;
}

/**
 * Exercises a fresh workout folds away before the first set (Daniel, 2026-12-18): a pain "stop" on the lift,
 * or a ticked injury the stale day plan still contains. The workout screen already says these are held out
 * (the "Pain: removed from your program" chip, the Program page banner), so showing them with live inputs
 * next to that message is what confused him. Returns [{ ei, reason: "pain"|"injury" }] in workout order.
 * A circuit is folded when one of its moves loads a held area (undo it to swap that move instead), and ramp-up lines follow
 * their lift in a second pass. Callers mark the exercises skipped + closed; every entry is undoable.
 */
export function planStartSkips(exercises, { levelsOf = () => null, injuries = [], flagsOf = () => [] } = {}) {
  const out = [], skip = new Set();
  exercises.forEach((e, ei) => {
    if (!e || e.skipped || e.closed || e.ramp) return;
    if (e.movements?.length) { // a circuit: one move that loads a held area puts the whole block aside (the card still offers Swap a Move)
      const hit = e.movements.find(m => levelsOf(m.name) === "stop" || flagsOf(m.name).some(f => injuries.includes(f)));
      if (hit) { out.push({ ei, reason: levelsOf(hit.name) === "stop" ? "pain" : "injury" }); skip.add(ei); }
      return;
    }
    if (e.kind === "metcon") return;
    const name = e.baseName || e.name;
    if (levelsOf(name) === "stop") { out.push({ ei, reason: "pain" }); skip.add(ei); return; }
    if (flagsOf(name).some(f => injuries.includes(f))) { out.push({ ei, reason: "injury" }); skip.add(ei); }
  });
  exercises.forEach((e, ei) => {
    if (!e || e.skipped || e.closed || !e.ramp || !e.rampFor || skip.has(ei)) return;
    const target = exercises.findIndex((x, xi) => xi !== ei && !x.ramp && (x.baseName || x.name) === e.rampFor && (skip.has(xi) || x.skipped));
    if (target >= 0) out.push({ ei, reason: out.find(o => o.ei === target)?.reason || exercises[target].skipReason || "pain" });
  });
  return out;
}

/** The sentence for the pop-up: "Skipped Box Pistol Squats, swapped Overhead Press for Landmine Press." */
export function painNote(plan, exercises, area, muscle = null) {
  if (!plan.length) return "";
  const nm = i => String(exercises[i]?.name || "").replace(/\s*\(.*$/, "");
  const parts = plan.map(p => (p.action === "swap" ? `swapped ${nm(p.ei)} for ${p.to}` : p.action === "stop" ? `stopped ${nm(p.ei)} here` : `skipped ${nm(p.ei)}`));
  const text = parts.join(", ");
  const why = area === "Head" ? " (heavy straining, upside-down and jarring moves can set a headache off)" : area && JOINT_AREAS.includes(area) ? ` (they load your ${area.toLowerCase()})` : muscle ? ` (they train your ${muscle.toLowerCase()})` : "";
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}${why}.`;
}
