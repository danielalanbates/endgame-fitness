// learning.mjs — the program learns from what the player does, but the engine still decides.
// After each workout of the generated program:
//  1. Added + skipped: an exercise the player added (and did) that is basically the same as a planned one they skipped
//     (same movement pattern and same main muscle, e.g. bench → incline bench) replaces the skipped one in the program,
//     if the engine approves it (equipment, injuries, weekly volume limits).
//  2. Substitutes: picking the same "Find substitute" option twice for a lift makes it permanent, if the engine approves.
//  3. Extra sets: adding sets to a lift in two workouts adds one set to it (up to +2), only while the muscle stays under
//     its weekly limit (MRV).
//  4. Ladders: missing the minimum reps on a bodyweight or skill move steps it to an easier rung; earning the top of the range
//     twice in a row on that rung steps it back up (ladders.mjs has the rules).
// Learned swaps are re-applied after a rebuild when they are still approved. Nothing the player does can push a muscle
// past its limit, add a lift that loads a marked injury, or use equipment they don't have.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import * as PM from "./program-model.mjs";
import * as PG from "./program-generator.mjs";
import * as SP from "./smart-planner.mjs";
import * as LD from "./ladders.mjs";
import * as PR from "./pain-rules.mjs";

const IMPL = /\b(barbell|dumbbells?|kettlebells?|cable|band(ed)?|bodyweight|machine|smith|ez|e-z|bar)\b/g;
const tokens = n => new Set(n.toLowerCase().replace(IMPL, " ").replace(/[^a-z ]/g, " ").split(/\s+/).filter(Boolean).map(w => w.replace(/(es|s)$/, "")));
/** The catalog lift a free-typed or library exercise name corresponds to (best token overlap), or null. */
export function catalogMatch(name) {
  const exact = SP.CATALOG.find(m => m.name === name); if (exact) return exact;
  const t = tokens(name); let best = null, score = 0;
  for (const m of SP.CATALOG) {
    const c = tokens(m.name); if (!c.size || ![...c].every(w => t.has(w))) continue;
    const s = c.size / new Set([...c, ...t]).size; if (s > score) { best = m; score = s; }
  }
  return best;
}
const topMuscle = m => Object.entries(m.muscles || {}).sort((a, b) => b[1] - a[1])[0]?.[0];
/** "Basically the same": same movement pattern and same primary muscle (or shared >=0.5 overlap across swapped primary/secondary, e.g. swings ↔ RDLs). */
export const basicallySame = (a, b) => {
  if (!a || !b || a.pattern !== b.pattern) return false;
  const ta = topMuscle(a), tb = topMuscle(b);
  if (ta === tb) return true;
  return (b.muscles?.[ta] || 0) >= 0.5 && (a.muscles?.[tb] || 0) >= 0.5;
};

export const freshPrefs = () => ({ subs: {}, extraSets: {}, learnedSwaps: [], ladder: {}, strikes: {}, tooHard: {}, log: [] });
const done = e => (e.sets || []).filter(s => s.completed).length;

/** Learns from a finished workout. Returns { program, prefs, notes }. Never mutates its inputs. */
export function learnFromWorkout(program, active, prefsIn, now = Date.now()) {
  const prefs = structuredClone({ ...freshPrefs(), ...(prefsIn || {}) }), notes = [];
  let p = program;
  const di = active?.dayIndex;
  if (!p || di == null || !p.days?.[di]) return { program: p, prefs, notes };
  const learned = (text, kind) => { notes.push(text); prefs.log.unshift({ at: now, kind, text }); prefs.log = prefs.log.slice(0, 20); };
  const tryApply = (from, to, why) => {
    const at = PM.findLift(p, from, di); if (!at) return false;
    if (!PM.swapOptions(p, at[0], at[1]).includes(to)) { notes.push(`Kept ${from}: ${to} would break a limit (volume, equipment or an injury), so the program stays as built.`); return false; }
    p = PM.applySwap(p, at[0], at[1], to);
    prefs.learnedSwaps = prefs.learnedSwaps.filter(s => s.from !== from).concat({ from, to, day: p.days[di].label });
    learned(`${why}: ${to} now replaces ${from} on ${p.days[di].label}.`, "swap");
    return true;
  };
  const ex = active.exercises || [];
  // 1. Added + skipped on the same day.
  const skipped = ex.filter(e => e.planned && e.baseName && !e.swappedFrom && done(e) === 0);
  const added = ex.filter(e => !e.planned && !e.swappedFrom && done(e) > 0);
  for (const s of skipped) {
    const sm = SP.CATALOG.find(m => m.name === s.baseName);
    const match = added.map(a => ({ a, m: catalogMatch(a.baseName || a.name) })).find(x => x.m && x.m.name !== s.baseName && basicallySame(x.m, sm));
    if (match && tryApply(s.baseName, match.m.name, `You skipped ${s.baseName} and did ${match.a.name}`)) added.splice(added.indexOf(match.a), 1);
  }
  // 2. Same substitute picked twice.
  for (const e of ex.filter(x => x.swappedFrom && x.baseName && done(x) > 0)) {
    const k = `${e.swappedFrom}->${e.baseName}`; prefs.subs[k] = (prefs.subs[k] || 0) + 1;
    if (prefs.subs[k] >= 2) { if (tryApply(e.swappedFrom, e.baseName, `You picked ${e.baseName} for ${e.swappedFrom} twice`)) delete prefs.subs[k]; }
  }
  // 3. Extra sets.
  for (const e of ex.filter(x => x.planned && x.baseName && !x.swappedFrom && x.targetSets && done(x) > x.targetSets)) {
    const at = PM.findLift(p, e.baseName, di); if (!at) continue;
    const k = e.baseName; prefs.extraSets[k] = (prefs.extraSets[k] || 0) + 1;
    if (prefs.extraSets[k] < 2) continue;
    const it = p.days[at[0]].items[at[1]], v = PG.weeklySets(p);
    const room = Object.entries(it.muscles).every(([g, w]) => v[g] + w <= p.targets[g].mrv + 1e-9);
    if ((it.addedSets || 0) >= 2) { notes.push(`${e.name} already has the most extra sets the engine allows.`); continue; }
    if (!room) { notes.push(`You like extra sets on ${e.name}, but its muscles are at their weekly limit, so the sets stay as built.`); prefs.extraSets[k] = 0; continue; }
    p = structuredClone(p); const it2 = p.days[at[0]].items[at[1]];
    it2.sets += 1; it2.addedSets = (it2.addedSets || 0) + 1; p.audit = PG.auditProgram(p); prefs.extraSets[k] = 0;
    learned(`You keep adding sets to ${e.name}: it now has ${it2.sets} sets (still under your weekly limit).`, "sets");
  }
  // 4. Easier and harder rungs (ladders.mjs): missing the minimum reps steps a move down for the next workouts; two workouts at the
  //    top of the range on an easier rung step it back up toward the move the program built.
  for (const e of ex.filter(x => x.planned && x.baseName && !x.swappedFrom)) {
    const at = PM.findLift(p, e.baseName, di); if (!at) continue;
    const root = PM.ladderRoot(p.days[at[0]].items[at[1]]);
    const verdict = LD.judge(e), r = LD.stepAfter(e.baseName, verdict, prefs.ladder[root] || null, { ok: n => PM.rungOk(p, n) });
    // Nothing easier to step to: after two such workouts in a row the move and its harder rungs are set aside for eight weeks
    // (program-model.mjs tooHardKeys), and the next build gives the place to another lift for the same muscles.
    const key = PR.painKey(e.baseName);
    if (verdict === "missed" && !r.to) {
      prefs.strikes[key] = (prefs.strikes[key] || 0) + 1;
      if (prefs.strikes[key] >= 2) {
        const until = now + PM.TOO_HARD_DAYS * 864e5;
        for (const n of [e.baseName, ...LD.harderRungs(e.baseName)]) prefs.tooHard[PR.painKey(n)] = until;
        delete prefs.strikes[key]; delete prefs.ladder[root];
        learned(`You were short of ${e.targetRepMin} reps on ${e.baseName} two workouts in a row, and there is no easier version of it. It is set aside for ${PM.TOO_HARD_DAYS / 7} weeks and another exercise for the same muscles takes its place.`, "tooHard");
        continue;
      }
    } else if (verdict) delete prefs.strikes[key];
    if (r.to) {
      const before = p; p = PM.setRung(p, root, r.to);
      if (p === before) continue;
      // Too hard here means too hard everywhere: harder rungs of the same ladder on other days come down to the same rung.
      if (r.reason === "missed") for (const h of LD.harderRungs(e.baseName)) {
        if (h === root || !PM.findLift(p, h)) continue;
        const stepped = PM.setRung(p, h, r.to);
        if (stepped !== p) { p = stepped; prefs.ladder[h] = { at: r.to, root: h, streak: 0 }; }
      }
      learned(r.reason === "missed" ? `You were short of ${e.targetRepMin} reps on most sets of ${e.baseName}, so your next workouts use ${r.to} until you hit the range.`
        : `You hit the top of the range on ${e.baseName} two workouts in a row, so it steps up to ${r.to}.`, "ladder");
    }
    if (r.state) prefs.ladder[root] = r.state; else delete prefs.ladder[root];
  }
  return { program: p, prefs, notes };
}
export { applyLearned } from "./program-model.mjs";
